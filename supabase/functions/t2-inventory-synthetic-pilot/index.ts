// Source only; no deployment until remote ACL, recovery and session guard certified.
import {createClient} from "npm:@supabase/supabase-js@2.110.8";
import postgres from "npm:postgres@3.4.7";
import {createHandler} from "./handler.ts";
import {dbConfig,verifiedIdentity,PROJECT} from "./adapter.ts";
const enabled=Deno.env.get("T2_INVENTORY_SYNTHETIC_WRITE_ENABLED")==="true";
const list=(key:string)=>new Set((Deno.env.get(key)??"").split(",").map(x=>x.trim()).filter(Boolean));
const allowedActors=new Set([...list("T2_INVENTORY_SYNTHETIC_ADMIN_IDS")].map(x=>x.toLowerCase()));
const allowedOrigins=list("T2_INVENTORY_SYNTHETIC_QA_ORIGINS");
const url=Deno.env.get("SUPABASE_URL")??"";
const key=Deno.env.get("SUPABASE_ANON_KEY")??"";
const auth=url==="https://"+PROJECT+".supabase.co"&&key?createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}):null;
const cfg=dbConfig(Deno.env.get("T2_INVENTORY_SYNTHETIC_DB_URL")??"",(Deno.env.get("T2_INVENTORY_SYNTHETIC_DB_CA")??"").trim());
const sql=enabled&&cfg&&auth?postgres(cfg.url,{ssl:cfg.ssl,max:1,prepare:false,idle_timeout:5,connect_timeout:8}):null;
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
    const rows=await tx`SELECT t2_inventory_qa.execute_session_command(${identity.actor}::uuid,${identity.session}::uuid,${command.operation},${JSON.stringify(command.payload)}::jsonb,${command.request_key}::uuid) AS result`;
    if(rows[0]?.result?.ok!==true)throw new Error("A3_INVALID_RESULT");
    return true;
   });
  }catch(e){
   const m=(e as {message?:string;code?:string});
   if(m.code==="P0001"&&["A3_SESSION_DENIED","A3_PILOT_DISABLED","T2_INV_FORBIDDEN","A3_SEPARATION_REQUIRED"].includes(m.message??""))return false;
   throw new Error("A3_COMMAND_UNAVAILABLE");
  }
 }:null
}));
