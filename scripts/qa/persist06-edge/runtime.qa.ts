import {preparePersist06EdgeRuntime,preparePersist06ReadOnlyRuntime} from "../../../supabase/functions/_shared/persist06EdgeRuntime.review.ts";
import {maskWriteCapabilities} from "../../../docs/persist06/persist06HostedAuth.ts";
function equal(a:unknown,b:unknown){if(JSON.stringify(a)!==JSON.stringify(b))throw Error("P06_ASSERT");}
async function denied(fn:()=>Promise<unknown>){let failed=false;try{await fn();}catch{failed=true;}if(!failed)throw Error("P06_EXPECT_DENIED");}
const root="https://qa.example.invalid/functions/v1/persist06-qa";
Deno.test("default disabled reads flags only",async()=>{
 const accessed:string[]=[];
 const handler=await preparePersist06EdgeRuntime(name=>{accessed.push(name);return undefined;});
 equal(accessed,["P06_QA_READ_ENABLED","P06_QA_WRITE_ENABLED"]);
 const res=await handler(new Request(root+"/write",{method:"POST"}));equal(res.status,404);equal((await res.json()).code,"PILOT_DISABLED");
});
Deno.test("reject invalid flags, write-only, wrong project and missing config",async()=>{
 for(const env of [{P06_QA_READ_ENABLED:"true"},{P06_QA_WRITE_ENABLED:"1"},{P06_QA_READ_ENABLED:"1",P06_QA_PROJECT_URL:"https://wrong.invalid"},{P06_QA_READ_ENABLED:"1",P06_QA_PROJECT_URL:"https://tvwjtuotawpamkgtiote.supabase.co"}])await denied(()=>preparePersist06EdgeRuntime(name=>(env as Record<string,string>)[name]));
});
Deno.test("enabled review builds real clients without connecting on origin or path denial",async()=>{
 // CI may read optional driver defaults, never credentials or open a connection.
 for(const name of ["PGPASSWORD","PGUSER","SUPABASE_DB_URL","P06_QA_RO_DB_URL","P06_QA_RW_HMAC_HEX"]){
  if((await Deno.permissions.query({name:"env",variable:name})).state==="granted")throw Error("P06_SECRET_ENV_PERMISSION");
 }
 if((await Deno.permissions.query({name:"net"})).state==="granted")throw Error("P06_NETWORK_PERMISSION");
 for(const name of ["PGMAX_LIFETIME","PGMAX_PIPELINE","PGBACKOFF","PGKEEP_ALIVE","PGDEBUG","PGFETCH_TYPES","PGPUBLICATIONS","PGTARGET_SESSION_ATTRS","PGAPPNAME","PGTARGETSESSIONATTRS"])equal(Deno.env.get(name),undefined);
 const env:Record<string,string>={P06_QA_READ_ENABLED:"1",P06_QA_WRITE_ENABLED:"0",P06_QA_PROJECT_URL:"https://tvwjtuotawpamkgtiote.supabase.co",P06_QA_ORIGINS:"https://qa.example.invalid",P06_QA_RO_DB_URL:"postgresql://aveliza_p06_cloud_ro.tvwjtuotawpamkgtiote:fixture@aws-1-us-west-2.pooler.supabase.com:5432/postgres?sslmode=verify-full",P06_QA_DB_CA_PEM:"-----BEGIN CERTIFICATE-----\nZmFrZQ==\n-----END CERTIFICATE-----",P06_QA_RO_HMAC_HEX:"ab".repeat(32),P06_QA_PUBLISHABLE_KEY:"sb_publishable_fixture"};
 const handler=await preparePersist06EdgeRuntime(name=>env[name]);
 equal((await handler(new Request(root+"/read",{method:"POST",headers:{origin:"https://wrong.invalid"}}))).status,403);
 equal((await handler(new Request(root+"/read?bad=1"))).status,404);
 equal((await handler(new Request(root+"/unknown"))).status,404);
 equal((await handler(new Request(root+"/write",{method:"POST",headers:{origin:"https://qa.example.invalid"}}))).status,404);
 equal((await handler(new Request(root+"/read",{method:"OPTIONS",headers:{origin:"https://qa.example.invalid"}}))).status,204);
});
Deno.test("HTTP OFF masks capabilities, evidence, destinations",()=>{
 equal(maskWriteCapabilities("DISPATCH",{can_assign:true,can_cancel:true}),{can_assign:false,can_cancel:false});
 equal(maskWriteCapabilities("RECEPTION",{permissions:{record:true},evidence:["id"]}),{permissions:{correct:false,record:false,close:false,receive:false},evidence:[]});
 equal(maskWriteCapabilities("REPARTO",{permissions:{accept:true},recipients:["id"],evidence:["id"],handoffs:[{id:"h",destination:{id:"b"}}]}),{permissions:{arrive:false,deliver:false,return:false,handoff:false,relocate:false,accept:false},recipients:[],evidence:[],handoffs:[{id:"h",destination:null}]});
});

Deno.test("RO release ignores write flag and never reads write credentials",async()=>{
 const seen:string[]=[];
 const env:Record<string,string>={P06_QA_READ_ENABLED:"1",P06_QA_WRITE_ENABLED:"1",P06_QA_PROJECT_URL:"https://tvwjtuotawpamkgtiote.supabase.co",P06_QA_ORIGINS:"https://qa.example.invalid",P06_QA_RO_DB_URL:"postgresql://aveliza_p06_cloud_ro.tvwjtuotawpamkgtiote:fixture@aws-1-us-west-2.pooler.supabase.com:5432/postgres?sslmode=verify-full",P06_QA_DB_CA_PEM:"-----BEGIN CERTIFICATE-----\nZmFrZQ==\n-----END CERTIFICATE-----",P06_QA_RO_HMAC_HEX:"ab".repeat(32),P06_QA_PUBLISHABLE_KEY:"sb_publishable_fixture"};
 const handler=await preparePersist06ReadOnlyRuntime(name=>{seen.push(name);return env[name];});
 equal(seen.some(n=>n==="P06_QA_WRITE_ENABLED"||n.startsWith("P06_QA_RW_")),false);
 for(const path of [root+"/write","https://qa.example.invalid/persist06-qa/write"])equal((await handler(new Request(path,{method:"POST",headers:{origin:"https://qa.example.invalid"}}))).status,404);
 equal((await handler(new Request(root+"/read",{method:"POST",headers:{origin:"https://qa.example.invalid"}}))).status,401);
 equal((await handler(new Request(root+"/read",{method:"OPTIONS",headers:{origin:"https://qa.example.invalid"}}))).status,204);
 const off=await preparePersist06ReadOnlyRuntime(name=>name==="P06_QA_READ_ENABLED"?"0":"1");
 equal((await off(new Request(root+"/read",{method:"POST"}))).status,404);
});
