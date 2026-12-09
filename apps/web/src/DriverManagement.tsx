import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "@barkoul/data";

type Driver = { id:string; full_name:string|null; phone:string|null; role:string; created_at:string };
export default function DriverManagement() {
  const [drivers,setDrivers]=useState<Driver[]>([]);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [selected,setSelected]=useState("");
  const [singleConfirm,setSingleConfirm]=useState("");
  const [bulkConfirm,setBulkConfirm]=useState("");
  const [email,setEmail]=useState("");
  const [fullName,setFullName]=useState("");
  const call = async (body:Record<string,unknown>) => {
    const db=getSupabase(); if(!db) throw new Error("خدمة الحسابات غير متاحة.");
    const {data,error}=await db.functions.invoke("owner-driver-control",{body});
    if(error) throw error; if(data?.error) throw new Error(data.error); return data;
  };
  const load=useCallback(async()=>{setBusy(true);setMessage("");try{const data=await call({action:"list"});setDrivers((data?.drivers??[]) as Driver[]);}catch(e){setMessage(e instanceof Error?e.message:"تعذر تحميل السائقين.");}finally{setBusy(false);}},[]);
  useEffect(()=>{void load();},[load]);
  async function run(action:string, extra:Record<string,unknown>={}) {
    setBusy(true);setMessage("");
    try { const data=await call({action,...extra}); setMessage(data?.message || "اكتملت العملية.");setSingleConfirm("");setBulkConfirm("");setSelected("");if(action==="invite"){setEmail("");setFullName("");}await load(); }
    catch(e){setMessage(e instanceof Error?e.message:"تعذر تنفيذ العملية.");}
    finally{setBusy(false);}
  }
  return <section id="owner-driver-management" className="admin-section" aria-labelledby="driver-management-title">
    <div className="section-heading"><div><p className="eyebrow">تحكم المالك فقط</p><h2 id="driver-management-title">إدارة السائقين</h2><p className="muted">الإضافة التلقائية عبر اعتماد طلب السائق في قسم الطلبات، والإضافة اليدوية عبر دعوة بالبريد. جميع عمليات الحذف يدوية وتحتاج تأكيداً.</p></div>
      <button className="button button-outline" onClick={()=>void load()} disabled={busy}>تحديث القائمة</button></div>
    <div className="admin-card">
      <h3>إضافة سائق يدوياً</h3>
      <label>الاسم الكامل<input value={fullName} onChange={e=>setFullName(e.target.value)} maxLength={100} placeholder="اسم السائق"/></label>
      <label>البريد الإلكتروني<input type="email" value={email} onChange={e=>setEmail(e.target.value)} maxLength={254} placeholder="driver@example.com"/></label>
      <button className="button button-primary" disabled={busy||!fullName.trim()||!/^\S+@\S+\.\S+$/.test(email)} onClick={()=>void run("invite",{email:email.trim(),fullName:fullName.trim()})}>إرسال دعوة وإضافة سائق</button>
      <p className="muted">الإضافة التلقائية: راجع طلبات تفعيل السائقين واعتمد الطلب؛ لن يُمنح الدور تلقائياً دون مراجعة المدير.</p>
      <a href="#owner-requests">الانتقال إلى طلبات تفعيل السائقين</a>
    </div>
    <div className="section-heading"><h3>السائقون المسجلون ({drivers.length})</h3></div>
    {drivers.length===0?<p className="empty">لا توجد حسابات سائقين ظاهرة.</p>:<div className="admin-grid">{drivers.map(d=><article className="admin-card" key={d.id}>
      <h3>{d.full_name||"سائق بدون اسم"}</h3><p><bdi>{d.phone||"لا يوجد هاتف"}</bdi></p><p className="muted">انضم: {new Date(d.created_at).toLocaleDateString("ar-MA")}</p><p className="muted"><bdi>{d.id}</bdi></p>
    </article>)}</div>}
    <div className="admin-card">
      <h3>حذف يدوي</h3>
      <label>اختر سائقاً للحذف<select value={selected} onChange={e=>setSelected(e.target.value)} disabled={busy}><option value="">— اختر سائقاً —</option>{drivers.map(d=><option key={d.id} value={d.id}>{d.full_name||d.phone||d.id.slice(0,8)} · {d.id.slice(0,8)}</option>)}</select></label>
      <label>اكتب: حذف السائق<input value={singleConfirm} onChange={e=>setSingleConfirm(e.target.value)} placeholder="حذف السائق"/></label>
      <button className="button button-outline" disabled={busy||!selected||singleConfirm!=="حذف السائق"} onClick={()=>void run("delete",{userId:selected,confirmation:singleConfirm})}>حذف السائق المحدد يدوياً</button>
      <hr/>
      <p className="notice notice-warn">حذف جميع السائقين إجراء جماعي نهائي. ستبقى الحسابات المرتبطة برحلات أو شحنات أو عمولات محفوظة ولن تُحذف.</p>
      <label>للتأكيد اكتب: حذف جميع السائقين<input value={bulkConfirm} onChange={e=>setBulkConfirm(e.target.value)} placeholder="حذف جميع السائقين"/></label>
      <button className="button button-primary" disabled={busy||bulkConfirm!=="حذف جميع السائقين"||drivers.length===0} onClick={()=>void run("delete_all",{confirmation:bulkConfirm})}>حذف جميع السائقين المؤهلين يدوياً</button>
    </div>
    {message&&<p className="form-message" role="status">{message}</p>}
  </section>;
}
