import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "@barkoul/data";

type Driver = { id:string; full_name:string|null; phone:string|null; role:string; created_at:string };
export default function DriverManagement() {
  const [drivers,setDrivers]=useState<Driver[]>([]);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [selected,setSelected]=useState("");
  const [confirmation,setConfirmation]=useState("");
  const call = async (body:Record<string,unknown>) => {
    const db=getSupabase(); if(!db) throw new Error("خدمة الحسابات غير متاحة.");
    const {data,error}=await db.functions.invoke("owner-account-control",{body});
    if(error) throw new Error("تعذر الاتصال بخدمة إدارة الحسابات. تحقق من تسجيل دخول المالك ثم أعد المحاولة.");
    if(data?.error) throw new Error(String(data.error));
    return data;
  };
  const load=useCallback(async()=>{
    setBusy(true);setMessage("");
    try {
      const data=await call({action:"list"});
      setDrivers(((data?.accounts??[]) as Driver[]).filter(d=>d.role==="driver"));
    } catch(e) {
      setMessage(e instanceof Error?e.message:"تعذر تحميل السائقين.");
    } finally { setBusy(false); }
  },[]);
  useEffect(()=>{void load();},[load]);
  async function removeSelected() {
    if(!selected || confirmation!=="حذف نهائياً") return;
    setBusy(true);setMessage("");
    try {
      const data=await call({action:"delete",userId:selected,confirmation});
      if(data?.success!==true) throw new Error("لم تؤكد الخدمة حذف الحساب.");
      setMessage(data?.cleanupWarning || data?.auditWarning || "تم حذف حساب السائق.");
      setSelected("");setConfirmation("");
      await load();
    } catch(e) {
      setMessage(e instanceof Error?e.message:"تعذر حذف السائق.");
    } finally { setBusy(false); }
  }
  return <section id="owner-driver-management" className="admin-section" aria-labelledby="driver-management-title">
    <div className="section-heading">
      <div><p className="eyebrow">تحكم المالك فقط</p><h2 id="driver-management-title">إدارة السائقين</h2>
        <p className="muted">الحذف يدوي وفردي فقط. الحسابات المرتبطة بشحنات أو رحلات أو طلبات أو عمولات تبقى محفوظة.</p>
      </div>
      <button className="button button-outline" onClick={()=>void load()} disabled={busy}>تحديث القائمة</button>
    </div>
    <div className="section-heading"><h3>السائقون المسجلون ({drivers.length})</h3></div>
    {drivers.length===0?<p className="empty">{busy?"جارٍ تحميل القائمة…":"لا توجد حسابات سائقين ظاهرة."}</p>:
      <div className="admin-grid">{drivers.map(d=><article className="admin-card" key={d.id}>
        <h3>{d.full_name||"سائق بدون اسم"}</h3>
        <p><bdi>{d.phone||"لا يوجد هاتف"}</bdi></p>
        <p className="muted">انضم: {new Date(d.created_at).toLocaleDateString("ar-MA")}</p>
        <p className="muted"><bdi>{d.id}</bdi></p>
      </article>)}</div>}
    <div className="admin-card">
      <h3>حذف حساب سائق واحد</h3>
      <label>اختر السائق
        <select value={selected} onChange={e=>setSelected(e.target.value)} disabled={busy}>
          <option value="">— اختر سائقاً —</option>
          {drivers.map(d=><option key={d.id} value={d.id}>{d.full_name||d.phone||d.id.slice(0,8)} · {d.id.slice(0,8)}</option>)}
        </select>
      </label>
      <label>اكتب حرفياً: حذف نهائياً
        <input value={confirmation} onChange={e=>setConfirmation(e.target.value)} placeholder="حذف نهائياً"/>
      </label>
      <button className="button button-outline" disabled={busy||!selected||confirmation!=="حذف نهائياً"} onClick={()=>void removeSelected()}>
        حذف السائق المحدد
      </button>
      <p className="notice notice-warn">لن يُحذف أي حساب مرتبط بسجلات تشغيلية، ولن تتوفر هنا خاصية الحذف الجماعي.</p>
    </div>
    {message&&<p className="form-message" role="status">{message}</p>}
  </section>;
}
