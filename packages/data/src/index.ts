import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { buildCargoInsertPayload, canPublishCargo, VEHICLE_TYPES, type Cargo, type CargoDraft, type ProfileRole } from "@barkoul/domain";

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  // Public client configuration fallback keeps preview builds usable when Pages
  // environment variables have not yet been configured. These are public client
  // values (never service_role credentials); environment variables still override.
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)
    || "https://ajvpinnumhazuyziphwn.supabase.co";
  const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
    || "sb_publishable_kuEvoxEh2a0AAt8IMS5CWg_5oEO6gKn";
  if (!url || !key) return null;
  if (!client) {
    client = createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce", experimental: { passkey: true } }
    });
  }
  return client;
}

function isValidOpenCargo(value: unknown): value is Cargo {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  const text = (key: string, max: number, nullable = false) =>
    (nullable && row[key] === null) ||
    (typeof row[key] === "string" && row[key].trim().length > 0 && row[key].length <= max);
  const dateOnly = typeof row.loading_date === "string" &&
    /^\\d{4}-\\d{2}-\\d{2}$/.test(row.loading_date) &&
    Number.isFinite(Date.parse(row.loading_date + "T00:00:00.000Z")) &&
    new Date(row.loading_date + "T00:00:00.000Z").toISOString().slice(0, 10) === row.loading_date;
  const createdAt = typeof row.created_at === "string" &&
    Number.isFinite(Date.parse(row.created_at)) &&
    /^\\d{4}-\\d{2}-\\d{2}T/.test(row.created_at);
  return Number.isSafeInteger(row.id) && Number(row.id) > 0 &&
    text("title", 120) && text("origin_city", 100) &&
    text("destination_city", 100) && text("goods_type", 100) &&
    (row.weight_text === null || text("weight_text", 100)) &&
    typeof row.truck_type === "string" &&
    (VEHICLE_TYPES as readonly string[]).includes(row.truck_type) &&
    dateOnly && (row.offered_price_mad === null ||
      (typeof row.offered_price_mad === "number" && Number.isFinite(row.offered_price_mad) && row.offered_price_mad >= 0)) &&
    (row.notes === null || typeof row.notes === "string" && row.notes.length <= 1000) &&
    row.status === "open" && createdAt;
}

export async function listOpenCargos(): Promise<Cargo[]> {
  const db = getSupabase();
  if (!db) throw new Error("لم يتم إعداد اتصال قاعدة البيانات بعد.");
  const { data, error } = await db.from("cargos")
    .select("id,title,origin_city,destination_city,goods_type,weight_text,truck_type,loading_date,offered_price_mad,notes,status,created_at")
    .eq("status", "open")
    .order("created_at", { ascending: false });
  if (error) throw error;
  const rows: unknown[] = data ?? [];
  const verified = rows.filter(isValidOpenCargo);
  if (verified.length !== rows.length) {
    // Do not expose malformed or unexpected rows. Keep diagnostics aggregate-only
    // to avoid leaking cargo details into browser logs.
    console.warn("Barkoul data guard rejected malformed cargo rows:", rows.length - verified.length);
  }
  return verified;
}

export async function getCurrentProfileRole(expectedUserId?: string): Promise<ProfileRole | null> {
  const db = getSupabase();
  if (!db) throw new Error("لم يتم إعداد اتصال قاعدة البيانات بعد.");

  // Resolve identity from Supabase Auth; never trust a caller-supplied role or user ID.
  const { data: authData, error: authError } = await db.auth.getUser();
  if (authError) throw authError;
  if (!authData.user) return null;
  if (expectedUserId && authData.user.id !== expectedUserId) {
    throw new Error("The authenticated session changed during profile authorization.");
  }

  const { data, error } = await db.from("profiles")
    .select("role")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (error) throw error;

  // Fail closed for missing, malformed, or unknown role values.
  const role: unknown = data?.role;
  return role === "user" || role === "driver" || role === "owner" || role === "admin"
    ? role
    : null;
}

export async function publishCargo(draft: CargoDraft): Promise<void> {
  const db = getSupabase();
  if (!db) throw new Error("لم يتم إعداد اتصال قاعدة البيانات بعد.");

  // Resolve the owner from the verified Supabase session, never from a caller-supplied ID.
  const { data, error: authError } = await db.auth.getUser();
  if (authError || !data.user) {
    throw new Error("يجب تسجيل الدخول قبل نشر الشحنة.");
  }

  const { data: profile, error: profileError } = await db.from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!canPublishCargo(profile?.role)) {
    throw new Error("حسابك مسجل، لكن دورك الحالي لا يسمح بنشر الشحنات. يلزم تفعيل دور صاحب البضاعة من الإدارة.");
  }

  const { error } = await db.from("cargos").insert(
    buildCargoInsertPayload(draft, data.user.id)
  );
  if (error) throw error;
}