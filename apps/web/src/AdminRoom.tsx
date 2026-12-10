import { useCallback, useEffect, useState } from "react";
import type { ProfileRole } from "@barkoul/domain";
import { getSupabase } from "@barkoul/data";
import { vehiclePhotoFor } from "./vehiclePhotos";
import DriverManagement from "./DriverManagement";

interface AdminRoomProps {
  user: { id: string } | null;
  profileRole: ProfileRole | null;
  profileLoading: boolean;
  profileError: string;
  onRefreshRole: () => void;
  onSignOut: () => void;
  onSignInWithPasskey: () => void;
  passkeyBusy: boolean;
  passkeyMessage: string;
}

interface DriverDocument { id:number; driver_id:string; document_type:string; storage_path:string; review_status:"pending"|"verified"|"rejected"; uploaded_at:string; signed_url?:string; }
interface AuditEntry { id:number; admin_id:string|null; action:string; target_table:string|null; target_id:string|null; created_at:string; }
interface SecurityEvidenceEntry { sequence_id:number; event_id:string; occurred_at:string; event_type:string; event_hash:string; previous_hash:string; }
interface AdminProfile { id:string; full_name:string|null; phone:string|null; role:string; created_at:string; }
interface AdminCargo { id:number; title:string; origin_city:string; destination_city:string; goods_type?:string|null; weight_text?:string|null; truck_type?:string|null; loading_date?:string|null; offered_price_mad?:number|null; status:string; created_at:string; owner_id?:string; owner?:{id:string;full_name:string|null;phone:string|null;role:string}|null; }
interface AdminTrip { id:number; cargo_id:number; owner_id:string; driver_id:string; agreed_price_mad:number|null; status:string; last_latitude:number|null; last_longitude:number|null; location_updated_at:string|null; created_at:string; owner?:AdminProfile|null; driver?:AdminProfile|null; cargo?:AdminCargo|null; }
interface AdminNegotiation { id:number; cargo_id:number; proposer_id:string; proposed_price_mad:number; message:string|null; status:string; created_at:string; proposer?:AdminProfile|null; cargo?:AdminCargo|null; }
interface CommissionCharge {id:number;trip_id:number;payer_id:string;payer_role:"owner"|"driver";amount_mad:number;status:"due"|"paid"|"waived";payment_method:string|null;payment_reference:string|null;created_at:string;}

function phoneCallUrl(phone: string | null | undefined): string | null {
  const digits = (phone || "").replace(/\D/g, "");
  if (!digits) return null;
  const international = digits.startsWith("00") ? digits.slice(2)
    : digits.startsWith("212") ? digits
    : digits.startsWith("0") ? "212" + digits.slice(1)
    : digits.length === 9 ? "212" + digits : digits;
  return /^212[5-7]\d{8}$/.test(international) ? "tel:+" + international : null;
}

function whatsappContactUrl(phone: string | null | undefined, message: string): string | null {
  const digits = (phone || "").replace(/\D/g, "");
  if (!digits) return null;
  const international = digits.startsWith("00") ? digits.slice(2)
    : digits.startsWith("212") ? digits
    : digits.startsWith("0") ? "212" + digits.slice(1)
    : digits.length === 9 ? "212" + digits : digits;
  if (!/^212[5-7]\d{8}$/.test(international)) return null;
  return "https://wa.me/" + international + "?text=" + encodeURIComponent(message);
}

interface RoleRequest {
  id: number;
  user_id: string;
  requested_role: "driver" | "owner";
  status: "pending" | "approved" | "rejected";
  created_at: string;
}




export default function AdminRoom({
  user, profileRole, profileLoading, profileError, onRefreshRole, onSignOut,
  onSignInWithPasskey, passkeyBusy, passkeyMessage
}: AdminRoomProps) {
  const [requests, setRequests] = useState<RoleRequest[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionMessage, setActionMessage] = useState("");
  const [documents,setDocuments]=useState<DriverDocument[]>([]);
  const [audit,setAudit]=useState<AuditEntry[]>([]);
  const [securityEvidence,setSecurityEvidence]=useState<SecurityEvidenceEntry[]>([]);
  const [evidenceChainValid,setEvidenceChainValid]=useState<boolean|null>(null);
  const [adminCargos,setAdminCargos]=useState<AdminCargo[]>([]);
  const [adminProfiles,setAdminProfiles]=useState<AdminProfile[]>([]);
  const [adminTrips,setAdminTrips]=useState<AdminTrip[]>([]);
  const [adminNegotiations,setAdminNegotiations]=useState<AdminNegotiation[]>([]);
  const [charges,setCharges]=useState<CommissionCharge[]>([]);
  const [paymentReference,setPaymentReference]=useState("");
  const [adminDataError,setAdminDataError]=useState("");
  const [ownerAccounts, setOwnerAccounts] = useState<Array<{id:string;full_name:string|null;phone:string|null;role:string;created_at:string}>>([]);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [accountControlMessage, setAccountControlMessage] = useState("");
  const [accountControlBusy, setAccountControlBusy] = useState(false);
  const isSoleOwner = user?.id === "a3b23013-76e3-4132-9983-c30230b859b0";
  const authConfigured = Boolean(getSupabase());
  const homeLink = <a className="button button-light" href="#">العودة إلى المنصة</a>;
  const loadRequests = useCallback(async () => {
    const db = getSupabase();
    if (!db) return;
    setLoadingRequests(true); setRequestError("");
    try {
      const { data, error } = await db.functions.invoke("owner-admin-dashboard", { body: {} });
      if (error || data?.error) throw error ?? new Error(data.error);
      setRequests(((data?.role_requests ?? []).filter((item: RoleRequest) => item.status === "pending")) as RoleRequest[]);
    } catch {
      setRequestError("تعذر تحميل الطلبات. تحقق من الاتصال وصلاحيات قاعدة البيانات.");
    } finally { setLoadingRequests(false); }
  }, []);

  const loadAdminData = useCallback(async () => {
    const db=getSupabase(); if(!db||profileRole!=="admin")return;
    setAdminDataError("");
    try {
      const { data, error } = await db.functions.invoke("owner-admin-dashboard", { body: {} });
      if (error || data?.error) throw error ?? new Error(data.error);
      const signed=await Promise.all((data?.driver_documents ?? []).map(async(d:any)=>{
        const {data: signedData}=await db.storage.from("driver-documents").createSignedUrl(d.storage_path,300);
        return {...d,signed_url:signedData?.signedUrl};
      }));
      setDocuments(signed as DriverDocument[]);
      setAudit((data?.audit_log ?? []) as AuditEntry[]);
      setSecurityEvidence((data?.security_evidence_chain ?? []) as SecurityEvidenceEntry[]);
      setEvidenceChainValid(typeof data?.security_evidence_chain_integrity === "boolean" ? data.security_evidence_chain_integrity : null);
      setAdminCargos((data?.cargos ?? []) as AdminCargo[]);
      setCharges((data?.commission_charges ?? []) as CommissionCharge[]);
      setAdminProfiles((data?.profiles ?? []) as AdminProfile[]);
      setAdminTrips((data?.trips ?? []) as AdminTrip[]);
      setAdminNegotiations((data?.negotiations ?? []) as AdminNegotiation[]);
      setRequests(((data?.role_requests ?? []).filter((item: RoleRequest) => item.status === "pending")) as RoleRequest[]);
    } catch {setAdminDataError("تعذر تحميل بيانات الإدارة. تحقق من سياسات القراءة والاتصال.");}
  },[profileRole]);

  async function recordCommission(id:number,method:"cash"|"electronic"){
    const db=getSupabase();if(!db||profileRole!=="admin")return;
    if(method==="electronic"&&!paymentReference.trim()){setActionMessage("أدخل مرجع العملية الإلكترونية بعد التحقق منها.");return;}
    setBusyId(id);setActionMessage("");
    try{const {error}=await db.rpc("admin_record_commission_payment",{p_charge_id:id,p_method:method,p_reference:method==="electronic"?paymentReference.trim():null});
      if(error)throw error;setPaymentReference("");setActionMessage("تم تسجيل التحصيل بعد التحقق.");await loadAdminData();
    }catch{setActionMessage("تعذر تسجيل التحصيل. تحقق من حالة العمولة والمرجع.");}finally{setBusyId(null);}
  }

  async function reviewDocument(id:number,status:"verified"|"rejected"){
    const db=getSupabase();if(!db||profileRole!=="admin")return;
    setBusyId(id);setActionMessage("");
    try{const {error}=await db.rpc("admin_review_driver_document",{p_document_id:id,p_status:status});
      if(error)throw error;setActionMessage(status==="verified"?"تم اعتماد الوثيقة.":"تم رفض الوثيقة.");await loadAdminData();
    }catch{setActionMessage("تعذر تحديث حالة الوثيقة.");}finally{setBusyId(null);}
  }

  const loadOwnerAccounts = useCallback(async () => {
    const db = getSupabase();
    if (!db || !isSoleOwner) return;
    setAccountControlBusy(true); setAccountControlMessage("");
    try {
      const { data, error } = await db.functions.invoke("owner-account-control", { body: { action: "list" } });
      if (error) throw error;
      setOwnerAccounts((data?.accounts ?? []) as typeof ownerAccounts);
    } catch {
      setAccountControlMessage("تعذر تحميل الحسابات. تأكد من تسجيل الدخول ثم أعد المحاولة.");
    } finally { setAccountControlBusy(false); }
  }, [isSoleOwner]);

  async function permanentlyDeleteAccount() {
    const db = getSupabase();
    if (!db || !isSoleOwner || !selectedAccountId || deleteConfirmation !== "حذف نهائياً") return;
    setAccountControlBusy(true); setAccountControlMessage("");
    try {
      const { data, error } = await db.functions.invoke("owner-account-control", {
        body: { action: "delete", userId: selectedAccountId, confirmation: deleteConfirmation }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setAccountControlMessage("تم حذف الحساب نهائياً.");
      setSelectedAccountId(""); setDeleteConfirmation("");
      await loadOwnerAccounts();
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setAccountControlMessage(message.includes("409") || message.includes("linked") || message.includes("مرتبط")
        ? "لم يُحذف الحساب: لديه شحنات أو رحلات أو مفاوضات أو عمولات مرتبطة. حُفظت البيانات لحمايتها."
        : "لم يكتمل الحذف. لم نعرض صلاحية الحذف لأي حساب آخر؛ حدّث القائمة وحاول بعد مراجعة السبب.");
    } finally { setAccountControlBusy(false); }
  }

  useEffect(() => {
    if (user && profileRole === "admin") { void loadRequests(); void loadAdminData(); }
    if (user?.id === "a3b23013-76e3-4132-9983-c30230b859b0") { void loadOwnerAccounts(); }
  }, [user?.id, profileRole, loadRequests, loadAdminData, loadOwnerAccounts]);

  async function reviewRequest(id: number, approve: boolean) {
    const db = getSupabase();
    if (!db || profileRole !== "admin") return;
    setBusyId(id); setActionMessage("");
    try {
      const { error } = await db.rpc("admin_review_role_request", {
        p_request_id: id, p_approve: approve
      });
      if (error) throw error;
      setActionMessage(approve ? "تم اعتماد الطلب وتفعيل الدور." : "تم رفض الطلب.");
      await loadRequests();
      await loadAdminData();
    } catch {
      setActionMessage("تعذر تنفيذ القرار. ربما تمت مراجعة الطلب مسبقاً؛ حدّث القائمة.");
    } finally { setBusyId(null); }
  }

  if (!user) {
    return <main className="admin-gate" dir="rtl"><section className="admin-gate-card">
      <div className="admin-lock" aria-hidden="true">🔒</div><p className="eyebrow">منطقة محمية</p>
      <h1>غرفة المدير</h1><p>هذه المنطقة خاصة بحسابات الإدارة المصرّح لها فقط. سجّل الدخول أولاً.</p>
      <div className="admin-gate-actions">
        <button type="button" className="button button-primary" onClick={onSignInWithPasskey} disabled={passkeyBusy || !authConfigured}>{passkeyBusy ? "جارٍ التحقق بالبصمة…" : "الدخول بالبصمة أو مفتاح المرور"}</button>
        {!authConfigured && <p className="form-message" role="status">الدخول غير متاح في هذه المعاينة حتى ربط خدمة حسابات اختبارية آمنة. لم يتم ربط قاعدة بيانات الإنتاج.</p>}
        {passkeyMessage && <p className="form-message" role="status">{passkeyMessage}</p>}
        {homeLink}<a className="button button-light" href="./">العودة إلى تسجيل الدخول بكلمة المرور</a>
      </div>
    </section></main>;
  }
  if (profileLoading) {
    return <main className="admin-gate" dir="rtl"><section className="admin-gate-card" aria-live="polite">
      <div className="admin-lock" aria-hidden="true">⏳</div><h1>جارٍ التحقق من صلاحية المدير</h1>
      <p>لن تظهر لوحة الإدارة قبل اكتمال التحقق.</p></section></main>;
  }
  if (profileError) {
    return <main className="admin-gate" dir="rtl"><section className="admin-gate-card" role="alert">
      <div className="admin-lock" aria-hidden="true">⚠️</div><h1>تعذر التحقق من الصلاحية</h1>
      <p>تم إيقاف الوصول إلى غرفة المدير احتياطياً.</p>
      <div className="admin-gate-actions"><button className="button button-primary" onClick={onRefreshRole}>إعادة التحقق</button>{homeLink}</div>
    </section></main>;
  }
  if (user.id !== "a3b23013-76e3-4132-9983-c30230b859b0") {
    return <main className="admin-gate" dir="rtl"><section className="admin-gate-card" role="alert">
      <div className="admin-lock" aria-hidden="true">🔒</div><p className="eyebrow">صلاحية المالك الحصرية</p>
      <h1>الدخول إلى غرفة المدير مخصص لمالك المنصة</h1>
      <p>لا يمكن لأي مدير آخر الدخول إلى غرفة المدير الرئيسية أو استخدام صلاحيات المالك.</p>
      <div className="admin-gate-actions">
        <button className="button button-primary" onClick={onSignOut}>تسجيل الخروج</button>
        {homeLink}
      </div>
    </section></main>;
  }
  if (profileRole !== "admin") {
    return <main className="admin-gate" dir="rtl"><section className="admin-gate-card" role="alert">
      <div className="admin-lock" aria-hidden="true">⛔</div><p className="eyebrow">وصول مرفوض</p>
      <h1>هذه الغرفة للمدير فقط</h1><p>حسابك لا يحمل صلاحية المدير. لم يتم تحميل أي بيانات إدارية.</p>
      <p>الحساب الحالي لا يملك صلاحية المدير أو لم يكتمل تحميل الدور. لم يتم عرض بيانات الحساب الخاصة. إذا كان هذا حساب المدير، اضغط إعادة التحقق؛ وإلا سجّل الخروج وبدّل الحساب.</p>
      <div className="admin-gate-actions">
        <button className="button button-outline" onClick={onRefreshRole}>إعادة التحقق من الصلاحية</button>
        <button className="button button-primary" onClick={onSignOut}>تسجيل الخروج وتبديل الحساب</button>
        {homeLink}
      </div>
    </section></main>;
  }

  return <div className="admin-shell" dir="rtl">
    <header className="admin-topbar"><a className="brand" href="#">Barkoul<span>.ma</span></a>
      <div className="admin-topbar-actions"><span className="admin-session"><span className="admin-session-dot" /> جلسة مدير موثقة</span>
        <a className="button button-primary party-contact-entry" href="#owner-contact-center">التواصل بين الأطراف</a>{homeLink}<button className="button button-outline" onClick={onSignOut}>تسجيل الخروج</button></div>
    </header>
    <main className="admin-main">
      <section className="owner-dashboard-hero">
        <div className="owner-hero-copy">
          <p className="eyebrow">لوحة التحكم الشاملة</p><h1>غرفة المدير <span aria-hidden="true">👑</span></h1>
          <p>مركز مراقبة Barkoul.ma وإدارة عمليات النقل في المغرب</p>
        </div>
        <div className="owner-hero-vehicles" aria-label="مركبات النقل">
          <img src={vehiclePhotoFor("شاحنة كبيرة")} alt="شاحنة كبيرة"/>
          <img src={vehiclePhotoFor("شاحنة صغيرة")} alt="شاحنة متوسطة"/>
          <img src={vehiclePhotoFor("حافلة سياحية")} alt="حافلة"/>
        </div>
      </section>
      <section className="admin-visual-menu" aria-labelledby="admin-visual-menu-title">
        <div className="admin-visual-menu-heading">
          <div><p className="eyebrow">إدارة بالصور</p><h2 id="admin-visual-menu-title">اختر القسم بالضغط على صورته</h2><p>واجهة مباشرة وبسيطة، دون قوائم تقنية مزدحمة.</p></div>
          <div className="admin-visual-actions">
            <a className="button button-primary" href="#owner-requests">＋ طلبات الإضافة</a>
            {isSoleOwner && <a className="button button-danger" href="#owner-accounts">حذف حساب</a>}
          </div>
        </div>
        <div className="admin-visual-grid">
          <a className="admin-visual-tile" href="#owner-driver-management">
            <img src={vehiclePhotoFor("شاحنة كبيرة")} alt="إدارة السائقين" loading="lazy"/>
            <span><strong>السائقون</strong><small>عرض الحسابات وإدارتها</small></span><b>فتح القسم ←</b>
          </a>
          <a className="admin-visual-tile" href="#owner-cargos">
            <img src={vehiclePhotoFor("شاحنة صغيرة")} alt="إدارة الشحنات" loading="lazy"/>
            <span><strong>الشحنات</strong><small>الطلبات والأسعار والمسارات</small></span><b>فتح القسم ←</b>
          </a>
          <a className="admin-visual-tile" href="#owner-trips">
            <img src={vehiclePhotoFor("حافلة سياحية")} alt="إدارة الرحلات" loading="lazy"/>
            <span><strong>الرحلات</strong><small>السائق والمركبة وحالة الرحلة</small></span><b>فتح القسم ←</b>
          </a>
          <a className="admin-visual-tile" href="#owner-users">
            <img src={vehiclePhotoFor("شاحنة كبيرة")} alt="إدارة الحسابات" loading="lazy"/>
            <span><strong>الحسابات</strong><small>المستخدمون وطلبات تفعيل الأدوار</small></span><b>فتح القسم ←</b>
          </a>
          <a className="admin-visual-tile admin-contact-tile" href="#owner-contact-center">
            <img src={vehiclePhotoFor("شاحنة كبيرة")} alt="مركز التواصل بين الأطراف" loading="lazy"/>
            <span><strong>التواصل بين الأطراف</strong><small>الزبون وصاحب البضاعة والسائق</small></span><b>فتح مركز التواصل ←</b>
          </a>
        </div>
      </section>
      <nav className="owner-admin-nav" aria-label="أقسام غرفة المدير">
        <a href="#owner-overview">الرئيسية</a><a href="#owner-accounts">الحسابات</a><a href="#owner-users">المستخدمون</a>
        <a href="#owner-requests">الطلبات</a><a href="#owner-documents">السائقون والوثائق</a><a href="#owner-cargos">الشحنات</a>
        <a href="#owner-security">مركز الحماية</a><a href="#owner-contact-center">التواصل</a><a href="#owner-trips">الرحلات</a><a href="#owner-negotiations">المفاوضات</a><a href="#owner-commissions">العمولات</a><a href="#owner-audit">سجل التدقيق</a>
      </nav>
      <DriverManagement />
      <section id="owner-security" className="admin-section owner-security-center" aria-labelledby="owner-security-title">
        <div className="section-heading"><div><p className="eyebrow">Barkoul Security Controller</p><h2 id="owner-security-title">مركز الحماية والتحكم الأمني</h2><p className="muted">لوحة مراقبة مركزية داخل غرفة المدير. تعرض الحالة الفعلية المعروفة دون اختلاق تنبيهات أو سجلات غير متوفرة.</p></div>
          <button className="button button-outline" onClick={()=>{onRefreshRole();void loadAdminData();}}>إعادة فحص الصلاحية والبيانات</button></div>
        <div className="owner-security-grid">
          <article className="owner-security-card owner-security-primary"><span className="owner-security-icon" aria-hidden="true">🛡️</span><div><small>المتحكم الأمني المركزي</small><h3>موجود في مسار المصادقة</h3><p>طلبات تسجيل الدخول بالبصمة ومفاتيح المرور وإدارتها تمر عبر وحدة التحكم المركزية.</p></div><span className="owner-security-state">مفعّل برمجياً</span></article>
          <article className="owner-security-card"><span className="owner-security-icon" aria-hidden="true">🔐</span><div><small>الهوية والجلسات</small><h3>Supabase Auth</h3><p>يبقى المرجع المعتمد للتحقق من الحساب وإصدار الجلسة؛ لا تستبدله لوحة المدير.</p></div><span className="owner-security-state">مصدر الهوية</span></article>
          <article className="owner-security-card"><span className="owner-security-icon" aria-hidden="true">👆</span><div><small>البصمة والتعرّف على الوجه</small><h3>على جهاز المستخدم</h3><p>يتولى الهاتف المطابقة محلياً. لا يستطيع الموقع قراءة البصمة أو صورة الوجه أو عرضها في هذه اللوحة.</p></div><span className="owner-security-state">خصوصية الجهاز</span></article>
          <article className="owner-security-card owner-security-warning"><span className="owner-security-icon" aria-hidden="true">🌐</span><div><small>نطاق مفاتيح المرور</small><h3>النطاق النهائي غير مثبت</h3><p>المفاتيح مقيدة حالياً بالنطاق القديم المهيأ. لن نفعّلها على barkoul.ma قبل ضبط النطاق وRP ID في خدمة المصادقة.</p></div><span className="owner-security-state">يحتاج إعداداً</span></article>
          <article className="owner-security-card owner-security-warning"><span className="owner-security-icon" aria-hidden="true">✉️</span><div><small>استعادة كلمة المرور</small><h3>عبر خدمة المصادقة</h3><p>مسار الاستعادة يعتمد على Supabase Auth والبريد الموثق. إعداد مزود إرسال مستقل لم يكتمل بعد.</p></div><span className="owner-security-state">بانتظار البريد</span></article>
          <article className="owner-security-card owner-security-muted"><span className="owner-security-icon" aria-hidden="true">📡</span><div><small>مراقبة الهجمات المباشرة</small><h3>غير موصولة بعد</h3><p>لا توجد حالياً تغذية أحداث مباشرة أو نظام WAF نشط. سجل التدقيق يعرض الأحداث الإدارية التي تصل من الخادم فقط.</p></div><span className="owner-security-state">غير متاح حالياً</span></article>
        </div>
          <article className="owner-security-card owner-security-warning">
            <span className="owner-security-icon" aria-hidden="true">🪤</span>
            <div><small>Phantom Room · بيانات وأكواد طُعمية</small><h3>ثلاثة موارد اصطناعية معزولة</h3>
              <p>سجل شحنات وهمي، خزنة وثائق وهمية، ومفاتيح تضليل غير صالحة. الوصول يسجل حدثاً خادمياً في سلسلة الأدلة؛ لا توجد بيانات مستخدمين حقيقية داخلها.</p>
              <p><code dir="ltr">phantom-cargo-ledger</code> · <code dir="ltr">phantom-driver-vault</code> · <code dir="ltr">phantom-config-keys</code></p>
              <p>يتطلب تفعيلها تطبيق ترحيل قاعدة البيانات ونشر وظيفة الاستقبال. لا تُعد المراقبة حية قبل ذلك.</p>
            </div><span className="owner-security-state">الكود جاهز · بانتظار النشر</span>
          </article>
        <article className="owner-security-card owner-evidence-chain" aria-labelledby="owner-evidence-title">
          <span className="owner-security-icon" aria-hidden="true">⛓️</span>
          <div>
            <small>Evidence Chain · SHA-256</small><h3 id="owner-evidence-title">سلسلة الأدلة الأمنية</h3>
            <p>{evidenceChainValid === true ? "تم التحقق من ترابط البصمات دون اكتشاف تغيير." : evidenceChainValid === false ? "فشل التحقق من سلامة السلسلة؛ يلزم التحقيق." : "لم تصل نتيجة التحقق من الخادم بعد."}</p>
            <p>الأحداث المسجلة: {securityEvidence.length.toLocaleString("ar-MA")} · آخر 100 حدث كحد أقصى.</p>
            {securityEvidence.length > 0 && <ul className="owner-evidence-list">{securityEvidence.slice(0,5).map(item => <li key={item.event_id}><strong>{item.event_type}</strong><time dateTime={item.occurred_at}>{new Date(item.occurred_at).toLocaleString("ar-MA")}</time><code dir="ltr">{item.event_hash.slice(0,16)}…</code></li>)}</ul>}
          </div>
          <span className="owner-security-state">{evidenceChainValid === true ? "سليمة" : evidenceChainValid === false ? "تحذير" : "بانتظار التحقق"}</span>
        </article>
        <div className="owner-security-boundary"><strong>حدود التحكم الآمن</strong><p>هذه اللوحة للمراقبة وعرض الحالة. لا تغيّر إعدادات Supabase أو DNS أو مفاتيح التشفير، ولا توقف وسائل الدخول تلقائياً. أي تغيير حساس يجب أن يمر بتحقق خادمي واختبار قبل اعتماده.</p></div>
      </section>
      <section id="owner-overview" className="owner-kpi-grid" aria-label="ملخص المنصة">
        <article className="owner-kpi owner-kpi-blue"><span>💰</span><div><small>إجمالي العمولات المسجلة</small><strong>{charges.reduce((sum, charge) => sum + Number(charge.amount_mad || 0), 0).toLocaleString("ar-MA")} د.م</strong><small>حسب سجلات العمولات الحالية</small></div></article>
        <article className="owner-kpi owner-kpi-green"><span>🤝</span><div><small>الشحنات المنشورة</small><strong>{adminCargos.length.toLocaleString("ar-MA")}</strong><small>المعروضة في سجل المنصة</small></div></article>
        <article className="owner-kpi owner-kpi-orange"><span>🚚</span><div><small>وثائق السائقين</small><strong>{documents.length.toLocaleString("ar-MA")}</strong><small>ملفات محمّلة للمراجعة</small></div></article>
        <article className="owner-kpi owner-kpi-purple"><span>📦</span><div><small>طلبات تفعيل جديدة</small><strong>{requests.length.toLocaleString("ar-MA")}</strong><small>طلبات معلقة حالياً</small></div></article>
      </section>
      <section className="owner-dashboard-grid">
        <article className="owner-panel owner-recent-panel">
          <header><h2>آخر الشحنات</h2><span>🚛</span></header>
          {adminCargos.length === 0 ? <p className="empty">لا توجد شحنات مسجلة حالياً.</p> : adminCargos.slice(0,5).map(cargo => <div className="owner-cargo-row" key={cargo.id}>
            <div className="owner-cargo-thumb"><img src={vehiclePhotoFor(cargo.truck_type)} alt={cargo.truck_type || "مركبة الشحن"} loading="lazy"/></div><div className="owner-cargo-info"><strong>{cargo.title}</strong><small>{cargo.origin_city} ← {cargo.destination_city}</small><small>الحالة: {cargo.status}</small></div><bdi>#{cargo.id}</bdi>
          </div>)}
          <a className="button button-light" href="#owner-cargos">عرض جميع الشحنات</a>
        </article>
        <article className="owner-panel owner-map-panel">
          <header><h2>خريطة المغرب – مسارات الشحن</h2><span>📍</span></header>
          <div className="owner-route-visual" role="img" aria-label="رسم توضيحي لمسارات الشحن بين مدن المغرب">
            <div className="owner-route-water">المحيط الأطلسي</div><div className="owner-route-land"></div>
            <span className="owner-city owner-city-casa">الدار البيضاء</span><span className="owner-city owner-city-tanger">طنجة</span><span className="owner-city owner-city-marrakech">مراكش</span>
            <svg viewBox="0 0 600 320" preserveAspectRatio="none" aria-hidden="true"><path d="M160 238 C205 205 218 165 290 158 S360 100 390 55" fill="none" stroke="#ffd12b" strokeWidth="6" strokeLinecap="round" strokeDasharray="10 8"/></svg>
          </div>
          <small className="owner-map-note">رسم توضيحي فقط؛ لا يعرض تتبع GPS حياً في هذه النسخة.</small>
        </article>
        <article className="owner-panel owner-selected-panel">
          <header><h2>تفاصيل الشحنات والعمليات</h2><span>🔎</span></header>
          <p>تُعرض بيانات الزبون والسائق عند توفر ربطها بسجل الشحنة.</p>
          <div className="owner-detail-line"><span>الشحنات المنشورة</span><strong>{adminCargos.length}</strong></div>
          <div className="owner-detail-line"><span>العمولات المسجلة</span><strong>{charges.length}</strong></div>
          <div className="owner-detail-line"><span>وثائق السائقين</span><strong>{documents.length}</strong></div>
          <div className="owner-detail-line"><span>طلبات تفعيل معلقة</span><strong>{requests.length}</strong></div>
          <a className="button button-primary" href="#owner-cargos">فتح سجل الشحنات</a>
        </article>
      </section>
      <section id="owner-contact-center" className="admin-section owner-contact-center" aria-labelledby="owner-contact-title">
        <div className="section-heading">
          <div><p className="eyebrow">مركز إدارة العلاقات</p><h2 id="owner-contact-title">التواصل بين الأطراف</h2>
            <p className="muted">من هنا تدير التواصل بين الزبون وصاحب البضاعة والسائق. الاتصال وواتساب يفتحان تطبيقك مباشرة.</p></div>
          <span className="owner-contact-count">{adminTrips.length} رحلة</span>
        </div>
        <div className="owner-contact-intro">
          <strong>صلاحيات غرفة المدير</strong>
          <p>اختر الرحلة ثم تواصل مع صاحب البضاعة أو السائق. لا يتم إنشاء محادثة أو إرسال رسالة تلقائياً؛ أنت تختار فتح وسيلة التواصل.</p>
        </div>
        {adminTrips.length===0 ? <p className="empty">لا توجد رحلات مرتبطة حالياً. ستظهر هنا جهات الاتصال عند تسجيل الرحلات.</p> :
          <div className="owner-contact-grid">{adminTrips.map(trip=><article className="owner-contact-card" key={"contact-"+trip.id}>
            <div className="owner-contact-card-head"><span>رحلة #{trip.id}</span><b>{trip.status}</b></div>
            <p className="owner-contact-route">{trip.cargo?.origin_city || "—"} <span>←</span> {trip.cargo?.destination_city || "—"}</p>
            <div className="owner-contact-person"><div><strong>صاحب البضاعة / الزبون</strong><span>{trip.owner?.full_name || "غير متوفر"}</span><bdi>{trip.owner?.phone || "رقم غير متوفر"}</bdi></div>
              {phoneCallUrl(trip.owner?.phone) && <a className="admin-call-link" href={phoneCallUrl(trip.owner?.phone)!}>📞 اتصال</a>}
              {whatsappContactUrl(trip.owner?.phone, "مرحباً، نتواصل معك بخصوص رحلتك على Barkoul.ma.") && <a className="admin-whatsapp-link" href={whatsappContactUrl(trip.owner?.phone, "مرحباً، نتواصل معك بخصوص رحلتك على Barkoul.ma.")!} target="_blank" rel="noopener noreferrer">واتساب</a>}
            </div>
            <div className="owner-contact-person"><div><strong>السائق</strong><span>{trip.driver?.full_name || "غير متوفر"}</span><bdi>{trip.driver?.phone || "رقم غير متوفر"}</bdi></div>
              {phoneCallUrl(trip.driver?.phone) && <a className="admin-call-link" href={phoneCallUrl(trip.driver?.phone)!}>📞 اتصال</a>}
              {whatsappContactUrl(trip.driver?.phone, "مرحباً، نتواصل معك بخصوص رحلتك على Barkoul.ma.") && <a className="admin-whatsapp-link" href={whatsappContactUrl(trip.driver?.phone, "مرحباً، نتواصل معك بخصوص رحلتك على Barkoul.ma.")!} target="_blank" rel="noopener noreferrer">واتساب</a>}
            </div>
            <small className="owner-contact-note">السعر المتفق عليه: {trip.agreed_price_mad == null ? "غير محدد" : Number(trip.agreed_price_mad).toLocaleString("ar-MA")+" د.م"}</small>
          </article>)}</div>}
      </section>
      <section className="owner-owner-controls">
        <div><small>صلاحية المالك الحصرية</small><h2>إدارة الحسابات والأمان</h2><p>حذف الحسابات متاح للمالك الموثق وحده، مع سجل تدقيق وحماية الحسابات المرتبطة بعمليات.</p></div>
        <a className="button button-primary" href="#owner-account-control-title">إدارة الحسابات</a>
      </section>
      <section className="admin-welcome"><p className="eyebrow">مساحة الإدارة الخاصة</p><h1>غرفة المدير</h1>
        <p>مركز مراقبة Barkoul.ma وإدارة العمليات والصلاحيات.</p></section>
      {isSoleOwner && <section id="owner-accounts" className="admin-section" aria-labelledby="owner-account-control-title">
        <div className="section-heading"><div><p className="eyebrow">صلاحية المالك الحصرية</p><h2 id="owner-account-control-title">حذف حساب نهائياً</h2></div>
          <button className="button button-outline" onClick={()=>void loadOwnerAccounts()} disabled={accountControlBusy}>تحديث الحسابات</button></div>
        <p className="notice notice-warn">هذه الصلاحية تخص مالك المنصة وحده. لا يمكن حذف حسابك أو حسابات الإدارة. الحسابات المرتبطة بشحنات أو رحلات أو مفاوضات أو عمولات تُحمى من الحذف حتى لا تضيع السجلات.</p>
        <label>اختر حساباً
          <select value={selectedAccountId} onChange={e=>setSelectedAccountId(e.target.value)} disabled={accountControlBusy}>
            <option value="">— اختر حساباً —</option>
            {ownerAccounts.map(account=><option key={account.id} value={account.id}>
              {(account.full_name || account.phone || "حساب بدون اسم") + " · " + (account.role==="driver"?"سائق":account.role==="owner"?"صاحب بضائع":"مستخدم") + " · " + account.id.slice(0,8)}
            </option>)}
          </select>
        </label>
        <label>اكتب للتأكيد: حذف نهائياً
          <input value={deleteConfirmation} onChange={e=>setDeleteConfirmation(e.target.value)} placeholder="حذف نهائياً" autoComplete="off" />
        </label>
        <button className="button button-primary" disabled={accountControlBusy || !selectedAccountId || deleteConfirmation!=="حذف نهائياً"} onClick={()=>void permanentlyDeleteAccount()}>
          {accountControlBusy?"جارٍ التنفيذ…":"حذف الحساب المحدد نهائياً"}
        </button>
        {accountControlMessage && <p className="form-message" role="status">{accountControlMessage}</p>}
      </section>}
      <section id="owner-users" className="admin-section">
        <div className="section-heading"><div><p className="eyebrow">إدارة المستخدمين</p><h2>أصحاب البضائع والسائقون</h2></div><span className="muted">{adminProfiles.length} حساب</span></div>
        {adminProfiles.length===0?<p className="empty">لا توجد حسابات متاحة للعرض.</p>:<div className="admin-grid">{adminProfiles.map(profile=><article className="admin-card" key={profile.id}>
          <h2>{profile.full_name || (profile.role==="driver"?"سائق":"مستخدم بدون اسم")}</h2><p>{profile.role==="driver"?"سائق":profile.role==="owner"?"صاحب بضائع":profile.role==="admin"?"مدير":"مستخدم"}</p>
          <p><bdi>{profile.phone || "رقم الهاتف غير متوفر"}</bdi></p><p className="muted">انضم: {new Date(profile.created_at).toLocaleDateString("ar-MA")}</p>
        </article>)}</div>}
      </section>
      <section id="owner-requests" className="admin-section">
        <div className="section-heading"><div><p className="eyebrow">طلبات الحسابات</p><h2>طلبات تفعيل الأدوار</h2></div>
          <button className="button button-outline" onClick={()=>void loadRequests()} disabled={loadingRequests}>تحديث القائمة</button></div>
        {loadingRequests ? <p className="muted">جارٍ تحميل الطلبات…</p> :
          requestError ? <p className="notice notice-warn" role="alert">{requestError}</p> :
          requests.length === 0 ? <p className="empty">لا توجد طلبات معلقة حالياً.</p> :
          <div className="admin-grid">{requests.map((request)=><article className="admin-card" key={request.id}>
            <span className="admin-card-icon" aria-hidden="true">{request.requested_role==="driver"?"🚚":"📦"}</span>
            <h2>{request.requested_role==="driver"?"طلب تفعيل سائق":"طلب تفعيل صاحب بضائع"}</h2>
            <p>معرّف الحساب: <bdi>{request.user_id}</bdi></p>
            <p className="muted">{new Date(request.created_at).toLocaleString("ar-MA")}</p>
            <div className="hero-actions">
              <button className="button button-primary" disabled={busyId!==null} onClick={()=>void reviewRequest(request.id,true)}>{busyId===request.id?"جارٍ التنفيذ…":"اعتماد"}</button>
              <button className="button button-outline" disabled={busyId!==null} onClick={()=>void reviewRequest(request.id,false)}>رفض</button>
            </div>
          </article>)}</div>}
        {actionMessage && <p className="form-message" role="status">{actionMessage}</p>}
      </section>
      <section id="owner-documents" className="admin-section">
        <div className="section-heading"><div><p className="eyebrow">التحقق من السائقين</p><h2>الوثائق المرفوعة</h2></div>
          <button className="button button-outline" onClick={()=>void loadAdminData()}>تحديث</button></div>
        {adminDataError&&<p className="notice notice-warn" role="alert">{adminDataError}</p>}
        {documents.length===0?<p className="empty">لا توجد وثائق مرفوعة للمراجعة.</p>:
          <div className="admin-grid">{documents.map(d=><article className="admin-card" key={d.id}>
            <h2>{d.document_type}</h2><p>معرّف السائق: <bdi>{d.driver_id}</bdi></p>
            <p>الحالة: {d.review_status==="pending"?"قيد المراجعة":d.review_status==="verified"?"معتمدة":"مرفوضة"}</p>
            <p className="muted">{new Date(d.uploaded_at).toLocaleString("ar-MA")}</p>
            {d.signed_url&&<a className="button button-light" href={d.signed_url} target="_blank" rel="noopener noreferrer">فتح الوثيقة (رابط مؤقت)</a>}
            {d.review_status==="pending"&&<div className="hero-actions">
              <button className="button button-primary" disabled={busyId!==null} onClick={()=>void reviewDocument(d.id,"verified")}>اعتماد</button>
              <button className="button button-outline" disabled={busyId!==null} onClick={()=>void reviewDocument(d.id,"rejected")}>رفض</button>
            </div>}
          </article>)}</div>}
      </section>
      <section id="owner-cargos" className="admin-section">
        <div className="section-heading"><div><p className="eyebrow">مراقبة المنصة</p><h2>الشحنات المنشورة</h2></div></div>
        {adminCargos.length===0?<p className="empty">لا توجد شحنات.</p>:<div className="admin-grid">{adminCargos.map(c=><article className="admin-card admin-visual-card" key={c.id}>
          <img className="admin-vehicle-photo" src={vehiclePhotoFor(c.truck_type)} alt={c.truck_type || "مركبة الشحن"} loading="lazy"/>
          <div className="admin-visual-card-body"><h2>{c.title}</h2><p>{c.origin_city} ← {c.destination_city}</p><p>السلعة: {c.goods_type || "غير محدد"} · الوزن: {c.weight_text || "غير محدد"}</p>
          <p>المركبة: {c.truck_type || "غير محددة"} · السعر المقترح: {c.offered_price_mad == null ? "غير محدد" : Number(c.offered_price_mad).toLocaleString("ar-MA")+" د.م"}</p>
          <p>صاحب البضاعة: {c.owner?.full_name || "غير متوفر"} · <bdi>{c.owner?.phone || "—"}</bdi></p><p>الحالة: {c.status} · #{c.id}</p>{whatsappContactUrl(c.owner?.phone, `مرحباً ${c.owner?.full_name || ""}، نتواصل معك بخصوص الشحنة #${c.id} على Barkoul.ma لتقييم الخدمة. ما رأيك في تجربتك؟`) && <a className="admin-whatsapp-link" href={whatsappContactUrl(c.owner?.phone, `مرحباً ${c.owner?.full_name || ""}، نتواصل معك بخصوص الشحنة #${c.id} على Barkoul.ma لتقييم الخدمة. ما رأيك في تجربتك؟`)!} target="_blank" rel="noopener noreferrer" aria-label="التواصل مع صاحب الشحنة عبر واتساب لتقييم الخدمة">🟢 واتساب: تقييم خدمة الزبون</a>}{phoneCallUrl(c.owner?.phone) && <a className="admin-call-link" href={phoneCallUrl(c.owner?.phone)!} aria-label="الاتصال بصاحب الشحنة">📞 اتصال بصاحب الشحنة</a>}</div>
        </article>)}</div>}
      </section>
      <section id="owner-trips" className="admin-section">
        <div className="section-heading"><div><p className="eyebrow">متابعة النقل</p><h2>الرحلات والسائقون ومسار الشحنة</h2></div></div>
        {adminTrips.length===0?<p className="empty">لا توجد رحلات مسجلة.</p>:<div className="admin-grid">{adminTrips.map(trip=><article className="admin-card admin-visual-card" key={trip.id}>
          <img className="admin-vehicle-photo" src={vehiclePhotoFor(trip.cargo?.truck_type)} alt={trip.cargo?.truck_type || "مركبة الرحلة"} loading="lazy"/>
          <div className="admin-visual-card-body"><h2>رحلة #{trip.id} · {trip.status}</h2><p>{trip.cargo?.origin_city || "—"} ← {trip.cargo?.destination_city || "—"}</p>
          <p>الزبون: {trip.owner?.full_name || "غير متوفر"} · <bdi>{trip.owner?.phone || "—"}</bdi></p>
          <p>السائق: {trip.driver?.full_name || "غير متوفر"} · <bdi>{trip.driver?.phone || "—"}</bdi></p><div className="admin-whatsapp-actions">{whatsappContactUrl(trip.driver?.phone, `مرحباً ${trip.driver?.full_name || ""}، نتواصل معك بخصوص الرحلة #${trip.id} على Barkoul.ma لتقييم الخدمة. كيف كانت تجربتك؟`) && <a className="admin-whatsapp-link" href={whatsappContactUrl(trip.driver?.phone, `مرحباً ${trip.driver?.full_name || ""}، نتواصل معك بخصوص الرحلة #${trip.id} على Barkoul.ma لتقييم الخدمة. كيف كانت تجربتك؟`)!} target="_blank" rel="noopener noreferrer">🟢 واتساب السائق · تقييم الخدمة</a>}{phoneCallUrl(trip.driver?.phone) && <a className="admin-call-link" href={phoneCallUrl(trip.driver?.phone)!}>📞 اتصال بالسائق</a>}{whatsappContactUrl(trip.owner?.phone, `مرحباً ${trip.owner?.full_name || ""}، نتواصل معك بخصوص الرحلة #${trip.id} على Barkoul.ma لتقييم الخدمة. كيف كانت تجربتك؟`) && <a className="admin-whatsapp-link" href={whatsappContactUrl(trip.owner?.phone, `مرحباً ${trip.owner?.full_name || ""}، نتواصل معك بخصوص الرحلة #${trip.id} على Barkoul.ma لتقييم الخدمة. كيف كانت تجربتك؟`)!} target="_blank" rel="noopener noreferrer">🟢 واتساب الزبون · تقييم الخدمة</a>}{phoneCallUrl(trip.owner?.phone) && <a className="admin-call-link" href={phoneCallUrl(trip.owner?.phone)!}>📞 اتصال بالزبون</a>}</div>
          <p>المركبة: {trip.cargo?.truck_type || "غير محددة"} · السعر المتفق عليه: {trip.agreed_price_mad == null ? "—" : Number(trip.agreed_price_mad).toLocaleString("ar-MA")+" د.م"}</p>
          <p>آخر إحداثيات مسجلة: {trip.last_latitude == null || trip.last_longitude == null ? "لا يوجد تتبع GPS" : trip.last_latitude.toFixed(4)+", "+trip.last_longitude.toFixed(4)}</p>
          {trip.location_updated_at&&<p className="muted">آخر تحديث للموقع: {new Date(trip.location_updated_at).toLocaleString("ar-MA")}</p>}
          {trip.last_latitude != null && trip.last_longitude != null && <a className="admin-map-link" href={`https://www.openstreetmap.org/?mlat=${trip.last_latitude}&mlon=${trip.last_longitude}#map=13/${trip.last_latitude}/${trip.last_longitude}`} target="_blank" rel="noopener noreferrer">فتح آخر موقع مسجل على الخريطة ↗</a>}
          <div className="admin-route-strip"><span>{trip.cargo?.origin_city || "نقطة الانطلاق غير محددة"}</span><b aria-hidden="true">←</b><span>{trip.cargo?.destination_city || "الوجهة غير محددة"}</span></div></div>
        </article>)}</div>}
      </section>
      <section id="owner-negotiations" className="admin-section">
        <div className="section-heading"><div><p className="eyebrow">التفاوض بين الأطراف</p><h2>المفاوضات والعروض</h2></div></div>
        {adminNegotiations.length===0?<p className="empty">لا توجد مفاوضات مسجلة.</p>:<div className="admin-grid">{adminNegotiations.map(item=><article className="admin-card" key={item.id}>
          <h2>عرض #{item.id} · {item.status}</h2><p>الشحنة: {item.cargo?.title || "#"+item.cargo_id}</p><p>صاحب العرض: {item.proposer?.full_name || "غير متوفر"} · <bdi>{item.proposer?.phone || "—"}</bdi></p>
          <p>السعر المقترح: {Number(item.proposed_price_mad).toLocaleString("ar-MA")} د.م</p><p>{item.message || "بدون رسالة"}</p>
        </article>)}</div>}
      </section>
      <section id="owner-commissions" className="admin-section">
        <div className="section-heading"><div><p className="eyebrow">العمولات والتحصيل</p><h2>مستحقات النقل</h2></div></div>
        <p className="muted">تُنشأ عمولة 10 دراهم على صاحب البضاعة و20 درهماً على السائق بعد تأكيد التسليم. سجّل التحصيل فقط بعد استلام النقد أو التحقق من الدفع الإلكتروني خارج المنصة.</p>
        {charges.length===0?<p className="empty">لا توجد عمولات مسجلة حالياً.</p>:<div className="admin-grid">{charges.map(ch=><article className="admin-card" key={ch.id}>
          <h2>{Number(ch.amount_mad).toLocaleString("ar-MA")} درهم</h2><p>الرحلة #{ch.trip_id} · {ch.payer_role==="owner"?"صاحب البضاعة":"السائق"}</p>
          <p>الحالة: {ch.status==="due"?"مستحقة":ch.status==="paid"?"تم التحصيل":"معفاة"}</p><p className="muted">الحساب: <bdi>{ch.payer_id}</bdi></p>
          {ch.status==="due"&&<div className="hero-actions"><button className="button button-primary" disabled={busyId!==null} onClick={()=>void recordCommission(ch.id,"cash")}>تسجيل نقدي</button>
            <button className="button button-outline" disabled={busyId!==null} onClick={()=>void recordCommission(ch.id,"electronic")}>تسجيل إلكتروني</button></div>}
        </article>)}</div>}
        <label>مرجع الدفع الإلكتروني<input value={paymentReference} onChange={e=>setPaymentReference(e.target.value)} maxLength={120} placeholder="أدخل المرجع بعد التحقق من التحويل"/></label>
      </section>
      <section id="owner-audit" className="admin-section">
        <div className="section-heading"><div><p className="eyebrow">الأمان والمساءلة</p><h2>سجل التدقيق</h2></div></div>
        {audit.length===0?<p className="empty">لا توجد أحداث إدارية مسجلة بعد.</p>:<div className="admin-grid">{audit.map(a=><article className="admin-card" key={a.id}>
          <h2>{a.action}</h2><p>{a.target_table??"—"} · {a.target_id??"—"}</p><p className="muted">{new Date(a.created_at).toLocaleString("ar-MA")}</p>
        </article>)}</div>}
      </section>

      <p className="admin-footnote">كل قرارات اعتماد الأدوار تمر عبر قاعدة البيانات وتُسجّل في سجل التدقيق.</p>
    </main>
  </div>;
}
