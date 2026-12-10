import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { getSupabase } from "@barkoul/data";
import type { Cargo, ProfileRole } from "@barkoul/domain";
import { vehiclePhotoFor } from "./vehiclePhotos";

type Row = Record<string, any>;
interface WorkspaceProps { userId: string; role: ProfileRole; openCargos: Cargo[]; }
const tripLabels: Record<string,string> = { agreed:"تم الاتفاق", loading:"جاري التحميل", in_transit:"في الطريق", delivered:"تم التسليم", cancelled:"ملغاة" };

function OfferCard({cargo,userId,onSent,canOffer}:{cargo:Cargo;userId:string;onSent:()=>void;canOffer:boolean}) {
  const [price,setPrice]=useState(""); const [note,setNote]=useState("");
  const [busy,setBusy]=useState(false); const [message,setMessage]=useState("");
  async function submit(e:FormEvent){
    e.preventDefault(); const db=getSupabase(); const amount=Number(price);
    if(!canOffer){setMessage("لا يمكنك إرسال عروض قبل اعتماد وثائق التحقق الخمس من الإدارة.");return;}
    if(!db||!Number.isFinite(amount)||amount<=0){setMessage("أدخل عرضاً مالياً صحيحاً.");return;}
    setBusy(true);setMessage("");
    try { const {error}=await db.from("negotiations").insert({cargo_id:cargo.id,proposer_id:userId,proposed_price_mad:amount,message:note.trim()||null,status:"pending"});
      if(error)throw error;setMessage("تم إرسال عرضك لصاحب الشحنة.");setPrice("");setNote("");onSent();
    } catch { setMessage("تعذر إرسال العرض. تحقق من حالة الشحنة أو وجود عرض سابق."); } finally { setBusy(false); }
  }
  return <form className="form-card" onSubmit={submit}><img className="cargo-vehicle-image" src={vehiclePhotoFor(cargo.truck_type)} alt={cargo.truck_type || "مركبة الشحن"} loading="lazy" decoding="async"/><h3>{cargo.title}</h3><p>{cargo.origin_city} ← {cargo.destination_city}</p>
    <label>عرضك بالدرهم<input type="number" min="0.01" step="0.01" required value={price} onChange={e=>setPrice(e.target.value)}/></label>
    <label>رسالة لصاحب الشحنة<textarea maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label>
    <button className="button button-primary" disabled={busy||!canOffer}>{busy?"جارٍ الإرسال…":canOffer?"إرسال عرض":"أكمل التحقق أولاً"}</button>
    {message&&<p className="form-message" role="status">{message}</p>}</form>;
}

function phoneDigits(value:string|null|undefined){
  let digits=(value??"").replace(/\D/g,"");
  if(digits.startsWith("00"))digits=digits.slice(2);
  if(digits.startsWith("0")&&digits.length===10)digits="212"+digits.slice(1);
  else if(digits.length===9)digits="212"+digits;
  return digits;
}

function TripReviewForm({trip,busy,onSubmit}:{trip:Row;busy:boolean;onSubmit:(trip:Row,rating:number,message:string)=>void}){
  const [rating,setRating]=useState(5);
  const [reviewMessage,setReviewMessage]=useState("");
  return <form className="trip-review-form" onSubmit={e=>{e.preventDefault();onSubmit(trip,rating,reviewMessage);}}>
    <h4>تقييم الرحلة</h4><p className="muted">قيّم الخدمة والسائق من نجمة إلى خمس نجوم، ويمكنك إضافة ملاحظة اختيارية.</p>
    <div className="trip-review-stars" role="radiogroup" aria-label="تقييم السائق من نجمة إلى خمس نجوم">
      {[1,2,3,4,5].map(value=><button key={value} type="button" className={value<=rating?"trip-review-star selected":"trip-review-star"} aria-label={value+" من 5"} aria-pressed={rating===value} onClick={()=>setRating(value)}>★</button>)}
      <span>{rating}/5</span>
    </div>
    <label>رسالتك للسائق<textarea maxLength={1000} rows={3} value={reviewMessage} onChange={e=>setReviewMessage(e.target.value)} placeholder="اكتب رأيك في التعامل وجودة الخدمة…"/></label>
    <button className="button button-primary" type="submit" disabled={busy}>إرسال التقييم</button>
  </form>;
}

export default function Workspace({userId,role,openCargos}:WorkspaceProps) {
  const [cargos,setCargos]=useState<Row[]>([]); const [offers,setOffers]=useState<Row[]>([]);
  const [incoming,setIncoming]=useState<Row[]>([]); const [trips,setTrips]=useState<Row[]>([]);
  const [documents,setDocuments]=useState<Row[]>([]); const [charges,setCharges]=useState<Row[]>([]); const [reviews,setReviews]=useState<Row[]>([]);
  const [profile,setProfile]=useState({full_name:"",phone:""});
  const [contacts,setContacts]=useState<Record<number,{full_name:string|null;phone:string|null;role:string|null}>>({});
  const [busy,setBusy]=useState(false); const [message,setMessage]=useState("");
  const requiredDriverDocs=["رخصة السياقة","البطاقة الوطنية CIN","البطاقة الرمادية للمركبة","التأمين","الفحص التقني"];
  const [docType,setDocType]=useState("رخصة السياقة"); const [file,setFile]=useState<File|null>(null);
  const verifiedDriverDocs=requiredDriverDocs.every(type=>documents.some(doc=>doc.document_type===type&&doc.review_status==="verified"));
  const pendingOrVerifiedDoc=(type:string)=>documents.some(doc=>doc.document_type===type&&(doc.review_status==="pending"||doc.review_status==="verified"));
  const db=getSupabase();
  const loadVersion = useRef(0);

  const load=useCallback(async()=>{
    const requestVersion = ++loadVersion.current;
    if(!db)return;
    const [cargoRes,offerRes,tripRes,docRes,profileRes,chargeRes]=await Promise.all([
      role==="owner" ? db.from("cargos").select("id,title,origin_city,destination_city,status,loading_date,offered_price_mad,truck_type,goods_type,weight_text").eq("owner_id",userId).order("created_at",{ascending:false}) : Promise.resolve({data:[],error:null}),
      role==="driver" ? db.from("negotiations").select("id,cargo_id,proposed_price_mad,message,status,created_at").eq("proposer_id",userId).order("created_at",{ascending:false}) : Promise.resolve({data:[],error:null}),
      db.from("trips").select("id,cargo_id,owner_id,driver_id,agreed_price_mad,status,last_latitude,last_longitude,location_updated_at,created_at,cargo:cargos(truck_type)").or("owner_id.eq."+userId+",driver_id.eq."+userId).order("created_at",{ascending:false}),
      role==="driver" ? db.from("driver_documents").select("id,document_type,storage_path,review_status,uploaded_at").eq("driver_id",userId).order("uploaded_at",{ascending:false}) : Promise.resolve({data:[],error:null}),
      db.from("profiles").select("full_name,phone").eq("id",userId).maybeSingle(),
      db.from("commission_charges").select("id,trip_id,payer_role,amount_mad,status,payment_method,created_at").eq("payer_id",userId).order("created_at",{ascending:false})
    ]);
    if (requestVersion !== loadVersion.current) return;
    if(cargoRes.error||offerRes.error||tripRes.error||docRes.error||profileRes.error||chargeRes.error)throw new Error("تعذر تحميل بعض بيانات الحساب.");
    const mine=cargoRes.data??[]; setCargos(mine); setOffers(offerRes.data??[]);
    setTrips(tripRes.data??[]); setDocuments(docRes.data??[]); setCharges(chargeRes.data??[]);
    const tripIds=(tripRes.data??[]).map((trip:any)=>trip.id);
    if(tripIds.length){const reviewRes=await db.from("trip_reviews").select("id,trip_id,reviewer_id,driver_id,rating,message,created_at").in("trip_id",tripIds);if(reviewRes.error && reviewRes.error.code!=="42P01" && reviewRes.error.code!=="PGRST205")throw reviewRes.error;if(requestVersion!==loadVersion.current)return;setReviews(reviewRes.data??[]);}else setReviews([]);
    setProfile({full_name:profileRes.data?.full_name??"",phone:profileRes.data?.phone??""});
    if(mine.length){
      const inc=await db.from("negotiations").select("id,cargo_id,proposer_id,proposed_price_mad,message,status,created_at").in("cargo_id",mine.map((x:any)=>x.id)).order("created_at",{ascending:false});
      if(inc.error)throw inc.error;
      if (requestVersion !== loadVersion.current) return;
      setIncoming(inc.data??[]);
    } else setIncoming([]);
  },[db,userId,role]);

  useEffect(()=>{
    let active = true;
    // Clear private state immediately when the authenticated account changes.
    setCargos([]);
    setOffers([]);
    setIncoming([]);
    setTrips([]);
    setDocuments([]);
    setCharges([]);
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

  async function submitDriverReview(trip:Row,rating:number,reviewMessage:string){
    if(!db||role!=="owner"||trip.owner_id!==userId||trip.status!=="delivered"||!trip.driver_id){setMessage("التقييم متاح لصاحب الرحلة بعد تأكيد التسليم فقط.");return;}
    if(!Number.isInteger(rating)||rating<1||rating>5||reviewMessage.trim().length>1000){setMessage("اختر تقييماً من نجمة إلى خمس نجوم.");return;}
    setBusy(true);setMessage("");
    try{
      const {error}=await db.from("trip_reviews").insert({trip_id:trip.id,reviewer_id:userId,driver_id:trip.driver_id,rating,message:reviewMessage.trim()||null});
      if(error)throw error;
      setMessage("شكراً لك، تم إرسال تقييم السائق بنجاح.");
      await load();
    }catch{setMessage("تعذر حفظ التقييم. ربما سبق أن قيّمت هذا السائق لهذه الرحلة.");}
    finally{setBusy(false);}
  }

  async function cancelCargo(id:number){
    if(!db)return;setBusy(true);setMessage("");
    // Cargo lifecycle updates are server-guarded; clients cannot UPDATE cargo rows directly.
    try{const {error}=await db.rpc("cancel_open_cargo",{p_cargo_id:id});
      if(error)throw error;
      setMessage("تم إلغاء الشحنة المفتوحة.");await load();
    }catch{setMessage("تعذر إلغاء الشحنة؛ ربما تم قبول عرض أو تغيرت حالتها.");}finally{setBusy(false);}
  }

  async function saveProfile(e:FormEvent){
    e.preventDefault(); if(!db)return;
    const phone=profile.phone.trim();
    if(phone && !/^[+0-9 ()-]{8,24}$/.test(phone)){setMessage("أدخل رقم هاتف صالحاً مع رمز الدولة عند الحاجة.");return;}
    setBusy(true); setMessage("");
    try{const {error}=await db.from("profiles").update({full_name:profile.full_name.trim(),phone:phone||null}).eq("id",userId);
      if(error)throw error; setMessage("تم حفظ بيانات الاتصال. لن تظهر للطرف الآخر إلا بعد الاتفاق على رحلة.");
    }catch{setMessage("تعذر حفظ البيانات. تحقق من رقم الهاتف ثم أعد المحاولة.");}finally{setBusy(false);}
  }

  async function revealContact(tripId:number){
    if(!db)return; setBusy(true); setMessage("");
    try{const {data,error}=await db.rpc("get_trip_contact",{p_trip_id:tripId}); if(error)throw error;
      const row=Array.isArray(data)?data[0]:data; if(!row)throw new Error("Contact unavailable");
      setContacts(old=>({...old,[tripId]:row}));
    }catch{setMessage("بيانات الاتصال متاحة بعد الاتفاق فقط، وقد لا يكون الطرف الآخر أضاف رقم هاتفه.");}finally{setBusy(false);}
  }

  async function decideOffer(id:number,accept:boolean){
    if(!db)return; setBusy(true); setMessage("");
    try{const {data,error}=await db.rpc("respond_to_negotiation",{p_negotiation_id:id,p_accept:accept}); if(error)throw error;
      setMessage(accept?"تم قبول العرض وإنشاء الرحلة رقم "+data+".":"تم رفض العرض."); await load();
    }catch{setMessage("تعذر معالجة العرض؛ ربما انتهت صلاحيته أو لا تملك صلاحية اتخاذ القرار.");}finally{setBusy(false);}
  }

  async function sendDocument(){
    if(!db||!file)return;
    if(!requiredDriverDocs.includes(docType)){setMessage("اختر وثيقة من قائمة التحقق المطلوبة.");return;}
    if(pendingOrVerifiedDoc(docType)){setMessage("هذه الوثيقة قيد المراجعة أو تم التحقق منها بالفعل.");return;}
    const allowedTypes = new Set(["application/pdf","image/jpeg","image/png","image/webp"]);
    if (!allowedTypes.has(file.type) || file.size <= 0 || file.size > 10 * 1024 * 1024) {
      setMessage("الملف غير مقبول. استخدم PDF أو JPG أو PNG أو WEBP بحجم لا يتجاوز 10 ميغابايت.");
      return;
    }
    setBusy(true); setMessage("");
    const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-100);
    const path=userId+"/"+crypto.randomUUID()+"-"+safeName;
    try{
      const {error:uploadError}=await db.storage.from("driver-documents").upload(path,file,{contentType:file.type,upsert:false});
      if(uploadError)throw uploadError;
      const {error:rowError}=await db.from("driver_documents").insert({driver_id:userId,document_type:docType,storage_path:path,review_status:"pending"});
      if(rowError){await db.storage.from("driver-documents").remove([path]);throw rowError;}
      setFile(null); setMessage("تم رفع الوثيقة الخاصة وإرسالها للمراجعة."); await load();
    }catch{setMessage("تعذر رفع الوثيقة. تأكد من نوع الملف وحجمه (10 ميغابايت كحد أقصى).");}finally{setBusy(false);}
  }

  async function progress(trip:Row,status:string,withGps=false){
    if(!db)return; setBusy(true); setMessage("");
    try{
      let latitude:number|null=null,longitude:number|null=null;
      if(withGps && navigator.geolocation){
        try {
          const position=await new Promise<GeolocationPosition>((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:12000}));
          latitude=position.coords.latitude; longitude=position.coords.longitude;
        } catch {
          // GPS is optional: never block a valid trip-state transition because location is unavailable.
        }
      }
      const {error}=await db.rpc("update_trip_progress",{p_trip_id:trip.id,p_status:status,p_latitude:latitude,p_longitude:longitude});
      if(error)throw error;
      setMessage(withGps && latitude===null ? "تم تحديث الرحلة دون موقع GPS؛ يمكنك تفعيل إذن الموقع لإرساله لاحقاً." : "تم تحديث حالة الرحلة.");
      await load();
    }catch{setMessage("تعذر تحديث الرحلة؛ تحقق من الحالة الحالية وصلاحياتك.");}finally{setBusy(false);}
  }

  return <section className="section" id="workspace">
    <div className="section-heading"><div><p className="eyebrow">{role==="driver"?"بوابة السائق":"بوابة الزبون"}</p><h2>{role==="driver"?"مساحة السائق الخاصة":"مساحة الزبون الخاصة"}</h2><p className="muted">{role==="driver"?"هنا تجد الشحنات المناسبة، عروضك، وثائق التحقق ورحلاتك كسائق فقط.":"هنا تدير شحناتك، تستقبل عروض السائقين، وتتبع رحلاتك كزبون فقط."}</p></div><button className="button button-outline" onClick={()=>void load()} disabled={busy}>تحديث البيانات</button></div>
    {role==="owner"&&<div className="workspace-block"><h3>شحناتي وعروض السائقين</h3>
      {cargos.length===0?<p className="empty">لم تنشر شحنات بعد.</p>:cargos.map(c=><article className="cargo-card" key={c.id}>
        <img className="cargo-vehicle-image" src={vehiclePhotoFor(c.truck_type)} alt={c.truck_type || "مركبة الشحن"} loading="lazy" decoding="async"/>
        <h3>{c.title}</h3><p>{c.origin_city} ← {c.destination_city} · الحالة: {c.status}</p>
        {c.status==="open"&&<button className="button button-outline" disabled={busy} onClick={()=>void cancelCargo(c.id)}>إلغاء الشحنة</button>}
        {incoming.filter(o=>o.cargo_id===c.id).map(o=><div className="offer-row" key={o.id}>
          <span>عرض السائق: {Number(o.proposed_price_mad).toLocaleString("ar-MA")} درهم</span><span>{o.message||"دون رسالة"} · {o.status}</span>
          {o.status==="pending"&&c.status==="open"&&<div className="hero-actions"><button className="button button-primary" disabled={busy} onClick={()=>void decideOffer(o.id,true)}>قبول العرض</button><button className="button button-outline" disabled={busy} onClick={()=>void decideOffer(o.id,false)}>رفض العرض</button></div>}
        </div>)}
      </article>)}
    </div>}
    {role==="driver"&&<div className="workspace-block"><h3>الشحنات المتاحة لتقديم العروض</h3>
      {!verifiedDriverDocs?<p className="notice notice-warn">يجب اعتماد الوثائق الخمس جميعها قبل تقديم عروض الشحنات. المعتمد حالياً: {documents.filter(d=>requiredDriverDocs.includes(d.document_type)&&d.review_status==="verified").length} من 5.</p>:openCargos.length===0?<p className="empty">لا توجد شحنات مفتوحة حالياً.</p>:openCargos.map(c=><OfferCard key={c.id} cargo={c} userId={userId} canOffer={verifiedDriverDocs} onSent={()=>void load()}/>)}
      <h3>عروضي</h3>{offers.length===0?<p className="empty">لم ترسل عروضاً بعد.</p>:offers.map(o=><article className="cargo-card" key={o.id}><strong>{Number(o.proposed_price_mad).toLocaleString("ar-MA")} درهم</strong><p>الشحنة #{o.cargo_id} · {o.status}</p><p className="muted">{o.message}</p></article>)}
      <h3>التحقق من هوية السائق والمركبة</h3><p className="muted">يجب رفع الوثائق الخمس التالية. لن تتمكن من إرسال عروض الشحنات حتى تراجع الإدارة الوثائق وتوافق عليها.</p><div className="driver-document-checklist">{requiredDriverDocs.map(type=>{const doc=documents.filter(d=>d.document_type===type).sort((a,b)=>String(b.uploaded_at??"").localeCompare(String(a.uploaded_at??"")))[0];const status=doc?.review_status==="verified"?"تم التحقق":doc?.review_status==="pending"?"قيد المراجعة":doc?"مرفوضة — أعد الرفع":"لم ترفع بعد";return <p className="form-message" key={type}><strong>{type}</strong> — {status}</p>;})}</div><form className="form-card" onSubmit={e=>{e.preventDefault();void sendDocument();}}>
        <label>اختر الوثيقة<select value={docType} onChange={e=>{setDocType(e.target.value);setFile(null);}}>{requiredDriverDocs.map(type=><option key={type} value={type} disabled={pendingOrVerifiedDoc(type)}>{type}{pendingOrVerifiedDoc(type)?" — تم الإرسال":""}</option>)}</select></label>
        <label>ارفع صورة واضحة أو PDF<input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
        <button className="button button-primary" disabled={busy||!file||pendingOrVerifiedDoc(docType)}>إرسال الوثيقة للمراجعة</button></form>
      <p className="form-message" role="status">{verifiedDriverDocs?"اكتمل التحقق من جميع الوثائق.":"حالة التحقق: "+documents.filter(d=>requiredDriverDocs.includes(d.document_type)&&d.review_status==="verified").length+" من 5 وثائق معتمدة."}</p>
    </div>}
    <div className="workspace-block"><h3>{role==="driver"?"ملفي كسائق":"ملفي كزبون"}</h3><p className="muted">أضف اسمك ورقمك ليتمكن الطرف الآخر من التواصل معك بعد قبول العرض وإنشاء الرحلة.</p>
      <form className="form-card" onSubmit={saveProfile}><label>الاسم الكامل<input maxLength={100} required value={profile.full_name} onChange={e=>setProfile({...profile,full_name:e.target.value})}/></label>
        <label>رقم الهاتف<input type="tel" inputMode="tel" maxLength={24} placeholder="+212..." value={profile.phone} onChange={e=>setProfile({...profile,phone:e.target.value})}/></label>
        <button className="button button-primary" disabled={busy}>حفظ بياناتي</button></form>
    </div>
    <div className="workspace-block"><h3>{role==="driver"?"عمولات السائق":"عمولات الزبون"}</h3>
      {charges.length===0?<p className="empty">لا توجد عمولات مسجلة بعد. تُسجل العمولة بعد تأكيد تسليم الرحلة.</p>:charges.map(ch=><article className="cargo-card" key={ch.id}>
        <strong>{Number(ch.amount_mad).toLocaleString("ar-MA")} درهم</strong><p>الرحلة #{ch.trip_id} · {ch.payer_role==="owner"?"عمولة صاحب البضاعة":"عمولة السائق"}</p>
        <p className="muted">{ch.status==="paid"?"تم التحصيل":ch.status==="waived"?"معفاة":"مستحقة"}</p></article>)}
    </div>
    <div className="workspace-block" id="workspace-contact-center"><h3>التواصل بين الأطراف · رحلاتي</h3><p className="muted">هنا تتواصل مع الطرف المرتبط برحلتك بعد الاتفاق، وتتابع حالة النقل والتقييم.</p>
      {trips.length===0?<p className="empty">لا توجد رحلات مرتبطة بحسابك حالياً.</p>:trips.map(t=><article className="cargo-card" key={t.id}>
        <img className="cargo-vehicle-image" src={vehiclePhotoFor(t.cargo?.truck_type)} alt={t.cargo?.truck_type || "مركبة الرحلة"} loading="lazy" decoding="async"/>
        <h3>الرحلة #{t.id}</h3><p>{tripLabels[t.status]??t.status} · {Number(t.agreed_price_mad).toLocaleString("ar-MA")} درهم</p>{role==="owner"&&t.status!=="delivered"&&t.status!=="cancelled"&&<div className="trip-review-panel"><strong>تقييم الرحلة</strong><p className="muted">سيظهر نموذج التقييم هنا مباشرة بعد تأكيد تسليم الشحنة.</p></div>}
        {t.last_latitude!=null&&<p className="muted">آخر موقع: {t.last_latitude.toFixed(5)}, {t.last_longitude.toFixed(5)}</p>}
        <div className="hero-actions"><button type="button" className="button button-light" disabled={busy} onClick={()=>void revealContact(t.id)}>{role==="owner"?"إظهار رقم السائق ووسائل الاتصال":"إظهار رقم الزبون ووسائل الاتصال"}</button>
          {t.status==="agreed"&&<button className="button button-primary" disabled={busy} onClick={()=>void progress(t,"loading")}>بدء التحميل</button>}
          {t.status==="loading"&&t.driver_id===userId&&<button className="button button-primary" disabled={busy} onClick={()=>void progress(t,"in_transit",true)}>بدء الرحلة وإرسال موقعي</button>}
          {t.status==="in_transit"&&t.driver_id===userId&&<button className="button button-primary" disabled={busy} onClick={()=>void progress(t,"delivered",true)}>تأكيد التسليم</button>}
          {(t.status==="agreed"||t.status==="loading")&&<button className="button button-outline" disabled={busy} onClick={()=>void progress(t,"cancelled")}>إلغاء الرحلة</button>}
        </div>
        {role==="owner"&&t.status==="delivered"&&t.driver_id&&<div className="trip-review-panel">
          {reviews.some(r=>r.trip_id===t.id&&r.reviewer_id===userId)?<p className="form-message">تقييم رحلتك: {"★".repeat(Number(reviews.find(r=>r.trip_id===t.id&&r.reviewer_id===userId)?.rating||0))} · {reviews.find(r=>r.trip_id===t.id&&r.reviewer_id===userId)?.message||"دون رسالة"}</p>:<TripReviewForm trip={t} busy={busy} onSubmit={submitDriverReview}/>}
        </div>}
        {role==="driver"&&reviews.filter(r=>r.trip_id===t.id).map(r=><p className="form-message" key={r.id}>تقييم الزبون: {"★".repeat(Number(r.rating))}{"☆".repeat(5-Number(r.rating))} · {r.message||"دون رسالة"}</p>)}
        {contacts[t.id]&&<div className="trip-contact-panel"><p className="form-message">بيانات {role==="owner"?"السائق":"الزبون"} · الاسم: {contacts[t.id].full_name||"غير متوفر"} · الهاتف: {contacts[t.id].phone||"لم يضف رقمه بعد"}</p>{contacts[t.id].phone&&<div className="hero-actions">{phoneDigits(contacts[t.id].phone).length>=9&&<a className="button button-primary" href={"tel:+"+phoneDigits(contacts[t.id].phone)}>{role==="owner"?"اتصال بالسائق":"اتصال بالزبون"}</a>}{/^212[5-7]\d{8}$/.test(phoneDigits(contacts[t.id].phone))&&<a className="button button-outline" href={"https://wa.me/"+phoneDigits(contacts[t.id].phone)+"?text="+encodeURIComponent("السلام عليكم، أتواصل معك بخصوص الرحلة رقم "+t.id+" على Barkoul.ma.")} target="_blank" rel="noopener noreferrer">{role==="owner"?"كتابة رسالة للسائق عبر واتساب":"كتابة رسالة للزبون عبر واتساب"}</a>}</div>}</div>}
      </article>)}
    </div>
    {message&&<p className="form-message" role="status">{message}</p>}
  </section>;
}