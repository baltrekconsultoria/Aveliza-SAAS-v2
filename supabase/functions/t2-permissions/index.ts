// DB-02-N: Aveliza T2 P06 private permissions gateway.
// Postgres is not exposed in PostgREST. Caller identity ALWAYS comes from
// Supabase Auth's /user endpoint, never client JSON, headers or JWT metadata.
// Database is accessed with server-only SUPABASE_DB_URL: RLS bypass is compensated
// by current DB authorization checks in every private function (see SQL migration).
import { createClient } from "npm:@supabase/supabase-js@2.110.8";
import postgres from "npm:postgres@3.4.7";

type RequestData={operation?:unknown;payload?:unknown;request_key?:unknown};
const MUTATIONS=new Set(["duty.assign","duty.revoke","grant","revoke","load.create_next"]);
const READS=new Set(["permission.check","revoke.preview"]);
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const ORIGINS=(Deno.env.get("AVELIZA_T2_QA_ORIGINS")??"http://localhost:3000")
  .split(",").map(s=>s.trim()).filter(Boolean);
const SUPABASE_URL=Deno.env.get("SUPABASE_URL")??"";
const ANON_KEY=Deno.env.get("SUPABASE_ANON_KEY")??"";
const DB_URL=Deno.env.get("SUPABASE_DB_URL")??"";
const sql=DB_URL?postgres(DB_URL,{max:1,prepare:false,idle_timeout:5,connect_timeout:8}):null;
const auth=SUPABASE_URL&&ANON_KEY?createClient(SUPABASE_URL,ANON_KEY,{
  auth:{persistSession:false,autoRefreshToken:false}
}):null;
function answer(body:Record<string,unknown>,status:number,cors:Record<string,string>={}){
  return new Response(JSON.stringify(body),{status,headers:{
    "Content-Type":"application/json; charset=utf-8",
    "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff",...cors
  }});
}
function normalizeError(message:string){
  if(!message.startsWith("T2_"))return {status:500,code:"INTERNAL_ERROR"};
  if(message.includes("FORBIDDEN")||message.includes("NO_CREATE_PERMISSION"))
    return {status:403,code:message};
  if(message.includes("NOT_FOUND"))return {status:404,code:message};
  if(message.includes("BAD_REQUEST")||message.includes("INVALID_")||
     message.includes("REASON_REQUIRED")||message.includes("CONFIRMATION_REQUIRED"))
    return {status:400,code:message};
  return {status:409,code:message};
}
Deno.serve(async request=>{
  const requestId=crypto.randomUUID();
  const origin=request.headers.get("Origin");
  const cors:Record<string,string>={};
  if(origin && ORIGINS.includes(origin)){
    cors["Access-Control-Allow-Origin"]=origin;
    cors["Access-Control-Allow-Methods"]="POST, OPTIONS";
    cors["Access-Control-Allow-Headers"]="authorization, apikey, content-type, x-client-info";
    cors["Vary"]="Origin";
  }
  if(request.method==="OPTIONS"){
    return origin&&!ORIGINS.includes(origin)
      ?answer({ok:false,code:"ORIGIN_NOT_ALLOWED"},403)
      :new Response(null,{status:204,headers:cors});
  }
  if(origin&&!ORIGINS.includes(origin))
    return answer({ok:false,code:"ORIGIN_NOT_ALLOWED"},403);
  if(request.method!=="POST")return answer({ok:false,code:"METHOD_NOT_ALLOWED"},405,cors);
  const authorization=request.headers.get("Authorization")??"";
  if(!/^Bearer [^ ]+$/.test(authorization))
    return answer({ok:false,code:"UNAUTHORIZED"},401,cors);
  const token=authorization.slice(7);
  if(!auth||!sql)return answer({ok:false,code:"SERVER_NOT_CONFIGURED"},503,cors);
  // getUser authenticates against the project's actual Auth service.
  const {data,error:authError}=await auth.auth.getUser(token);
  if(authError||!data.user||!UUID.test(data.user.id))
    return answer({ok:false,code:"UNAUTHORIZED"},401,cors);
  const len=Number(request.headers.get("content-length")??"0");
  if(len>8192)return answer({ok:false,code:"PAYLOAD_TOO_LARGE"},413,cors);
  let raw:string;
  try{raw=await request.text();}catch{return answer({ok:false,code:"BAD_JSON"},400,cors);}
  if(raw.length>8192)return answer({ok:false,code:"PAYLOAD_TOO_LARGE"},413,cors);
  let parsed:RequestData;
  try{parsed=JSON.parse(raw) as RequestData;}catch{return answer({ok:false,code:"BAD_JSON"},400,cors);}
  if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))
    return answer({ok:false,code:"BAD_JSON"},400,cors);
  const operation=parsed.operation;
  const payload=parsed.payload;
  if(typeof operation!=="string"||(!MUTATIONS.has(operation)&&!READS.has(operation))||
    !payload||typeof payload!=="object"||Array.isArray(payload))
    return answer({ok:false,code:"BAD_OPERATION"},400,cors);
  try{
    if(operation==="permission.check"){
      const load=(payload as Record<string,unknown>).load_id;
      const action=(payload as Record<string,unknown>).action_code;
      if(typeof load!=="string"||!UUID.test(load)||typeof action!=="string"||
        !["transfer.record","empty.record","return.release","departure.approve","load.create_next"].includes(action))
        return answer({ok:false,code:"BAD_OPERATION"},400,cors);
      const rows=await sql`SELECT t2.private_permission_allowed(
        ${data.user.id}::uuid,${load}::uuid,${action}::text) AS permitted`;
      return answer({ok:true,permitted:rows[0]?.permitted===true,request_id:requestId},200,cors);
    }
    if(operation==="revoke.preview"){
      const grant=(payload as Record<string,unknown>).grant_id;
      const mode=(payload as Record<string,unknown>).mode;
      if(typeof grant!=="string"||!UUID.test(grant)||!(mode==="LOAD_ONLY"||mode==="SUBTREE"))
        return answer({ok:false,code:"BAD_OPERATION"},400,cors);
      const rows=await sql`SELECT t2.private_revoke_preview(
        ${data.user.id}::uuid,${grant}::uuid,${mode}::text) AS result`;
      return answer({ok:true,result:rows[0]?.result??null,request_id:requestId},200,cors);
    }
    if(operation==="revoke"){
      // Scope must be chosen explicitly; never interpret null as LOAD_ONLY.
      // PostgreSQL repeats this check as defense in depth.
      const grant=(payload as Record<string,unknown>).grant_id;
      const mode=(payload as Record<string,unknown>).mode;
      const expectedCount=(payload as Record<string,unknown>).expected_count;
      const reason=(payload as Record<string,unknown>).reason;
      if(typeof grant!=="string"||!UUID.test(grant)||
        !(mode==="LOAD_ONLY"||mode==="SUBTREE")||
        typeof expectedCount!=="number"||!Number.isSafeInteger(expectedCount)||expectedCount<1||
        typeof reason!=="string"||!reason.trim()||reason.length>500)
        return answer({ok:false,code:"BAD_OPERATION"},400,cors);
    }
    if(typeof parsed.request_key!=="string"||!UUID.test(parsed.request_key))
      return answer({ok:false,code:"REQUEST_KEY_REQUIRED"},400,cors);
    // ONE prepared SQL call, ONE Postgres transaction per mutation.
    // Bind JSON.stringify(payload) as text; PostgreSQL parses it exactly once as jsonb.
    // A JS string bound directly as ::jsonb would be JSON-serialized a second time.
    const rows=await sql`SELECT t2.private_permission_command(
      ${data.user.id}::uuid,${operation}::text,
      ${JSON.stringify(payload)}::text::jsonb,${parsed.request_key}::uuid) AS result`;
    return answer({ok:true,result:rows[0]?.result??null,request_id:requestId},200,cors);
  }catch(e){
    // Never log payloads, tokens, profile identifiers or raw SQL.
    const err=e as {message?:string;code?:string};
    const mapped=normalizeError(err.message??"");
    console.error("t2_permissions_failed",requestId,err.code??"unknown",mapped.code);
    return answer({ok:false,code:mapped.code,request_id:requestId},mapped.status,cors);
  }
});