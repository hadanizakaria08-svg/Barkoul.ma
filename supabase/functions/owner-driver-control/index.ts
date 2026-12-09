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
 if(body.action!=="delete"||confirmation!=="حذف السائق"||!body.userId||! /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.userId))
  return reply(400,{error:"عملية غير مدعومة أو تأكيد الحذف غير صحيح."},origin);
 const {data:target,error:targetError}=await admin.from("profiles").select("id").eq("id",body.userId).eq("role","driver").maybeSingle();
 if(targetError)return reply(500,{error:"تعذر التحقق من حساب السائق؛ أوقفنا العملية."},origin);
 if(!target)return reply(404,{error:"لم يتم العثور على حساب سائق."},origin);
 // Fail closed: preserve every operational, financial, identity, and review record.
 const checks=[["cargos","owner_id"],["cargos","driver_id"],["trips","driver_id"],["trips","owner_id"],["negotiations","proposer_id"],["commission_charges","payer_id"],["profile_role_requests","user_id"],["profile_role_requests","reviewed_by"],["trip_reviews","reviewer_id"],["trip_reviews","driver_id"]] as const;
 for(const [table,column] of checks){
  const {data,error}=await admin.from(table).select("*").eq(column,target.id).limit(1);
  if(error)return reply(500,{error:"تعذر فحص ارتباطات السائق؛ أوقفنا العملية دون أي حذف."},origin);
  if(data?.length)return reply(409,{error:"هذا الحساب مرتبط بسجلات تشغيلية أو مالية أو تقييمات؛ تم منع الحذف حفاظاً على البيانات."},origin);
 }
 const {data:docs,error:docError}=await admin.from("driver_documents").select("id").eq("driver_id",target.id).limit(1);
 if(docError)return reply(500,{error:"تعذر فحص وثائق السائق؛ أوقفنا العملية دون أي حذف."},origin);
 if(docs?.length)return reply(409,{error:"للسائق وثائق محفوظة؛ لن نحذف الحساب أو الوثائق تلقائياً. استخدم الأرشفة بعد مراجعة يدوية."},origin);
 const audit=await admin.from("admin_audit_log").insert({admin_id:OWNER_ID,action:"driver_deletion_started",target_table:"auth.users",target_id:target.id}).select("id").single();
 if(audit.error||!audit.data)return reply(500,{error:"تعذر تسجيل العملية؛ أوقفنا الحذف."},origin);
 // Revoke refreshable sessions before deletion. Existing JWTs may remain valid until expiry.
 const {error:revokeError}=await admin.auth.admin.signOut(target.id,"global");
 if(revokeError){await admin.from("admin_audit_log").update({action:"driver_deletion_blocked_session_revoke"}).eq("id",audit.data.id);return reply(500,{error:"تعذر إبطال جلسات السائق؛ لم يُحذف الحساب."},origin);}
 const {error:deleteError}=await admin.auth.admin.deleteUser(target.id);
 if(deleteError){await admin.from("admin_audit_log").update({action:"driver_deletion_failed"}).eq("id",audit.data.id);return reply(500,{error:"تعذر حذف الحساب؛ راجع سجل التدقيق."},origin);}
 await admin.from("admin_audit_log").update({action:"driver_deleted"}).eq("id",audit.data.id);
 return reply(200,{success:true,message:"تم حذف حساب السائق المحدد بعد فحص الارتباطات وإبطال جلساته."},origin);
});
