import { getSupabase } from "@barkoul/data";
import type { OwnerAccount, OwnerSnapshot } from "./types";

function isIsolatedPreview(): boolean {
  return typeof window !== "undefined"
    && window.location.hostname.endsWith(".barkoul-ma-3ik.pages.dev")
    && window.location.hostname !== "barkoul-ma-3ik.pages.dev";
}

function requireClient() {
  const db = getSupabase();
  if (!db) throw new Error("خدمة المنصة غير متاحة في هذه البيئة.");
  return db;
}

export async function loadOwnerSnapshot(): Promise<OwnerSnapshot> {
  const db = requireClient();
  const { data: identity, error: identityError } = await db.auth.getUser();
  if (identityError || !identity.user) throw new Error("يلزم تسجيل الدخول مجدداً.");
  // Preview authenticates with the original owner identity and calls the
  // production read-only dashboard endpoint. Server-side OWNER_ID validation
  // remains authoritative.
  const { data, error } = await db.functions.invoke("owner-admin-dashboard", { body: {} });
  if (error || data?.error) throw new Error("رفض الخادم تحميل لوحة المدير أو تعذر الاتصال.");
  const documents = await Promise.all((data?.driver_documents ?? []).map(async (doc: any) => {
    const { data: signed, error: signedError } = await db.storage
      .from("driver-documents").createSignedUrl(doc.storage_path, 180);
    return { ...doc, signed_url: signedError ? undefined : signed?.signedUrl };
  }));
  return {
    profiles: data?.profiles ?? [], cargos: data?.cargos ?? [], trips: data?.trips ?? [],
    negotiations: data?.negotiations ?? [], commission_charges: data?.commission_charges ?? [],
    driver_documents: documents, role_requests: data?.role_requests ?? [], audit_log: data?.audit_log ?? []
  } as OwnerSnapshot;
}

export async function loadOwnerAccounts(): Promise<OwnerAccount[]> {
  // Preview deployments use an isolated test project and deliberately expose no account-deletion API.
  if (isIsolatedPreview()) return [];
  const db = requireClient();
  const { data: identity, error: identityError } = await db.auth.getUser();
  if (identityError || !identity.user) throw new Error("يلزم تسجيل الدخول مجدداً.");
  const { data, error } = await db.functions.invoke("owner-account-control", { body: { action: "list" } });
  if (error || data?.error) throw new Error("تعذر تحميل الحسابات.");
  return (data?.accounts ?? []) as OwnerAccount[];
}

export async function reviewRoleRequest(id: number, approve: boolean): Promise<void> {
  if (isIsolatedPreview()) throw new Error("هذه نسخة اختبارية للعرض فقط؛ العمليات الإدارية معطلة فيها.");
  const db = requireClient();
  const { error } = await db.rpc("admin_review_role_request", { p_request_id: id, p_approve: approve });
  if (error) throw error;
}
export async function reviewDriverDocument(id: number, status: "verified" | "rejected"): Promise<void> {
  if (isIsolatedPreview()) throw new Error("هذه نسخة اختبارية للعرض فقط؛ العمليات الإدارية معطلة فيها.");
  const db = requireClient();
  const { error } = await db.rpc("admin_review_driver_document", { p_document_id: id, p_status: status });
  if (error) throw error;
}
export async function recordCommissionPayment(id: number, method: "cash" | "electronic", reference?: string): Promise<void> {
  if (isIsolatedPreview()) throw new Error("هذه نسخة اختبارية للعرض فقط؛ العمليات الإدارية معطلة فيها.");
  const db = requireClient();
  const { error } = await db.rpc("admin_record_commission_payment", {
    p_charge_id: id, p_method: method, p_reference: method === "electronic" ? reference?.trim() : null
  });
  if (error) throw error;
}
export async function deleteOwnerManagedAccount(userId: string): Promise<void> {
  if (isIsolatedPreview()) throw new Error("هذه نسخة اختبارية للعرض فقط؛ العمليات الإدارية معطلة فيها.");
  const db = requireClient();
  const { data, error } = await db.functions.invoke("owner-account-control", {
    body: { action: "delete", userId, confirmation: "حذف نهائياً" }
  });
  if (error || data?.error) throw new Error(data?.error || "تعذر حذف الحساب.");
}
