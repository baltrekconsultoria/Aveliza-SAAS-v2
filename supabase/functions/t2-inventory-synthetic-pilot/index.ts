// Source only; no deployment until remote ACL, recovery and session guard certified.
import {createClient} from "npm:@supabase/supabase-js@2.110.8";
import postgres from "npm:postgres@3.4.7";
import {signTrainingCommand} from "./assertion.ts";
import {createHandler} from "./handler.ts";
import {dbConfig,configDiagnostics,verifiedIdentity,PROJECT} from "./adapter.ts";
const enabled=Deno.env.get("T2_INVENTORY_SYNTHETIC_WRITE_ENABLED")==="true";
const list=(key:string)=>new Set((Deno.env.get(key)??"").split(",").map(x=>x.trim()).filter(Boolean));
const allowedActors=new Set([...list("T2_INVENTORY_SYNTHETIC_ADMIN_IDS")].map(x=>x.toLowerCase()));
const allowedOrigins=list("T2_INVENTORY_SYNTHETIC_QA_ORIGINS");
const url=Deno.env.get("SUPABASE_URL")??"";
const key=Deno.env.get("SUPABASE_ANON_KEY")??"";
const auth=url==="https://"+PROJECT+".supabase.co"&&key?createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}):null;
const dbUrl=Deno.env.get("T2_INVENTORY_SYNTHETIC_DB_URL")??"";
const dbCa=(Deno.env.get("T2_INVENTORY_SYNTHETIC_DB_CA")??"").trim();
const cfg=dbConfig(dbUrl,dbCa);
const assertionKey=Deno.env.get("T2_INVENTORY_SYNTHETIC_ASSERTION_KEY")??"";
const sql=enabled&&cfg&&auth&&/^[0-9a-f]{64}$/.test(assertionKey)?postgres(cfg.url,{ssl:cfg.ssl,max:1,prepare:false,idle_timeout:5,connect_timeout:8}):null;
// Boot-only diagnostics remain available with the write flag OFF. No secrets or identity values.
console.info("A3_CONFIG_CHECK "+JSON.stringify({
 enabled,authUrlOk:url==="https://"+PROJECT+".supabase.co",authKeyPresent:!!key,
 authReady:auth!==null,actorsConfigured:allowedActors.size>0,originsConfigured:allowedOrigins.size>0,
 assertionFormatOk:/^[0-9a-f]{64}$/.test(assertionKey),...configDiagnostics(dbUrl,dbCa)
}));
Deno.serve(createHandler({enabled,allowedActors,allowedOrigins,
 authenticate:async jwt=>{
  if(!auth)return null;
  const {data,error}=await auth.auth.getUser(jwt);
  if(error&&(!error.status||error.status>=500))throw new Error("AUTH_UNAVAILABLE");
  if(error||!data.user)return null;
  const verified=await auth.auth.getClaims(jwt);
  if(verified.error||!verified.data?.claims)return null;
  return verifiedIdentity(data.user,verified.data.claims);
 },
 execute:sql?async(identity,command)=>{
  try{
   return await sql.begin(async tx=>{
    await tx`SET LOCAL statement_timeout='5s'`;
    await tx`SET LOCAL lock_timeout='2s'`;
    const role=await tx`SELECT current_user='aveliza_t2_pilot_rw' AND session_user=current_user AS ok`;
    if(role[0]?.ok!==true)throw new Error("A3_ROLE_MISMATCH");
    const body=JSON.stringify(command.payload);
    const signed=await signTrainingCommand(assertionKey,identity.actor,identity.session,command.operation,body,command.request_key);
    const rows=await tx`SELECT t2_inventory_qa.execute_training_command(${identity.actor}::uuid,${identity.session}::uuid,${command.operation},${body}::text,${command.request_key}::uuid,${signed.expiry}::bigint,${signed.signature}) AS result`;
    if(rows[0]?.result?.ok!==true)throw new Error("A3_INVALID_RESULT");
    if(command.operation==="READ"){const snapshot=rows[0]?.result?.snapshot;if(!snapshot||typeof snapshot!=="object"||Array.isArray(snapshot))throw new Error("A3_INVALID_SNAPSHOT");return {snapshot};}
    return true;
   });
  }catch(e){
   const m=(e as {message?:string;code?:string});
   if(m.code==="P0001"&&["A3_SESSION_DENIED","A3_PILOT_DISABLED","T2_INV_FORBIDDEN","A3_SEPARATION_REQUIRED"].includes(m.message??""))return false;
   throw new Error("A3_COMMAND_UNAVAILABLE");
  }
 }:null
}));
