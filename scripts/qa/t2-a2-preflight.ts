// Manual QA only; never bundled into the app. No credentials persisted or printed.
const PROJECT = "tvwjtuotawpamkgtiote";
if (Deno.env.get("T2_A2_QA_APPROVED") !== "true") throw Error("NO GO: QA not authorized");
const token=Deno.env.get("T2_A2_QA_JWT");
const key=Deno.env.get("T2_A2_QA_PUBLISHABLE_KEY");
if (!token || !key) throw Error("Missing QA credentials");
const result=await fetch("https://"+PROJECT+".supabase.co/functions/v1/t2-inventory-pilot",{
 method:"POST",headers:{Authorization:"Bearer "+token,apikey:key,"Content-Type":"application/json"},
 body:JSON.stringify({operation:"preflight"}),signal:AbortSignal.timeout(15000),redirect:"error",
});
const v=await result.json().catch(()=>null);
const pass=result.status===200 && v?.schema_present===true && v?.rls_forced===true &&
 v?.client_select_grants_denied===true && v?.command_present===false && v?.write_enabled===false;
console.log(JSON.stringify({status:result.status,pass,request_id:typeof v?.request_id==="string" && /^[0-9a-f-]{36}$/i.test(v.request_id)?v.request_id:null}));
if(!pass)Deno.exit(1);
