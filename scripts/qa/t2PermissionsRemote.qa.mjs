// DB-02-N - Real HTTP/JWT authorization gate for the deployed T2 Edge Function.
// Run with Node 22+ and approved QA credentials only; never commit env/secrets.
// npm script is intentionally separate from application deployment.
// SUPABASE_URL=https://<ref>.supabase.co SUPABASE_PUBLISHABLE_KEY=sb_publishable_... \
// T2_QA_ADMIN_EMAIL=... T2_QA_ADMIN_PASSWORD=... \
// T2_QA_DRIVER_EMAIL=... T2_QA_DRIVER_PASSWORD=... node scripts/qa/t2PermissionsRemote.qa.mjs
//
// Runs read-only probes only. It does NOT create Auth users or modify any T2 data.
import assert from "node:assert/strict";

const url=(process.env.SUPABASE_URL??"").replace(/\/$/,"");
const apiKey=process.env.SUPABASE_PUBLISHABLE_KEY??"";
assert.match(url,/^https:\/\/[a-z0-9-]+\.supabase\.co$/,"Require exact project URL");
assert.ok(apiKey.startsWith("sb_publishable_")||apiKey.length>50,"Missing publishable/anon key");
const endpoint=url+"/functions/v1/t2-permissions";
const bogus="00000000-0000-4000-8000-000000000001";
const probes=[];
async function call(token,body){
 const r=await fetch(endpoint,{method:"POST",headers:{
  "Content-Type":"application/json",apikey:apiKey,
  ...(token?{Authorization:"Bearer "+token}:{})
 },body:JSON.stringify(body)});
 const json=await r.json().catch(()=>({}));
 return {status:r.status,json};
}
async function login(email,password){
 const r=await fetch(url+"/auth/v1/token?grant_type=password",{
   method:"POST",headers:{"Content-Type":"application/json",apikey:apiKey},
   body:JSON.stringify({email,password})
 });
 const data=await r.json();
 if(!r.ok||typeof data.access_token!=="string"){
   throw new Error("QA login failed; verify test-account credentials and Auth status");
 }
 return data.access_token;
}
function check(name,condition){
 probes.push({name,passed:Boolean(condition)});
 assert.ok(condition,name);
}
const noJwt=await call("",{operation:"permission.check",payload:{load_id:bogus,action_code:"empty.record"}});
check("missing JWT denied",noJwt.status===401);
const badJwt=await call("invalid.token.value",{operation:"permission.check",payload:{load_id:bogus,action_code:"empty.record"}});
check("invalid JWT denied",badJwt.status===401);
for(const role of ["ADMIN","DRIVER"]){
 const email=process.env["T2_QA_"+role+"_EMAIL"];
 const pass=process.env["T2_QA_"+role+"_PASSWORD"];
 if(!email||!pass){ console.log(role+": QA credentials not set (skipped)");continue; }
 const jwt=await login(email,pass);
 const denied=await call(jwt,{operation:"permission.check",payload:{
   load_id:bogus,action_code:"departure.approve"}});
 check(role+" cannot act on unrelated load",denied.status===200&&denied.json.permitted===false);
 const preview=await call(jwt,{operation:"revoke.preview",payload:{
   grant_id:bogus,mode:"SUBTREE"}});
 if(role==="DRIVER"){
   check("driver cannot manage grants",preview.status===403&&preview.json.code==="T2_FORBIDDEN");
 }else{
   check("manager preview is scoped, not found",preview.status===404&&preview.json.code==="T2_NOT_FOUND");
 }
}
console.log(JSON.stringify({tests:probes.length,passed:probes.every(p=>p.passed),probes},null,2));
if(probes.length<6){
 console.error("INCOMPLETE: supply both authorized QA identities to certify real JWT role matrix.");
 process.exitCode=2;
}
