import { useState } from "react";
import { getSupabase } from "@barkoul/data";
import { vehiclePhotoFor } from "../vehiclePhotos";
import { useOwnerConsole } from "./useOwnerConsole";
import type { OwnerConsoleProps } from "./types";
import "./owner-console.css";

const money = (value: number | null | undefined) => value == null ? "—" : `${Number(value).toLocaleString("ar-MA")} د.م`;
const date = (value: string) => new Date(value).toLocaleString("ar-MA");
const OWNER_ID = "a3b23013-76e3-4132-9983-c30230b859b0";

function Gate({ title, detail, children }: { title: string; detail: string; children?: React.ReactNode }) {
  return <main className="oc-gate" dir="rtl"><section><span aria-hidden="true">🔐</span><h1>{title}</h1><p>{detail}</p>{children}</section></main>;
}

export default function OwnerConsole(props: OwnerConsoleProps) {
  const { user, profileRole, profileLoading, profileError, onRefreshRole, onSignOut, onSignInWithPasskey, passkeyBusy, passkeyMessage } = props;
  const enabled = Boolean(user?.id === OWNER_ID && profileRole === "admin" && !profileLoading && !profileError);
  const state = useOwnerConsole(enabled);
  const [paymentRef, setPaymentRef] = useState("");
  const [selectedAccount, setSelectedAccount] = useState("");
  const [deletePhrase, setDeletePhrase] = useState("");
  const [newLoginEmail, setNewLoginEmail] = useState("contact.barkoul@gmail.com");
  const [emailChangeMessage, setEmailChangeMessage] = useState("");
  const [emailChangeBusy, setEmailChangeBusy] = useState(false);
  const requestOwnerEmailChange = async () => {
    const nextEmail = newLoginEmail.trim().toLowerCase();
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(nextEmail)) { setEmailChangeMessage("أدخل بريداً إلكترونياً صحيحاً."); return; }
    const db = getSupabase();
    if (!db) { setEmailChangeMessage("تعذر الاتصال بخدمة الحسابات."); return; }
    setEmailChangeBusy(true); setEmailChangeMessage("");
    try {
      const { error } = await db.auth.updateUser({ email: nextEmail });
      if (error) throw error;
      setEmailChangeMessage("أُرسل طلب تغيير البريد. افتح رسالة التأكيد واتبع التعليمات؛ سيبقى البريد الحالي فعالاً حتى اكتمال التحقق.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "تعذر إرسال طلب تغيير البريد.";
      setEmailChangeMessage(message);
    } finally { setEmailChangeBusy(false); }
  };

  if (!user) return <Gate title="غرفة المدير" detail="سجّل الدخول أولاً. هذه المنطقة محمية. استخدم مفتاح المرور أو سجّل الدخول بحساب المالك.">
    <div className="oc-gate-links">
      <button className="oc-button primary" type="button" onClick={onSignInWithPasskey} disabled={passkeyBusy}>{passkeyBusy ? "جارٍ التحقق بالبصمة…" : "الدخول بالبصمة أو مفتاح المرور"}</button>
      {passkeyMessage && <p role="status">{passkeyMessage}</p>}
      <a className="oc-button" href="./#entry-account">تسجيل الدخول بكلمة المرور</a>
      <a className="oc-button" href="./">العودة إلى المنصة</a>
    </div>
  </Gate>;
  if (profileLoading) return <Gate title="جارٍ التحقق من الصلاحية" detail="لن تظهر البيانات الإدارية قبل اكتمال التحقق." />;
  if (profileError) return <Gate title="تعذر التحقق من الصلاحية" detail="تم إيقاف الوصول احتياطياً.">
    <button className="oc-button primary" onClick={onRefreshRole}>إعادة التحقق</button>
  </Gate>;
  if (user.id !== OWNER_ID) return <Gate title="وصول مرفوض" detail="هذه الغرفة مخصصة لحساب مالك المنصة وحده.">
    <button className="oc-button" onClick={onSignOut}>تسجيل الخروج</button>
  </Gate>;
  if (profileRole !== "admin") return <Gate title="صلاحية المدير غير مثبتة" detail="تم التحقق من الحساب، لكن لم تثبت صلاحية المدير بعد. أعد التحقق قبل عرض لوحة الإدارة.">
    <button className="oc-button primary" onClick={onRefreshRole}>إعادة التحقق من الصلاحية</button>
    <button className="oc-button" onClick={onSignOut}>تسجيل الخروج</button>
  </Gate>;

  const { snapshot, accounts } = state;
  const totalPaid = snapshot.commission_charges.filter(x => x.status === "paid").reduce((sum, x) => sum + Number(x.amount_mad || 0), 0);
  const pendingDocs = snapshot.driver_documents.filter(x => x.review_status === "pending").length;
  const pendingRequests = snapshot.role_requests.filter(x => x.status === "pending");
  const selected = accounts.find(x => x.id === selectedAccount);

  return <div className="oc-shell" dir="rtl">
    <header className="oc-header">
      <a className="oc-brand" href="./">Barkoul<span>.ma</span></a>
      <div><span className="oc-session">جلسة موثقة · إدارة المالك</span><button className="oc-button" onClick={onSignOut}>تسجيل الخروج</button></div>
    </header>
    <div className="oc-layout">
      <aside className="oc-sidebar">
        <strong>مركز التحكم</strong>
        {["overview","accounts","users","requests","documents","cargos","trips","negotiations","commissions","audit"].map((id,i) =>
          <a key={id} href={`#oc-${id}`}>{["الرئيسية","الحسابات","المستخدمون","طلبات التفعيل","وثائق السائقين","الشحنات","الرحلات","المفاوضات","العمولات","سجل التدقيق"][i]}</a>)}
      </aside>
      <main className="oc-main">
        <section className="oc-hero">
          <div><p>لوحة المالك المركزية</p><h1>غرفة المدير</h1><span>إدارة عمليات النقل والحسابات والوثائق في منصة Barkoul.ma</span></div>
          <div className="oc-vehicles">
            <img src={vehiclePhotoFor("شاحنة كبيرة")} alt="شاحنة كبيرة"/>
            <img src={vehiclePhotoFor("شاحنة صغيرة")} alt="شاحنة صغيرة"/>
            <img src={vehiclePhotoFor("حافلة سياحية")} alt="حافلة"/>
          </div>
        </section>
        <div className="oc-toolbar">
          <span>{state.loading ? "جارٍ تحديث البيانات…" : "آخر البيانات المتاحة"}</span>
          <button className="oc-button primary" onClick={() => void state.refresh()} disabled={state.loading}>تحديث شامل</button>
        </div>
        <section className="oc-section" aria-labelledby="oc-email-heading">
          <header><div><small>هوية الحساب الإداري</small><h2 id="oc-email-heading">تغيير بريد دخول المدير</h2></div></header>
          <p>يُرسل النظام طلب تأكيد إلى البريد الجديد. لا يتغير بريد الدخول إلا بعد إكمال التحقق المطلوب من Supabase.</p>
          <div className="oc-inline">
            <input type="email" value={newLoginEmail} onChange={event => setNewLoginEmail(event.target.value)} autoComplete="email" aria-label="البريد الإلكتروني الجديد" />
            <button className="oc-button primary" type="button" disabled={emailChangeBusy} onClick={() => void requestOwnerEmailChange()}>{emailChangeBusy ? "جارٍ الإرسال…" : "إرسال طلب التغيير"}</button>
          </div>
          {emailChangeMessage && <p className="oc-message" role="status">{emailChangeMessage}</p>}
        </section>
        {state.error && <p className="oc-alert" role="alert">{state.error}</p>}
        {state.message && <p className="oc-message" role="status">{state.message}</p>}
        <section id="oc-overview" className="oc-metrics">
          <article><small>الحسابات</small><strong>{snapshot.profiles.length}</strong></article>
          <article><small>الشحنات</small><strong>{snapshot.cargos.length}</strong></article>
          <article><small>الرحلات</small><strong>{snapshot.trips.length}</strong></article>
          <article><small>وثائق تنتظر المراجعة</small><strong>{pendingDocs}</strong></article>
          <article><small>عمولات تم تحصيلها</small><strong>{money(totalPaid)}</strong></article>
          <article><small>طلبات تفعيل معلقة</small><strong>{pendingRequests.length}</strong></article>
        </section>
        <section id="oc-accounts" className="oc-section">
          <header><div><small>التحكم الآمن</small><h2>إدارة الحسابات</h2></div></header>
          <p>الحذف النهائي لا يظهر إلا بعد اختيار حساب وكتابة عبارة التأكيد. الخادم يمنع حذف حساب المالك أو الحسابات المرتبطة بسجلات تشغيلية.</p>
          <div className="oc-inline">
            <select value={selectedAccount} onChange={e=>setSelectedAccount(e.target.value)}>
              <option value="">اختر حساباً</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.full_name || a.phone || a.id} · {a.role}</option>)}
            </select>
            <input value={deletePhrase} onChange={e=>setDeletePhrase(e.target.value)} placeholder="اكتب: حذف نهائياً"/>
            <button className="oc-button danger" disabled={!selected || deletePhrase !== "حذف نهائياً" || state.busy}
              onClick={() => { if (selected && window.confirm("هل راجعت ارتباطات الحساب وتريد طلب حذفه نهائياً؟")) { void state.deleteAccount(selected.id); setSelectedAccount(""); setDeletePhrase(""); } }}>حذف الحساب المحدد</button>
          </div>
        </section>
        <section id="oc-users" className="oc-section">
          <header><div><small>قاعدة المستخدمين</small><h2>المستخدمون</h2></div><b>{snapshot.profiles.length}</b></header>
          <div className="oc-grid">{snapshot.profiles.map(p=><article key={p.id}><h3>{p.full_name || "مستخدم بدون اسم"}</h3><p>{p.role} · <bdi>{p.phone || "—"}</bdi></p><small>{date(p.created_at)}</small></article>)}</div>
        </section>
        <section id="oc-requests" className="oc-section">
          <header><div><small>طلبات الأدوار</small><h2>طلبات التفعيل</h2></div><b>{pendingRequests.length}</b></header>
          <div className="oc-grid">{pendingRequests.map(r=><article key={r.id}><h3>{r.requested_role === "driver" ? "طلب تفعيل سائق" : "طلب تفعيل صاحب بضائع"}</h3><p>الحساب: <bdi>{r.user_id}</bdi></p><small>{date(r.created_at)}</small>
            <div className="oc-actions"><button className="oc-button primary" disabled={state.busy} onClick={()=>void state.approveRole(r.id,true)}>اعتماد</button><button className="oc-button" disabled={state.busy} onClick={()=>void state.approveRole(r.id,false)}>رفض</button></div></article>)}</div>
          {!pendingRequests.length && <p className="oc-empty">لا توجد طلبات معلقة.</p>}
        </section>
        <section id="oc-documents" className="oc-section">
          <header><div><small>التحقق من الهوية المهنية</small><h2>وثائق السائقين</h2></div><b>{snapshot.driver_documents.length}</b></header>
          <div className="oc-grid">{snapshot.driver_documents.map(d=><article key={d.id}><h3>{d.document_type}</h3><p>السائق: <bdi>{d.driver_id}</bdi></p><p>الحالة: {d.review_status}</p><small>{date(d.uploaded_at)}</small>
            {d.signed_url && <a className="oc-link" href={d.signed_url} target="_blank" rel="noopener noreferrer">فتح الوثيقة برابط مؤقت</a>}
            {d.review_status === "pending" && <div className="oc-actions"><button className="oc-button primary" disabled={state.busy} onClick={()=>void state.reviewDocument(d.id,"verified")}>اعتماد</button><button className="oc-button" disabled={state.busy} onClick={()=>void state.reviewDocument(d.id,"rejected")}>رفض</button></div>}</article>)}</div>
          {!snapshot.driver_documents.length && <p className="oc-empty">لا توجد وثائق.</p>}
        </section>
        <section id="oc-cargos" className="oc-section">
          <header><div><small>سوق النقل</small><h2>الشحنات المنشورة</h2></div><b>{snapshot.cargos.length}</b></header>
          <div className="oc-grid">{snapshot.cargos.map(c=><article className="oc-media-card" key={c.id}><img src={vehiclePhotoFor(c.truck_type)} alt={c.truck_type || "مركبة"}/><div><h3>{c.title}</h3><p>{c.origin_city} ← {c.destination_city}</p><p>{c.goods_type || "نوع البضاعة غير محدد"} · {c.weight_text || "الوزن غير محدد"}</p><p>صاحب البضاعة: {c.owner?.full_name || "—"} · <bdi>{c.owner?.phone || "—"}</bdi></p><strong>{money(c.offered_price_mad)}</strong><small>الحالة: {c.status} · #{c.id}</small></div></article>)}</div>
        </section>
        <section id="oc-trips" className="oc-section">
          <header><div><small>التشغيل الميداني</small><h2>الرحلات والسائقون والمسارات</h2></div><b>{snapshot.trips.length}</b></header>
          <div className="oc-grid">{snapshot.trips.map(t=><article className="oc-media-card" key={t.id}><img src={vehiclePhotoFor(t.cargo?.truck_type)} alt={t.cargo?.truck_type || "مركبة الرحلة"}/><div><h3>رحلة #{t.id} · {t.status}</h3><p>{t.cargo?.origin_city || "—"} ← {t.cargo?.destination_city || "—"}</p><p>صاحب الطلب: {t.owner?.full_name || "—"} · <bdi>{t.owner?.phone || "—"}</bdi></p><p>السائق: {t.driver?.full_name || "—"} · <bdi>{t.driver?.phone || "—"}</bdi></p><strong>{money(t.agreed_price_mad)}</strong>
            {t.last_latitude != null && t.last_longitude != null ? <a className="oc-link" href={`https://www.openstreetmap.org/?mlat=${t.last_latitude}&mlon=${t.last_longitude}#map=13/${t.last_latitude}/${t.last_longitude}`} target="_blank" rel="noopener noreferrer">عرض آخر موقع GPS</a> : <small>لا يوجد موقع GPS مسجل</small>}</div></article>)}</div>
        </section>
        <section id="oc-negotiations" className="oc-section">
          <header><div><small>التفاوض</small><h2>العروض والمفاوضات</h2></div><b>{snapshot.negotiations.length}</b></header>
          <div className="oc-grid">{snapshot.negotiations.map(n=><article key={n.id}><h3>{n.cargo?.title || `الشحنة #${n.cargo_id}`}</h3><p>صاحب العرض: {n.proposer?.full_name || "—"}</p><strong>{money(n.proposed_price_mad)}</strong><p>{n.message || "بدون رسالة"}</p><small>{n.status} · {date(n.created_at)}</small></article>)}</div>
        </section>
        <section id="oc-commissions" className="oc-section">
          <header><div><small>التحصيل المالي</small><h2>العمولات</h2></div><b>{snapshot.commission_charges.length}</b></header>
          <label className="oc-reference">مرجع الدفع الإلكتروني<input value={paymentRef} onChange={e=>setPaymentRef(e.target.value)} maxLength={120} placeholder="أدخل المرجع بعد التحقق"/></label>
          <div className="oc-grid">{snapshot.commission_charges.map(c=><article key={c.id}><h3>{money(c.amount_mad)}</h3><p>رحلة #{c.trip_id} · {c.payer_role === "owner" ? "صاحب البضاعة" : "السائق"}</p><p>الحالة: {c.status}</p><small>الحساب: <bdi>{c.payer_id}</bdi></small>
            {c.status === "due" && <div className="oc-actions"><button className="oc-button primary" disabled={state.busy} onClick={()=>void state.recordPayment(c.id,"cash")}>تحصيل نقدي</button><button className="oc-button" disabled={state.busy || !paymentRef.trim()} onClick={()=>void state.recordPayment(c.id,"electronic",paymentRef)}>تحصيل إلكتروني</button></div>}</article>)}</div>
        </section>
        <section id="oc-audit" className="oc-section">
          <header><div><small>الأمان والمساءلة</small><h2>سجل التدقيق</h2></div><b>{snapshot.audit_log.length}</b></header>
          <div className="oc-grid">{snapshot.audit_log.map(a=><article key={a.id}><h3>{a.action}</h3><p>{a.target_table || "—"} · {a.target_id || "—"}</p><small>{date(a.created_at)}</small></article>)}</div>
        </section>
        <footer className="oc-footer">جميع القرارات الحساسة يعيد الخادم التحقق من صلاحياتها قبل التنفيذ. لا تُعرض بيانات الإدارة من التخزين المحلي.</footer>
      </main>
    </div>
  </div>;
}
