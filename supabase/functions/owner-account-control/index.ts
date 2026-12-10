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
const isAllowedOrigin = (origin: string): boolean => {
  if (allowedOrigins.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === "https:" &&
      parsed.hostname.endsWith(".barkoul-ma-3ik.pages.dev") &&
      parsed.origin === origin;
  } catch {
    return false;
  }
};
const corsHeaders = (origin: string | null): HeadersInit => ({
  ...(origin && isAllowedOrigin(origin) ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin" } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
});
const reply = (status: number, body: Record<string, unknown>, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders(origin) });

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (origin && !isAllowedOrigin(origin)) return new Response("Origin not allowed", { status: 403 });
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" }, origin);
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return reply(401, { error: "Authentication required" }, origin);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !serviceKey || !anonKey) return reply(500, { error: "Server configuration incomplete" }, origin);

  const verifier = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await verifier.auth.getUser(token);
  if (authError || !authData.user || authData.user.id !== OWNER_ID) {
    return reply(403, { error: "غير مصرح لك بهذه العملية." }, origin);
  }
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  let body: { action?: string; userId?: string; confirmation?: string };
  try { body = await req.json(); } catch { return reply(400, { error: "Invalid JSON" }, origin); }

  if (body.action === "list") {
    const { data, error } = await admin.from("profiles")
      .select("id,full_name,phone,role,created_at")
      .in("role", ["user", "driver", "owner"])
      .order("created_at", { ascending: false }).limit(200);
    if (error) return reply(500, { error: "تعذر تحميل الحسابات." }, origin);
    return reply(200, { accounts: data ?? [] }, origin);
  }
  if (body.action !== "delete" || !body.userId || body.confirmation !== "حذف نهائياً") {
    return reply(400, { error: "طلب غير مكتمل. اكتب عبارة التأكيد المطلوبة." }, origin);
  }
  if (body.userId === OWNER_ID) return reply(400, { error: "لا يمكن حذف حساب مالك الصلاحية." }, origin);

  const { data: target, error: targetError } = await admin.from("profiles")
    .select("id,role").eq("id", body.userId).maybeSingle();
  if (targetError || !target) return reply(404, { error: "الحساب غير موجود في ملفات المنصة." }, origin);
  if (!["user", "driver", "owner"].includes(target.role)) return reply(403, { error: "حذف حسابات الإدارة محمي." }, origin);

  const { data: adminMembership, error: adminMembershipError } = await admin
    .from("admin_users").select("user_id").eq("user_id", body.userId).limit(1);
  if (adminMembershipError) return reply(500, { error: "تعذر التحقق من صلاحيات الحساب؛ لم يتم الحذف." }, origin);
  if (adminMembership?.length) return reply(403, { error: "حسابات الإدارة محمية من الحذف." }, origin);

  const checks = [
    ["cargos", "owner_id"], ["trips", "owner_id"], ["trips", "driver_id"],
    ["negotiations", "proposer_id"], ["commission_charges", "payer_id"],
    ["profile_role_requests", "user_id"], ["profile_role_requests", "reviewed_by"],
  ] as const;
  const linked: string[] = [];
  for (const [table, column] of checks) {
    const { data, error } = await admin.from(table).select("id").eq(column, body.userId).limit(1);
    if (error) return reply(500, { error: "تعذر التحقق من ارتباطات الحساب؛ لم يتم الحذف." }, origin);
    if (data?.length) linked.push(table);
  }
  if (linked.length) return reply(409, {
    error: "هذا الحساب مرتبط بسجلات تشغيلية. أوقفنا الحذف لحماية الشحنات والرحلات والطلبات والعمولات.",
    linkedTables: linked,
  }, origin);

  const { data: docs, error: docsError } = await admin.from("driver_documents")
    .select("id,driver_id,document_type,storage_path,review_status,uploaded_at")
    .eq("driver_id", body.userId);
  if (docsError) return reply(500, { error: "تعذر فحص وثائق الحساب؛ لم يتم الحذف." }, origin);
  const documentRows = docs ?? [];
  const documentPaths = documentRows.map((d: { storage_path: string }) => d.storage_path);

  const { data: auditEntry, error: auditError } = await admin.from("admin_audit_log")
    .insert({
      admin_id: OWNER_ID, action: "account_deletion_started",
      target_table: "auth.users", target_id: body.userId,
    })
    .select("id").single();
  if (auditError || !auditEntry) return reply(500, { error: "تعذر تسجيل العملية؛ لم يتم حذف الحساب." }, origin);

  // driver_documents has a restrictive Auth FK, so remove its rows first.
  // Keep storage objects until Auth deletion succeeds; restore rows if it does not.
  if (documentRows.length) {
    const { error: docsDeleteError } = await admin.from("driver_documents").delete().eq("driver_id", body.userId);
    if (docsDeleteError) {
      await admin.from("admin_audit_log").update({ action: "account_deletion_failed" }).eq("id", auditEntry.id);
      return reply(500, { error: "تعذر تجهيز وثائق الحساب؛ لم يتم الحذف." }, origin);
    }
  }

  // profiles and admin_users cascade from auth.users.
  const { error: deleteError } = await admin.auth.admin.deleteUser(body.userId);
  if (deleteError) {
    let restoreWarning: string | undefined;
    if (documentRows.length) {
      const { error: restoreError } = await admin.from("driver_documents").insert(documentRows);
      if (restoreError) restoreWarning = "تعذر استرجاع سجلات الوثائق تلقائياً؛ يلزم تدخل إداري.";
    }
    await admin.from("admin_audit_log").update({ action: restoreWarning ? "account_deletion_restore_required" : "account_deletion_failed" }).eq("id", auditEntry.id);
    return reply(500, {
      error: "تعذر حذف حساب الدخول. لم يتم تأكيد الحذف.",
      ...(restoreWarning ? { restoreWarning } : {}),
    }, origin);
  }
  let cleanupWarning: string | undefined;
  if (documentPaths.length) {
    const { error: storageError } = await admin.storage.from("driver-documents").remove(documentPaths);
    if (storageError) cleanupWarning = "تم حذف الحساب، لكن تعذر تنظيف بعض ملفات الوثائق.";
  }
  const { error: auditUpdateError } = await admin.from("admin_audit_log")
    .update({ action: cleanupWarning ? "account_deleted_cleanup_pending" : "account_permanently_deleted" })
    .eq("id", auditEntry.id);
  return reply(200, {
    success: true,
    deletedUserId: body.userId,
    ...(cleanupWarning ? { cleanupWarning } : {}),
    ...(auditUpdateError ? { auditWarning: "تم حذف الحساب، لكن تعذر تحديث سجل التدقيق." } : {}),
  }, origin);
});