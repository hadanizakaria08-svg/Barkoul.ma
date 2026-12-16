import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

import { isAllowedOwnerDashboardOrigin, ownerDashboardJsonResponse, ownerDashboardPreflightResponse } from "./cors.ts";
import { indexRowsById, isMissingCommissionChargesTable, loadAllRows } from "./pagination.ts";

const OWNER_ID = "a3b23013-76e3-4132-9983-c30230b859b0";

function json(body: unknown, status = 200, origin: string | null = null) {
  return ownerDashboardJsonResponse(body, status, origin);
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (!isAllowedOwnerDashboardOrigin(origin)) {
    return new Response("Origin not allowed", { status: 403, headers: { "Vary": "Origin" } });
  }
  if (req.method === "OPTIONS") return ownerDashboardPreflightResponse(origin);
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token || token === authHeader) return json({ error: "Unauthorized" }, 401, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) return json({ error: "Server configuration unavailable" }, 500, origin);

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || authData.user?.id !== OWNER_ID) return json({ error: "Forbidden" }, 403, origin);

  const db = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const page = <T,>(load: (from: number, to: number) => Promise<{ data: T[] | null; error: { message: string; code?: string; details?: string } | null }>) =>
    loadAllRows(load, 500);
  const [profiles, cargos, trips, negotiations, charges, documents, requests, audit] = await Promise.all([
    page((from, to) => db.from("profiles").select("id,full_name,phone,role,created_at").order("created_at", { ascending: false }).order("id", { ascending: true }).range(from, to)),
    page((from, to) => db.from("cargos").select("id,title,origin_city,destination_city,goods_type,weight_text,truck_type,loading_date,offered_price_mad,notes,status,created_at,owner_id").order("created_at", { ascending: false }).order("id", { ascending: true }).range(from, to)),
    page((from, to) => db.from("trips").select("id,cargo_id,owner_id,driver_id,agreed_price_mad,status,last_latitude,last_longitude,location_updated_at,created_at").order("created_at", { ascending: false }).order("id", { ascending: true }).range(from, to)),
    page((from, to) => db.from("negotiations").select("id,cargo_id,proposer_id,proposed_price_mad,message,status,created_at").order("created_at", { ascending: false }).order("id", { ascending: true }).range(from, to)),
    page((from, to) => db.from("commission_charges").select("id,trip_id,payer_id,payer_role,amount_mad,status,payment_method,payment_reference,paid_at,created_at").order("created_at", { ascending: false }).order("id", { ascending: true }).range(from, to)),
    page((from, to) => db.from("driver_documents").select("id,driver_id,document_type,storage_path,review_status,uploaded_at").order("uploaded_at", { ascending: false }).order("id", { ascending: true }).range(from, to)),
    page((from, to) => db.from("profile_role_requests").select("id,user_id,requested_role,status,created_at,reviewed_at,reviewed_by").order("created_at", { ascending: false }).order("id", { ascending: true }).range(from, to)),
    page((from, to) => db.from("admin_audit_log").select("id,admin_id,action,target_table,target_id,created_at").order("created_at", { ascending: false }).order("id", { ascending: true }).range(from, to)),
  ]);

  const chargeResult = isMissingCommissionChargesTable(charges.error)
    ? { data: [], error: null }
    : charges;
  const results = [profiles, cargos, trips, negotiations, chargeResult, documents, requests, audit];
  const failed = results.find((result) => result.error);
  if (failed?.error) {
    console.error("owner-admin-dashboard query failed", failed.error.message);
    return json({ error: "تعذر تحميل بيانات لوحة الإدارة بأمان." }, 500, origin);
  }

  const profileRows = profiles.data ?? [];
  const byId = new Map(profileRows.map((profile) => [profile.id, {
    id: profile.id,
    full_name: profile.full_name,
    phone: profile.phone,
    role: profile.role,
  }]));
  const cargoById = indexRowsById(cargos.data ?? []);

  return json({
    generated_at: new Date().toISOString(),
    profiles: profileRows,
    cargos: (cargos.data ?? []).map((cargo) => ({ ...cargo, owner: byId.get(cargo.owner_id) ?? null })),
    trips: (trips.data ?? []).map((trip) => ({
      ...trip,
      owner: byId.get(trip.owner_id) ?? null,
      driver: byId.get(trip.driver_id) ?? null,
      cargo: cargoById.get(trip.cargo_id) ?? null,
    })),
    negotiations: (negotiations.data ?? []).map((item) => ({
      ...item,
      proposer: byId.get(item.proposer_id) ?? null,
      cargo: cargoById.get(item.cargo_id) ?? null,
    })),
    commission_charges: chargeResult.data ?? [],
    driver_documents: documents.data ?? [],
    role_requests: requests.data ?? [],
    audit_log: audit.data ?? [],
  }, 200, origin);
});
