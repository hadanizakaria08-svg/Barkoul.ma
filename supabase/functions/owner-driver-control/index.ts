import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const OWNER_ID="a3b23013-76e3-4132-9983-c30230b859b0";
const origins=new Set(["https://hadanizakaria08-svg.github.io","https://barkoul.ma","https://feature-manual-driver-manage.barkoul-ma-3ik.pages.dev","https://lab-shield-x-isolated-interf.barkoul-ma-3ik.pages.dev","capacitor://localhost","http://localhost"]);
const headers=(origin:string|null):HeadersInit=>({...origin&&origins.has(origin)?{"Access-Control-Allow-Origin":origin,"Vary":"Origin"}:{}, "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"});
const reply=(status:number,body:Record<string,unknown>,origin:string|null)=>new Response(JSON.stringify(body),{status,headers:headers(origin)});
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("Origin");if(origin&&!origins.has(origin))return new Response("Origin not allowed",{status:403});
 if(req.method==="OPTIONS")return new Response("ok",{headers:headers(origin)});if(req.method!=="POST")return reply(405,{error:"Method not allowed"},origin);
 const token=(req.headers.get("Authorization")??"").replace(/^Bearer /,"");if(!token)return reply(401,{error:"Authentication required"},origin);
 const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),anon=Deno.env.get("SUPABASE_ANON_KEY");
 if(!url||!service||!anon)return reply(500,{error:"Server configuration incomplete"},origin);
 const verifier=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:authErr}=await verifier.auth.getUser(token);if(authErr||auth.user?.id!==OWNER_ID)return reply(403,{error:"غير مصرح لك."},origin);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 let body:{action?:string;userId?:string;confirmation?:string;email?:string;fullName?:string};try{body=await req.json();}catch{return reply(400,{error:"Invalid JSON"},origin);}
 if(body.action==="list"){const {data,error}=await admin.from("profiles").select("id,full_name,phone,role,created_at").eq("role","driver").order("created_at",{ascending:false}).limit(500);if(error)return reply(500,{error:"تعذر تحميل السائقين."},origin);return reply(200,{drivers:data??[]},origin);}
 if(body.action==="invite"){
  const email=body.email?.trim().toLowerCase()??"",fullName=body.fullName?.trim()??"";
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||fullName.length<2||fullName.length>100)return reply(400,{error:"أدخل اسماً صحيحاً وبريداً إلكترونياً صالحاً."},origin);
  const {data:invited,error}=await admin.auth.admin.inviteUserByEmail(email,{data:{full_name:fullName,role:"driver"}});
  if(error||!invited.user)return reply(400,{error:"تعذرت دعوة هذا البريد. قد يكون مسجلاً مسبقاً أو وصلت خدمة البريد إلى حدها."},origin);
  const {error:profileError}=await admin.from("profiles").update({full_name:fullName,role:"driver"}).eq("id",invited.user.id);
  if(profileError){await admin.auth.admin.deleteUser(invited.user.id);return reply(500,{error:"تعذر إعداد ملف السائق؛ أُلغيت الدعوة احتياطياً."},origin);}
  await admin.from("admin_audit_log").insert({admin_id:OWNER_ID,action:"driver_invited",target_table:"auth.users",target_id:invited.user.id});
  return reply(200,{success:true,message:"تم إنشاء دعوة السائق وإرسال رسالة التفعيل."},origin);
 }
 const confirmation=body.confirmation;
 if(body.action==="delete"&&(confirmation!=="حذف السائق"||!body.userId))return reply(400,{error:"تأكيد حذف السائق غير صحيح."},origin);
 if(body.action==="delete_all"&&confirmation!=="حذف جميع السائقين")return reply(400,{error:"تأكيد الحذف الجماعي غير صحيح."},origin);
 if(!["delete","delete_all"].includes(body.action??""))return reply(400,{error:"عملية غير مدعومة."},origin);
 const {data:rows,error:listError}=await admin.from("profiles").select("id").eq("role","driver").limit(500);
 if(listError)return reply(500,{error:"تعذر فحص السائقين."},origin);
 const targets=(rows??[]).filter(row=>body.action==="delete_all"||row.id===body.userId);
 if(!targets.length)return reply(404,{error:"لم يتم العثور على السائق."},origin);
 const deleted:string[]=[],blocked:string[]=[];
 for(const target of targets){
  const checks=[["cargos","owner_id"],["trips","driver_id"],["trips","owner_id"],["negotiations","proposer_id"],["commission_charges","payer_id"],["profile_role_requests","user_id"],["profile_role_requests","reviewed_by"]] as const;
  let linked=false;
  for(const [table,column] of checks){const {data,error}=await admin.from(table).select("id").eq(column,target.id).limit(1);if(error)return reply(500,{error:"تعذر التحقق من ارتباطات السائق؛ أوقفنا العملية دون متابعة."},origin);if(data?.length){linked=true;break;}}
  if(linked){blocked.push(target.id);continue;}
  const {data:docs,error:docError}=await admin.from("driver_documents").select("id,driver_id,document_type,storage_path,review_status,uploaded_at").eq("driver_id",target.id);
  if(docError)return reply(500,{error:"تعذر فحص وثائق السائق؛ أوقفنا العملية."},origin);
  const audit=await admin.from("admin_audit_log").insert({admin_id:OWNER_ID,action:"driver_deletion_started",target_table:"auth.users",target_id:target.id}).select("id").single();
  if(audit.error||!audit.data)return reply(500,{error:"تعذر تسجيل الحذف؛ أوقفنا العملية."},origin);
  if(docs?.length){const {error}=await admin.from("driver_documents").delete().eq("driver_id",target.id);if(error)return reply(500,{error:"تعذر تجهيز الوثائق؛ لم يُحذف الحساب."},origin);}
  const {error:deleteError}=await admin.auth.admin.deleteUser(target.id);
  if(deleteError){if(docs?.length)await admin.from("driver_documents").insert(docs);await admin.from("admin_audit_log").update({action:"driver_deletion_failed"}).eq("id",audit.data.id);return reply(500,{error:"تعذر حذف أحد الحسابات؛ راجع سجل التدقيق."},origin);}
  if(docs?.length)await admin.storage.from("driver-documents").remove(docs.map((d:{storage_path:string})=>d.storage_path));
  await admin.from("admin_audit_log").update({action:"driver_deleted"}).eq("id",audit.data.id);deleted.push(target.id);
 }
 return reply(200,{success:true,message:body.action==="delete_all"?`تم حذف ${deleted.length} سائق يدوياً. بقي ${blocked.length} حساباً مرتبطاً ومحفوظاً.`:"تم حذف السائق المحدد يدوياً.",deletedCount:deleted.length,blockedCount:blocked.length},origin);
});
