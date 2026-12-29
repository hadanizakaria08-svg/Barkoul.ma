import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { getSupabase } from "@barkoul/data";
import { filterCargosWithoutPendingOffers, validateDriverDocumentFile, validateDriverDocumentFileContent, type Cargo, type ProfileRole } from "@barkoul/domain";
import { uploadDriverDocumentForSession } from "./driver-document-upload";
import { assertWorkspaceSession, isWorkspaceRequestCurrent, isWorkspaceSessionRequestCurrent } from "./workspace-session";
import { isMissingCommissionChargesTable } from "./optional-schema";

type Row = Record<string, any>;
type OfferRow = Row & { cargo_id: number; status: string };
type WorkspaceSupabase = NonNullable<ReturnType<typeof getSupabase>>;

async function assertCurrentWorkspaceSession(db: WorkspaceSupabase, expectedUserId: string) {
  await assertWorkspaceSession(expectedUserId, async () => {
    const { data, error } = await db.auth.getUser();
    if (error) throw error;
    return data.user?.id ?? null;
  });
}
interface WorkspaceProps { userId: string; role: ProfileRole; openCargos: Cargo[]; onRefreshCargos: () => Promise<void>; }
const tripLabels: Record<string,string> = { agreed:"تم الاتفاق", loading:"جاري التحميل", in_transit:"في الطريق", delivered:"تم التسليم", cancelled:"ملغاة" };

function OfferCard({cargo,userId,onSent}:{cargo:Cargo;userId:string;onSent:()=>void}) {
  const [price,setPrice]=useState(""); const [note,setNote]=useState("");
  const [busy,setBusy]=useState(false); const [message,setMessage]=useState("");
  async function submit(e:FormEvent){
    e.preventDefault(); const db=getSupabase(); const amount=Number(price);
    if(!db||!Number.isFinite(amount)||amount<=0){setMessage("أدخل عرضاً مالياً صحيحاً.");return;}
    setBusy(true);setMessage("");
    try { await assertCurrentWorkspaceSession(db,userId); const {error}=await db.rpc("create_negotiation",{p_cargo_id:cargo.id,p_proposed_price_mad:amount,p_message:note.trim()||null});
      if(error)throw error;
      // The RPC may finish after the user switches accounts; revalidate before
      // showing success or refreshing the newly active workspace.
      await assertCurrentWorkspaceSession(db,userId);
      setMessage("تم إرسال عرضك لصاحب الشحنة.");setPrice("");setNote("");onSent();
    } catch { setMessage("تعذر إرسال العرض. تحقق من حالة الشحنة أو وجود عرض سابق."); } finally { setBusy(false); }
  }
  return <form className="form-card" onSubmit={submit}><h3>{cargo.title}</h3><p>{cargo.origin_city} ← {cargo.destination_city}</p>
    <label>عرضك بالدرهم<input type="number" min="0.01" step="0.01" required value={price} onChange={e=>setPrice(e.target.value)}/></label>
    <label>رسالة لصاحب الشحنة<textarea maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label>
    <button className="button button-primary" disabled={busy}>{busy?"جارٍ الإرسال…":"إرسال عرض"}</button>
    {message&&<p className="form-message" role="status">{message}</p>}</form>;
}

export default function Workspace({userId,role,openCargos,onRefreshCargos}:WorkspaceProps) {
  const [cargos,setCargos]=useState<Row[]>([]); const [offers,setOffers]=useState<OfferRow[]>([]);
  const [incoming,setIncoming]=useState<Row[]>([]); const [trips,setTrips]=useState<Row[]>([]);
  const [documents,setDocuments]=useState<Row[]>([]); const [charges,setCharges]=useState<Row[]>([]); const [commissionUnavailable,setCommissionUnavailable]=useState(false);
  const [profile,setProfile]=useState({full_name:"",phone:""});
  const [contacts,setContacts]=useState<Record<number,{full_name:string|null;phone:string|null;role:string|null}>>({});
  const [busy,setBusy]=useState(false); const [message,setMessage]=useState("");
  const [docType,setDocType]=useState("رخصة السياقة"); const [file,setFile]=useState<File|null>(null);
  const db=getSupabase();
  const loadVersion = useRef(0);
  const availableCargos = filterCargosWithoutPendingOffers(openCargos, offers);

  const load=useCallback(async()=>{
    const requestVersion = ++loadVersion.current;
    if(!db)return;
    await assertCurrentWorkspaceSession(db,userId);
    // A newer load may have superseded this request while authentication was checked.
    // Stop here so stale requests do not issue redundant private-data queries.
    if (!isWorkspaceRequestCurrent(requestVersion, loadVersion.current)) return;
    const [cargoRes,offerRes,tripRes,docRes,profileRes,chargeRes]=await Promise.all([
      role==="owner" ? db.from("cargos").select("id,title,origin_city,destination_city,status,loading_date,offered_price_mad").eq("owner_id",userId).order("created_at",{ascending:false}) : Promise.resolve({data:[],error:null}),
      role==="driver" ? db.from("negotiations").select("id,cargo_id,proposed_price_mad,message,status,created_at").eq("proposer_id",userId).order("created_at",{ascending:false}) : Promise.resolve({data:[],error:null}),
      db.from("trips").select("id,cargo_id,owner_id,driver_id,agreed_price_mad,status,last_latitude,last_longitude,location_updated_at,created_at").or("owner_id.eq."+userId+",driver_id.eq."+userId).order("created_at",{ascending:false}),
      role==="driver" ? db.from("driver_documents").select("id,document_type,storage_path,review_status,uploaded_at").eq("driver_id",userId).order("uploaded_at",{ascending:false}) : Promise.resolve({data:[],error:null}),
      db.from("profiles").select("full_name,phone").eq("id",userId).maybeSingle(),
      db.from("commission_charges").select("id,trip_id,payer_role,amount_mad,status,payment_method,created_at").eq("payer_id",userId).order("created_at",{ascending:false})
    ]);
    if (!isWorkspaceRequestCurrent(requestVersion, loadVersion.current)) return;
    await assertCurrentWorkspaceSession(db,userId);
    // The session check is asynchronous too; a newer load may supersede this one
    // while authentication is being revalidated. Do not commit stale private data.
    if (!isWorkspaceRequestCurrent(requestVersion, loadVersion.current)) return;
    const chargesUnavailable = isMissingCommissionChargesTable(chargeRes.error);
    if(cargoRes.error||offerRes.error||tripRes.error||docRes.error||profileRes.error||(chargeRes.error&&!chargesUnavailable))throw new Error("تعذر تحميل بعض بيانات الحساب.");
    const mine=cargoRes.data??[]; setCargos(mine); setOffers(offerRes.data??[]);
    setTrips(tripRes.data??[]); setDocuments(docRes.data??[]); setCommissionUnavailable(chargesUnavailable); setCharges(chargesUnavailable?[]:chargeRes.data??[]);
    setProfile({full_name:profileRes.data?.full_name??"",phone:profileRes.data?.phone??""});
    if(mine.length){
      const inc=await db.from("negotiations").select("id,cargo_id,proposer_id,proposed_price_mad,message,status,created_at").in("cargo_id",mine.map((x:any)=>x.id)).order("created_at",{ascending:false});
      if(inc.error)throw inc.error;
      if (!isWorkspaceRequestCurrent(requestVersion, loadVersion.current)) return;
      await assertCurrentWorkspaceSession(db,userId);
      if (!isWorkspaceRequestCurrent(requestVersion, loadVersion.current)) return;
      setIncoming(inc.data??[]);
    } else setIncoming([]);
  },[db,userId,role]);

  useEffect(()=>{
    let active = true;
    // Never leave the previous account's private workspace visible while the next
    // account's requests are loading.
    setCargos([]);
    setOffers([]);
    setIncoming([]);
    setTrips([]);
    setDocuments([]);
    setCharges([]);
    setCommissionUnavailable(false);
    setProfile({full_name:"",phone:""});
    setContacts({});
    setFile(null);
    setMessage("");
    void load().catch(()=>{
      if(active) setMessage("تعذر تحميل مساحة حسابك. حاول تحديث الصفحة.");
    });
    return ()=>{
      active = false;
      loadVersion.current += 1;
    };
  },[load]);

  async function refreshAfterMutation(successMessage:string,refreshFailureMessage:string,refreshPublicCargos=false){
    setMessage(successMessage);
    try{
      await load();
      if(refreshPublicCargos)await onRefreshCargos();
    }catch{
      setMessage(refreshFailureMessage);
    }
  }


  async function cancelCargo(id:number){
    if(!db)return;
    const requestVersion=loadVersion.current;
    setBusy(true);setMessage("");
    try{
      if(!await isWorkspaceSessionRequestCurrent(requestVersion,()=>loadVersion.current,userId,async()=>{const {data,error}=await db.auth.getUser();if(error)throw error;return data.user?.id??null;}))return;
      const {error}=await db.rpc("cancel_open_cargo",{p_cargo_id:id});
      if(error)throw error;
      if(!await isWorkspaceSessionRequestCurrent(requestVersion,()=>loadVersion.current,userId,async()=>{const {data,error}=await db.auth.getUser();if(error)throw error;return data.user?.id??null;}))return;
      setBusy(false);
      await refreshAfterMutation("تم إلغاء الشحنة المفتوحة.","تم إلغاء الشحنة، لكن تعذر تحديث البيانات. اضغط تحديث البيانات.",true);
    }catch{
      if(isWorkspaceRequestCurrent(requestVersion,loadVersion.current))setMessage("تعذر إلغاء الشحنة؛ ربما تم قبول عرض أو تغيرت حالتها.");
    }finally{
      if(isWorkspaceRequestCurrent(requestVersion,loadVersion.current))setBusy(false);
    }
  }

  async function saveProfile(e:FormEvent){
    e.preventDefault(); if(!db)return;
    const phone=profile.phone.trim();
    if(phone && !/^[+0-9 ()-]{8,24}$/.test(phone)){setMessage("أدخل رقم هاتف صالحاً مع رمز الدولة عند الحاجة.");return;}
    const requestVersion=loadVersion.current;
    setBusy(true); setMessage("");
    try{
      if(!await isWorkspaceSessionRequestCurrent(requestVersion,()=>loadVersion.current,userId,async()=>{const {data,error}=await db.auth.getUser();if(error)throw error;return data.user?.id??null;}))return;
      const {error}=await db.from("profiles").update({full_name:profile.full_name.trim(),phone:phone||null}).eq("id",userId);
      if(error)throw error;
      if(!await isWorkspaceSessionRequestCurrent(requestVersion,()=>loadVersion.current,userId,async()=>{const {data,error}=await db.auth.getUser();if(error)throw error;return data.user?.id??null;}))return;
      setMessage("تم حفظ بيانات الاتصال. لن تظهر للطرف الآخر إلا بعد الاتفاق على رحلة.");
    }catch{
      if(isWorkspaceRequestCurrent(requestVersion,loadVersion.current))setMessage("تعذر حفظ البيانات. تحقق من رقم الهاتف ثم أعد المحاولة.");
    }finally{
      if(isWorkspaceRequestCurrent(requestVersion,loadVersion.current))setBusy(false);
    }
  }

  async function revealContact(tripId:number){
    if(!db)return;
    const requestVersion=loadVersion.current;
    setBusy(true); setMessage("");
    try{
      await assertCurrentWorkspaceSession(db,userId);
      if(!isWorkspaceRequestCurrent(requestVersion,loadVersion.current))return;
      const {data,error}=await db.rpc("get_trip_contact",{p_trip_id:tripId});
      if(error)throw error;
      const row=Array.isArray(data)?data[0]:data;
      if(!row)throw new Error("Contact unavailable");
      if(!isWorkspaceRequestCurrent(requestVersion,loadVersion.current))return;
      await assertCurrentWorkspaceSession(db,userId);
      if(!isWorkspaceRequestCurrent(requestVersion,loadVersion.current))return;
      setContacts(old=>({...old,[tripId]:row}));
    }catch{
      if(isWorkspaceRequestCurrent(requestVersion,loadVersion.current))setMessage("بيانات الاتصال متاحة بعد الاتفاق فقط، وقد لا يكون الطرف الآخر أضاف رقم هاتفه.");
    }finally{
      if(isWorkspaceRequestCurrent(requestVersion,loadVersion.current))setBusy(false);
    }
  }

  async function decideOffer(id:number,accept:boolean){
    if(!db)return;
    const requestVersion=loadVersion.current;
    setBusy(true); setMessage("");
    try{
      await assertCurrentWorkspaceSession(db,userId);
      if(!isWorkspaceRequestCurrent(requestVersion,loadVersion.current))return;
      const {data,error}=await db.rpc("respond_to_negotiation",{p_negotiation_id:id,p_accept:accept});
      if(error)throw error;
      // Accept/reject may complete after an account switch or workspace reload.
      // Never refresh or announce the result in a different account's workspace.
      if(!isWorkspaceRequestCurrent(requestVersion,loadVersion.current))return;
      await assertCurrentWorkspaceSession(db,userId);
      if(!isWorkspaceRequestCurrent(requestVersion,loadVersion.current))return;
      const successMessage=accept?"تم قبول العرض وإنشاء الرحلة رقم "+data+".":"تم رفض العرض.";
      const refreshFailureMessage=accept?"تم قبول العرض وإنشاء الرحلة، لكن تعذر تحديث البيانات. اضغط تحديث البيانات.":"تم رفض العرض، لكن تعذر تحديث البيانات. اضغط تحديث البيانات.";
      await refreshAfterMutation(successMessage,refreshFailureMessage,accept);
    }catch{
      if(isWorkspaceRequestCurrent(requestVersion,loadVersion.current))setMessage("تعذر معالجة العرض؛ ربما انتهت صلاحيته أو لا تملك صلاحية اتخاذ القرار.");
    }finally{
      if(isWorkspaceRequestCurrent(requestVersion,loadVersion.current))setBusy(false);
    }
  }

  async function sendDocument(){
    if(!db||!file)return;
    const expectedDriverId=userId;
    const fileError=validateDriverDocumentFile(file);
    if(fileError){setMessage(fileError);return;}
    setBusy(true); setMessage("");
    try{
      const contentError=await validateDriverDocumentFileContent(file);
      if(contentError){setMessage(contentError);return;}
      const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-100);
      const path=expectedDriverId+"/"+crypto.randomUUID()+"-"+safeName;
      await uploadDriverDocumentForSession(expectedDriverId,{
        getAuthenticatedUserId:async()=>{
          const {data,error}=await db.auth.getUser();
          if(error)throw error;
          return data.user?.id??null;
        },
        upload:async()=>{
          const {error}=await db.storage.from("driver-documents").upload(path,file,{contentType:file.type,upsert:false});
          if(error)throw error;
        },
        insertMetadata:async()=>{
          const {error}=await db.from("driver_documents").insert({
            driver_id:expectedDriverId,
            document_type:docType,
            storage_path:path,
            review_status:"pending"
          });
          if(error)throw error;
        },
        removeUploadedObject:async()=>{
          const {error}=await db.storage.from("driver-documents").remove([path]);
          if(error)throw error;
        }
      });
      setFile(null);
      await refreshAfterMutation("تم رفع الوثيقة الخاصة وإرسالها للمراجعة.","تم رفع الوثيقة وإرسالها للمراجعة، لكن تعذر تحديث قائمة الوثائق. اضغط تحديث البيانات.");
    }catch{
      setMessage("تعذر رفع الوثيقة. تأكد من سلامة الملف ونوعه وحجمه (10 ميغابايت كحد أقصى)، وأنك ما زلت مسجلاً بالحساب نفسه.");
    }finally{setBusy(false);}
  }

  async function progress(trip:Row,status:string,withGps=false){
    if(!db)return;
    const requestVersion=loadVersion.current;
    setBusy(true); setMessage("");
    try{
      let latitude:number|null=null,longitude:number|null=null;
      if(withGps){
        const position=await new Promise<GeolocationPosition>((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:12000}));
        latitude=position.coords.latitude;longitude=position.coords.longitude;
      }
      if(!isWorkspaceRequestCurrent(requestVersion,loadVersion.current))return;
      await assertCurrentWorkspaceSession(db,userId);
      if(!isWorkspaceRequestCurrent(requestVersion,loadVersion.current))return;
      const {error}=await db.rpc("update_trip_progress",{p_trip_id:trip.id,p_status:status,p_latitude:latitude,p_longitude:longitude});
      if(error)throw error;
      // A trip update can finish after the workspace has been reloaded or the
      // account has changed. Revalidate before refreshing or reporting success.
      if(!isWorkspaceRequestCurrent(requestVersion,loadVersion.current))return;
      await assertCurrentWorkspaceSession(db,userId);
      if(!isWorkspaceRequestCurrent(requestVersion,loadVersion.current))return;
      await refreshAfterMutation("تم تحديث حالة الرحلة.","تم تحديث حالة الرحلة، لكن تعذر تحديث البيانات. اضغط تحديث البيانات.", status === "cancelled" || status === "delivered");
    }catch{
      if(isWorkspaceRequestCurrent(requestVersion,loadVersion.current))setMessage(withGps?"تعذر تحديث الموقع. تحقق من إذن الموقع والاتصال.":"تعذر تحديث الرحلة؛ تحقق من الحالة الحالية وصلاحياتك.");
    }finally{
      if(isWorkspaceRequestCurrent(requestVersion,loadVersion.current))setBusy(false);
    }
  }

  return <section className="section" id="workspace">
    <div className="section-heading"><div><p className="eyebrow">حسابك</p><h2>مساحة العمل</h2></div><button className="button button-outline" onClick={()=>void Promise.all([load(),onRefreshCargos()]).catch(()=>setMessage("تعذر تحديث بيانات الحساب والشحنات. حاول مجدداً."))} disabled={busy}>تحديث البيانات</button></div>
    {role==="owner"&&<div className="workspace-block"><h3>شحناتي وعروض السائقين</h3>
      {cargos.length===0?<p className="empty">لم تنشر شحنات بعد.</p>:cargos.map(c=><article className="cargo-card" key={c.id}>
        <h3>{c.title}</h3><p>{c.origin_city} ← {c.destination_city} · الحالة: {c.status}</p>
        {c.status==="open"&&<button className="button button-outline" disabled={busy} onClick={()=>void cancelCargo(c.id)}>إلغاء الشحنة</button>}
        {incoming.filter(o=>o.cargo_id===c.id).map(o=><div className="offer-row" key={o.id}>
          <span>عرض السائق: {Number(o.proposed_price_mad).toLocaleString("ar-MA")} درهم</span><span>{o.message||"دون رسالة"} · {o.status}</span>
          {o.status==="pending"&&c.status==="open"&&<div className="hero-actions"><button className="button button-primary" disabled={busy} onClick={()=>void decideOffer(o.id,true)}>قبول العرض</button><button className="button button-outline" disabled={busy} onClick={()=>void decideOffer(o.id,false)}>رفض العرض</button></div>}
        </div>)}
      </article>)}
    </div>}
    {role==="driver"&&<div className="workspace-block"><h3>الشحنات المتاحة لتقديم العروض</h3>
      {!documents.some(d=>d.review_status==="verified")?<p className="notice notice-warn">لن تتمكن من تقديم العروض قبل رفع وثيقة السائق واعتمادها من الإدارة.</p>:availableCargos.length===0?<p className="empty">لا توجد شحنات جديدة متاحة لك حالياً. حدّث البيانات بعد مراجعة عروضك.</p>:availableCargos.map(c=><OfferCard key={c.id} cargo={c} userId={userId} onSent={()=>void Promise.all([load(),onRefreshCargos()]).catch(()=>setMessage("تم إرسال العرض، لكن تعذر تحديث قائمة الشحنات."))}/>)}
      <h3>عروضي</h3>{offers.length===0?<p className="empty">لم ترسل عروضاً بعد.</p>:offers.map(o=><article className="cargo-card" key={o.id}><strong>{Number(o.proposed_price_mad).toLocaleString("ar-MA")} درهم</strong><p>الشحنة #{o.cargo_id} · {o.status}</p><p className="muted">{o.message}</p></article>)}
      <h3>وثائق التحقق</h3><form className="form-card" onSubmit={e=>{e.preventDefault();void sendDocument();}}>
        <label>نوع الوثيقة<select value={docType} onChange={e=>setDocType(e.target.value)}><option>رخصة السياقة</option><option>البطاقة الوطنية</option><option>وثيقة المركبة</option><option>وثيقة أخرى</option></select></label>
        <label>اختر PDF أو صورة<input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
        <button className="button button-primary" disabled={busy||!file}>رفع الوثيقة الخاصة</button></form>
      {documents.map(d=><p className="form-message" key={d.id}>{d.document_type} — {d.review_status==="pending"?"قيد المراجعة":d.review_status==="verified"?"تم التحقق":"مرفوضة"}</p>)}
    </div>}
    <div className="workspace-block"><h3>بيانات الاتصال</h3><p className="muted">أضف اسمك ورقمك ليتمكن الطرف الآخر من التواصل معك بعد قبول العرض وإنشاء الرحلة.</p>
      <form className="form-card" onSubmit={saveProfile}><label>الاسم الكامل<input maxLength={100} required value={profile.full_name} onChange={e=>setProfile({...profile,full_name:e.target.value})}/></label>
        <label>رقم الهاتف<input type="tel" inputMode="tel" maxLength={24} placeholder="+212..." value={profile.phone} onChange={e=>setProfile({...profile,phone:e.target.value})}/></label>
        <button className="button button-primary" disabled={busy}>حفظ بياناتي</button></form>
    </div>
    <div className="workspace-block"><h3>العمولات المستحقة</h3>
      {commissionUnavailable ? <p className="notice notice-warn" role="status">دفتر العمولات غير متاح حالياً لأن جدول العمولات غير موجود في قاعدة البيانات الحالية. ستظهر هذه الميزة بعد تطبيق تحديث قاعدة البيانات المعتمد.</p> : charges.length===0 ? <p className="empty">لا توجد عمولات مسجلة بعد. تُسجل العمولة بعد تأكيد تسليم الرحلة.</p> : charges.map(ch=><article className="cargo-card" key={ch.id}>
        <strong>{Number(ch.amount_mad).toLocaleString("ar-MA")} درهم</strong><p>الرحلة #{ch.trip_id} · {ch.payer_role==="owner"?"عمولة صاحب البضاعة":"عمولة السائق"}</p>
        <p className="muted">{ch.status==="paid"?"تم التحصيل":ch.status==="waived"?"معفاة":"مستحقة"}</p></article>)}
    </div>
    <div className="workspace-block"><h3>رحلاتي</h3>
      {trips.length===0?<p className="empty">لا توجد رحلات مرتبطة بحسابك حالياً.</p>:trips.map(t=><article className="cargo-card" key={t.id}>
        <h3>الرحلة #{t.id}</h3><p>{tripLabels[t.status]??t.status} · {Number(t.agreed_price_mad).toLocaleString("ar-MA")} درهم</p>
        {t.last_latitude!=null&&<p className="muted">آخر موقع: {t.last_latitude.toFixed(5)}, {t.last_longitude.toFixed(5)}</p>}
        <div className="hero-actions"><button className="button button-light" disabled={busy} onClick={()=>void revealContact(t.id)}>بيانات الطرف الآخر</button>
          {t.status==="agreed"&&<button className="button button-primary" disabled={busy} onClick={()=>void progress(t,"loading")}>بدء التحميل</button>}
          {t.status==="loading"&&t.driver_id===userId&&<div className="hero-actions">
            <button className="button button-primary" disabled={busy} onClick={()=>void progress(t,"in_transit")}>بدء الرحلة دون مشاركة الموقع</button>
            <button className="button button-outline" disabled={busy} onClick={()=>void progress(t,"in_transit",true)}>بدء الرحلة وإرسال موقعي</button>
          </div>}
          {t.status==="in_transit"&&t.driver_id===userId&&<button className="button button-primary" disabled={busy} onClick={()=>void progress(t,"delivered")}>تأكيد التسليم</button>}
          {(t.status==="agreed"||t.status==="loading")&&<button className="button button-outline" disabled={busy} onClick={()=>void progress(t,"cancelled")}>إلغاء الرحلة</button>}
        </div>
        {contacts[t.id]&&<p className="form-message">الاسم: {contacts[t.id].full_name||"غير متوفر"} · الهاتف: {contacts[t.id].phone||"لم يضف رقمه بعد"}</p>}
      </article>)}
    </div>
    {message&&<p className="form-message" role="status">{message}</p>}
  </section>;
}