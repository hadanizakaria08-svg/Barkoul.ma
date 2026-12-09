# Security intake review — UnifiedSecurityGuard
Date: 2026-12-09
Project: Barkoul.ma / Shield X isolated lab
Disposition: PARTIALLY ACCEPTED AS DESIGN INPUT; ORIGINAL SOURCE QUARANTINED

## What is useful
- Structured security-event records (event type, severity, timestamp, details).
- A sliding-window counter for repeated authentication failures.
- A network-connection sensor as an optional host-level telemetry source.
- Temporary suppression/lockout as a policy concept, provided enforcement is server-side and account-aware.

## What is not accepted as production code
1. The in-memory blocked_ips dictionary does not block network traffic or requests. It is only local state.
2. record_failed_login is not connected to Barkoul authentication, Supabase Auth, or a trusted server-side login callback.
3. IP values and usernames are accepted as caller-supplied strings. A future server adapter must derive client identity only from a trusted proxy chain and validate/canonicalize it.
4. The port allowlist is not a reliable anomaly detector. Many legitimate outbound services use other ports; port-only alerts create false positives.
5. psutil.net_connections observes the host running the Python process, not browser traffic or the Barkoul hosted web app. It may require elevated privileges and is not deployable as a browser feature.
6. seen_connections, failed_logins, and blocked_ips are unbounded/in-memory; restart loses state and long-running processes can consume memory.
7. The infinite loop has no graceful shutdown, scheduling/backoff, or supervisor integration.
8. Broad exception handling logs raw exception strings, which may expose environment details. Logs have no rotation, retention, access control, or redaction.
9. Local wall-clock timestamps are not ideal for ordering/security correlation; use UTC timestamps and a trusted server clock.
10. The demo IP 203.0.113.10 is a documentation-only TEST-NET address; the demo must not be treated as a real attacker event.

## Accepted design for Shield X (not yet deployed)
A. Event schema: event_id, occurred_at_utc, source, event_type, severity, subject_pseudonym, correlation_id, decision, and redacted metadata. Never log passwords, tokens, cookies, passkeys, raw identity documents, or biometric material.
B. Failed-login detector: count failures per account and trusted network identity in a bounded sliding window; use atomic server-side storage, expiry, and configurable thresholds. Avoid permanent IP bans and avoid locking out an account solely because an attacker can target it. Prefer progressive delay, risk signals, and short temporary throttles.
C. Enforcement adapter: deny/throttle at the trusted server/API boundary. The detector itself only emits a decision; it must not pretend that an in-memory list blocks requests.
D. Network sensor: optional host/edge telemetry only where the operator controls the host. Normalize and correlate events; do not treat every non-standard port as malicious.
E. Operations: bounded queues/maps, rate-limited logs, rotation/retention, UTC timestamps, graceful shutdown, health checks, and fail-safe behavior.
F. Privacy: minimize IP retention, redact usernames where possible, restrict admin access, and record audit access to security logs.

## Required tests before any integration
- Unit tests for sliding-window boundaries, expiry, threshold behavior, repeated events, and memory bounds.
- Spoofed forwarded-IP tests and trusted-proxy configuration tests.
- Concurrency/atomicity tests to prevent race conditions.
- False-positive tests for common legitimate ports and background services.
- Log-redaction and log-rotation tests.
- Authorization tests proving only the trusted server can write or query security events.
- No production endpoints, credentials, migrations, or real user data in the lab.
- Independent review and owner approval before merge or deployment.

## Decision
Keep the original submission as inert text under security-review/intake. Do not import or execute it. Implement only the reviewed event schema and server-side detection design after the backend architecture and test harness are verified. No production changes were made.
