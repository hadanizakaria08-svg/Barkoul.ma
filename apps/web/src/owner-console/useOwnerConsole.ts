import { useCallback, useEffect, useState } from "react";
import {
  deleteOwnerManagedAccount, loadOwnerAccounts, loadOwnerSnapshot, recordCommissionPayment,
  reviewDriverDocument, reviewRoleRequest
} from "./api";
import type { OwnerAccount, OwnerSnapshot } from "./types";

const emptySnapshot: OwnerSnapshot = {
  profiles: [], cargos: [], trips: [], negotiations: [], commission_charges: [],
  driver_documents: [], role_requests: [], audit_log: []
};

export function useOwnerConsole(enabled: boolean) {
  const [snapshot, setSnapshot] = useState<OwnerSnapshot>(emptySnapshot);
  const [accounts, setAccounts] = useState<OwnerAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true); setError("");
    try {
      const next = await loadOwnerSnapshot();
      setSnapshot(next);
      const nextAccounts = await loadOwnerAccounts();
      setAccounts(nextAccounts);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تحميل بيانات غرفة المدير.");
    } finally { setLoading(false); }
  }, [enabled]);

  useEffect(() => { void refresh(); }, [refresh]);

  const run = useCallback(async (action: () => Promise<void>, success: string) => {
    if (!enabled || busy) return;
    setBusy(true); setMessage("");
    try { await action(); setMessage(success); await refresh(); }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : "لم تكتمل العملية."); }
    finally { setBusy(false); }
  }, [enabled, busy, refresh]);

  return {
    snapshot, accounts, loading, error, busy, message, refresh,
    approveRole: (id: number, approve: boolean) => run(() => reviewRoleRequest(id, approve), approve ? "تم اعتماد الطلب." : "تم رفض الطلب."),
    reviewDocument: (id: number, status: "verified" | "rejected") => run(() => reviewDriverDocument(id, status), status === "verified" ? "تم اعتماد الوثيقة." : "تم رفض الوثيقة."),
    recordPayment: (id: number, method: "cash" | "electronic", reference?: string) => run(() => recordCommissionPayment(id, method, reference), "تم تسجيل التحصيل."),
    deleteAccount: (id: string) => run(() => deleteOwnerManagedAccount(id), "تم تنفيذ طلب حذف الحساب.")
  };
}
