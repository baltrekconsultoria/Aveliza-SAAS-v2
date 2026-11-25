import {dbConfig,configDiagnostics,verifiedIdentity,HOST,PROJECT} from "./adapter.ts";
import {createHandler} from "./handler.ts";
function eq(a:unknown,b:unknown){if(a!==b)throw new Error("Expected "+String(b)+" got "+String(a));}
const actor="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",session="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const claims={sub:actor,session_id:session,iss:"https://"+PROJECT+".supabase.co/auth/v1",aud:"authenticated",role:"authenticated",exp:200};
const user={id:actor};
Deno.test("verified identity",()=>eq(verifiedIdentity(user,claims,100)?.session,session));
for(const [name,patch] of Object.entries({expired:{exp:100},wrongSubject:{sub:session},wrongIssuer:{iss:"https://other"},wrongRole:{role:"service_role"},wrongAudience:{aud:"anon"},missingSession:{session_id:undefined}}))Deno.test(name,()=>eq(verifiedIdentity(user,{...claims,...patch},100),null));
Deno.test("anonymous denied",()=>eq(verifiedIdentity({...user,is_anonymous:true},claims,100),null));
const uri="postgresql://aveliza_t2_pilot_rw."+PROJECT+":fixture@"+HOST+":5432/postgres?sslmode=verify-full";
const ca="-----BEGIN CERTIFICATE-----\nfixture\n-----END CERTIFICATE-----";
Deno.test("TLS config pins role and hostname",()=>{eq(dbConfig(uri,ca)?.ssl.rejectUnauthorized,true);eq(dbConfig(uri,ca)?.ssl.servername,HOST);});
for(const [name,value] of Object.entries({wrongHost:uri.replace(HOST,"other.example"),wrongRole:uri.replace("aveliza_t2_pilot_rw","postgres"),wrongPort:uri.replace(":5432",":6543"),weakTLS:uri.replace("verify-full","require"),extraOption:uri+"&sslmode=disable"}))Deno.test(name,()=>eq(dbConfig(value,ca),null));
Deno.test("missing CA",()=>eq(dbConfig(uri,""),null));
const origin="https://qa.example";
const command={operation:"ARRIVAL",request_key:session,payload:{}};
function req(body:unknown=command,headers:Record<string,string>={}){return new Request("https://edge.example",{method:"POST",headers:{Origin:origin,Authorization:"Bearer fixture","Content-Type":"application/json",...headers},body:JSON.stringify(body)});}
const deps={enabled:true,allowedActors:new Set([actor]),allowedOrigins:new Set([origin]),authenticate:async(_jwt:string)=>({actor,session}),execute:async(_identity:{actor:string;session:string},_command:unknown)=>true};
Deno.test("flag off",async()=>eq((await createHandler({...deps,enabled:false})(req())).status,404));
Deno.test("origin denied",async()=>eq((await createHandler(deps)(req(command,{Origin:"https://other"}))).status,403));
Deno.test("missing bearer",async()=>eq((await createHandler(deps)(req(command,{Authorization:""}))).status,401));
Deno.test("invalid JWT",async()=>eq((await createHandler({...deps,authenticate:async()=>null})(req())).status,401));
Deno.test("outside allowlist",async()=>eq((await createHandler({...deps,allowedActors:new Set([session])})(req())).status,403));
Deno.test("spoofed actor",async()=>eq((await createHandler(deps)(req({...command,actor:session}))).status,400));
Deno.test("unknown operation",async()=>eq((await createHandler(deps)(req({...command,operation:"DROP"}))).status,400));
Deno.test("oversized payload",async()=>eq((await createHandler(deps)(req({...command,payload:{x:"a".repeat(17000)}}))).status,413));
Deno.test("SQL denied",async()=>eq((await createHandler({...deps,execute:async()=>false})(req())).status,403));
Deno.test("SQL error sanitized",async()=>{const r=await createHandler({...deps,execute:async()=>{throw new Error("private");}})(req());eq(r.status,503);eq((await r.text()).includes("private"),false);});
Deno.test("authorized command",async()=>eq((await createHandler(deps)(req())).status,200));

import {signTrainingCommand} from "./assertion.ts";
Deno.test("HMAC binds operation and payload",async()=>{const args=["ab".repeat(32),actor,session,"ARRIVAL","{}",session,100000] as const;const signed=await signTrainingCommand(...args);eq(signed.expiry,120);eq(signed.signature.length,64);eq(signed.signature===(await signTrainingCommand(...args)).signature,true);eq(signed.signature===(await signTrainingCommand(args[0],actor,session,"READ","{}",session,100000)).signature,false);});
Deno.test("authenticated snapshot projection",async()=>{const r=await createHandler({...deps,execute:async()=>({snapshot:{buckets:[]}})})(req({...command,operation:"READ"}));eq(r.status,200);const b=await r.json();eq(b.code,"SYNTHETIC_READ_OK");eq(Array.isArray(b.snapshot.buckets),true);});

Deno.test("config diagnostics identify exact failure without leaking values",()=>{
 const good=configDiagnostics(uri,ca);eq(Object.values(good).every(v=>v===true),true);
 const bad=configDiagnostics(uri.replace(HOST,"private.invalid"),ca.replaceAll("\n","\\n"));
 eq(bad.hostOk,false);eq(bad.caHasLineBreak,false);eq(bad.adapterReady,false);
 eq(Object.values(bad).every(v=>typeof v==="boolean"),true);
 const serialized=JSON.stringify(bad);
 for(const secret of ["fixture","private.invalid","BEGIN CERTIFICATE","postgresql://"])eq(serialized.includes(secret),false);
 const missing=configDiagnostics("","");eq(missing.urlParsed,false);eq(missing.adapterReady,false);
});
