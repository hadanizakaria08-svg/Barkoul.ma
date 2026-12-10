import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const OWNER_ID = "a3b23013-76e3-4132-9983-c30230b859b0";
const allowedOrigins = new Set([
  "https://hadanizakaria08-svg.github.io",
  "https://barkoul.ma",
  "https://www.barkoul.ma",
  "capacitor://localhost",
  "http://localhost",
]);

function isAllowedOrigin(origin: string): boolean {
  if (allowedOrigins.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === "https:" &&
      parsed.hostname.endsWith(".barkoul-ma-3ik.pages.dev") &&
      parsed.origin === origin;
  } catch {
    return false;
  }
}

function corsHeaders(origin: string | null): HeadersInit {
  return {
    ...(origin && isAllowedOrigin(origin)
      ? { "Access-Control-Allow-Origin": origin }
      : {}),
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function json(body: unknown, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (origin && !isAllowedOrigin(origin)) {
    return new Response("Origin not allowed", { status: 403 });
  }
  const reply = (body: unknown, status = 200) => json(body, status, origin);

  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\\s+/i, "");
  if (!token || token === authHeader) return reply({ error: "Unauthorized" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) return reply({ error: "Server configuration unavailable" }, 500);

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || authData.user?.id !== OWNER_ID) return reply({ error: "Forbidden" }, 403);

  const db = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const [profiles, cargos, trips, negotiations, charges, documents, requests, audit] = await Promise.all([
    db.from("profiles").select("id,full_name,phone,role,created_at").order("created_at", { ascending: false }).limit(500),
    db.from("cargos").select("id,title,origin_city,destination_city,goods_type,weight_text,truck_type,loading_date,offered_price_mad,notes,status,created_at,owner_id").order("created_at", { ascending: false }).limit(500),
    db.from("trips").select("id,cargo_id,owner_id,driver_id,agreed_price_mad,status,last_latitude,last_longitude,location_updated_at,created_at").order("created_at", { ascending: false }).limit(500),
    db.from("negotiations").select("id,cargo_id,proposer_id,proposed_price_mad,message,status,created_at").order("created_at", { ascending: false }).limit(500),
    db.from("commission_charges").select("id,trip_id,payer_id,payer_role,amount_mad,status,payment_method,payment_reference,paid_at,created_at").order("created_at", { ascending: false }).limit(500),
    db.from("driver_documents").select("id,driver_id,document_type,storage_path,review_status,uploaded_at").order("uploaded_at", { ascending: false }).limit(500),
    db.from("profile_role_requests").select("id,user_id,requested_role,status,created_at,reviewed_at,reviewed_by").order("created_at", { ascending: false }).limit(500),
    db.from("admin_audit_log").select("id,admin_id,action,target_table,target_id,created_at").order("created_at", { ascending: false }).limit(200),
  ]);

  const results = [profiles, cargos, trips, negotiations, charges, documents, requests, audit];
  const failed = results.find((result) => result.error);
  if (failed?.error) {
    console.error("owner-admin-dashboard query failed", failed.error.message);
    return reply({ error: "تعذر تحميل بيانات لوحة الإدارة بأمان." }, 500);
  }

  const profileRows = profiles.data ?? [];
  const byId = new Map(profileRows.map((profile) => [profile.id, {
    id: profile.id,
    full_name: profile.full_name,
    phone: profile.phone,
    role: profile.role,
  }]));

  return reply({
    generated_at: new Date().toISOString(),
    profiles: profileRows,
    cargos: (cargos.data ?? []).map((cargo) => ({ ...cargo, owner: byId.get(cargo.owner_id) ?? null })),
    trips: (trips.data ?? []).map((trip) => ({
      ...trip,
      owner: byId.get(trip.owner_id) ?? null,
      driver: byId.get(trip.driver_id) ?? null,
      cargo: (cargos.data ?? []).find((cargo) => cargo.id === trip.cargo_id) ?? null,
    })),
    negotiations: (negotiations.data ?? []).map((item) => ({
      ...item,
      proposer: byId.get(item.proposer_id) ?? null,
      cargo: (cargos.data ?? []).find((cargo) => cargo.id === item.cargo_id) ?? null,
    })),
    commission_charges: charges.data ?? [],
    driver_documents: documents.data ?? [],
    role_requests: requests.data ?? [],
    audit_log: audit.data ?? [],
  });
});
