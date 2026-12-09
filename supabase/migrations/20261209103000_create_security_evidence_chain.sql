-- Append-only, tamper-evident security evidence chain.
-- Apply only after review; this file is not executed against production by CI.
create table if not exists public.security_evidence_chain (
  sequence_id bigint generated always as identity primary key,
  event_id uuid not null unique default gen_random_uuid(),
  occurred_at timestamptz not null default now(),
  actor_id uuid,
  event_type text not null check (length(event_type) between 1 and 100),
  event_data jsonb not null default '{}'::jsonb check (jsonb_typeof(event_data) = 'object'),
  previous_hash text not null,
  event_hash text not null unique
);

create index if not exists security_evidence_chain_occurred_at_idx
  on public.security_evidence_chain (occurred_at desc);

alter table public.security_evidence_chain enable row level security;
revoke all on public.security_evidence_chain from anon, authenticated;
grant select, insert on public.security_evidence_chain to service_role;
grant usage, select on sequence public.security_evidence_chain_sequence_id_seq to service_role;

create or replace function public.append_security_evidence_event(
  p_event_type text,
  p_event_data jsonb default '{}'::jsonb,
  p_actor_id uuid default null
)
returns table(sequence_id bigint, event_id uuid, occurred_at timestamptz, event_hash text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous_hash text;
  v_event_id uuid := gen_random_uuid();
  v_occurred_at timestamptz := clock_timestamp();
  v_sequence_id bigint;
  v_event_hash text;
  v_data jsonb := coalesce(p_event_data, '{}'::jsonb);
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if p_event_type is null or length(p_event_type) not between 1 and 100 then
    raise exception 'invalid event type' using errcode = '22023';
  end if;
  if jsonb_typeof(v_data) <> 'object' then
    raise exception 'event data must be a JSON object' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('barkoul-security-evidence-chain'));
  select c.event_hash into v_previous_hash
  from public.security_evidence_chain c
  order by c.sequence_id desc limit 1;
  v_previous_hash := coalesce(v_previous_hash, 'GENESIS');

  v_event_hash := encode(
    extensions.digest(
      convert_to(
        v_previous_hash || E'\n' || v_event_id::text || E'\n' ||
        v_occurred_at::text || E'\n' || coalesce(p_actor_id::text, '') ||
        E'\n' || p_event_type || E'\n' || v_data::text,
        'UTF8'
      ),
      'sha256'
    ),
    'hex'
  );

  insert into public.security_evidence_chain
    (event_id, occurred_at, actor_id, event_type, event_data, previous_hash, event_hash)
  values
    (v_event_id, v_occurred_at, p_actor_id, p_event_type, v_data, v_previous_hash, v_event_hash)
  returning public.security_evidence_chain.sequence_id into v_sequence_id;

  return query select v_sequence_id, v_event_id, v_occurred_at, v_event_hash;
end;
$$;

revoke all on function public.append_security_evidence_event(text, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.append_security_evidence_event(text, jsonb, uuid) to service_role;

create or replace function public.reject_security_evidence_mutation()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'security evidence is append-only' using errcode = '55000';
end;
$$;

drop trigger if exists security_evidence_chain_immutable on public.security_evidence_chain;
create trigger security_evidence_chain_immutable
before update or delete on public.security_evidence_chain
for each row execute function public.reject_security_evidence_mutation();


create or replace function public.verify_security_evidence_chain()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_expected_previous text := 'GENESIS';
  v_expected_hash text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  for r in
    select sequence_id, event_id, occurred_at, actor_id, event_type, event_data,
           previous_hash, event_hash
    from public.security_evidence_chain
    order by sequence_id asc
  loop
    if r.previous_hash <> v_expected_previous then
      return false;
    end if;
    v_expected_hash := encode(
      extensions.digest(
        convert_to(
          v_expected_previous || E'\\n' || r.event_id::text || E'\\n' ||
          r.occurred_at::text || E'\\n' || coalesce(r.actor_id::text, '') ||
          E'\\n' || r.event_type || E'\\n' || r.event_data::text,
          'UTF8'
        ),
        'sha256'
      ),
      'hex'
    );
    if r.event_hash <> v_expected_hash then
      return false;
    end if;
    v_expected_previous := r.event_hash;
  end loop;
  return true;
end;
$$;

revoke all on function public.verify_security_evidence_chain() from public, anon, authenticated;
grant execute on function public.verify_security_evidence_chain() to service_role;


-- Automatically mirror new administrative audit events into the hash chain.
create or replace function public.capture_admin_audit_as_security_evidence()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous_hash text;
  v_event_id uuid := gen_random_uuid();
  v_occurred_at timestamptz := coalesce(new.created_at, clock_timestamp());
  v_event_type text := left('admin.audit.' || coalesce(new.action, 'unknown'), 100);
  v_data jsonb := jsonb_build_object(
    'audit_id', new.id,
    'action', new.action,
    'target_table', new.target_table,
    'target_id', new.target_id
  );
  v_hash text;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('barkoul-security-evidence-chain'));
  select c.event_hash into v_previous_hash
  from public.security_evidence_chain c
  order by c.sequence_id desc limit 1;
  v_previous_hash := coalesce(v_previous_hash, 'GENESIS');
  v_hash := encode(
    extensions.digest(
      convert_to(
        v_previous_hash || E'\\n' || v_event_id::text || E'\\n' ||
        v_occurred_at::text || E'\\n' || coalesce(new.admin_id::text, '') ||
        E'\\n' || v_event_type || E'\\n' || v_data::text,
        'UTF8'
      ),
      'sha256'
    ),
    'hex'
  );
  insert into public.security_evidence_chain
    (event_id, occurred_at, actor_id, event_type, event_data, previous_hash, event_hash)
  values
    (v_event_id, v_occurred_at, new.admin_id, v_event_type, v_data, v_previous_hash, v_hash);
  return new;
end;
$$;

drop trigger if exists admin_audit_to_security_evidence on public.admin_audit_log;
create trigger admin_audit_to_security_evidence
after insert on public.admin_audit_log
for each row execute function public.capture_admin_audit_as_security_evidence();


-- Privacy-preserving rate limit for the public synthetic decoy endpoint.
-- Only a one-way fingerprint is stored; raw client IP addresses are never persisted.
create table if not exists public.phantom_signal_limits (
  fingerprint_hash text primary key check (length(fingerprint_hash) = 64),
  window_started_at timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0)
);
alter table public.phantom_signal_limits enable row level security;
revoke all on public.phantom_signal_limits from public, anon, authenticated;
grant select, insert, update, delete on public.phantom_signal_limits to service_role;

create or replace function public.claim_phantom_signal_slot(p_fingerprint_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_started timestamptz;
  v_count integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if p_fingerprint_hash is null or p_fingerprint_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid fingerprint' using errcode = '22023';
  end if;

  delete from public.phantom_signal_limits
   where window_started_at < v_now - interval '24 hours';

  insert into public.phantom_signal_limits (fingerprint_hash, window_started_at, request_count)
  values (p_fingerprint_hash, v_now, 1)
  on conflict (fingerprint_hash) do nothing;

  select window_started_at, request_count
    into v_started, v_count
  from public.phantom_signal_limits
  where fingerprint_hash = p_fingerprint_hash
  for update;

  if v_started < v_now - interval '1 minute' then
    update public.phantom_signal_limits
       set window_started_at = v_now, request_count = 1
     where fingerprint_hash = p_fingerprint_hash;
    return true;
  end if;

  if v_count >= 10 then
    return false;
  end if;

  update public.phantom_signal_limits
     set request_count = request_count + 1
   where fingerprint_hash = p_fingerprint_hash;
  return true;
end;
$$;
revoke all on function public.claim_phantom_signal_slot(text) from public, anon, authenticated;
grant execute on function public.claim_phantom_signal_slot(text) to service_role;
