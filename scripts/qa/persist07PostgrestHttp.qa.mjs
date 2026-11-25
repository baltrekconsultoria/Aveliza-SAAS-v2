// Signed HTTP RPC over real PostgREST, isolated GitHub Actions PostgreSQL only.
// This is NOT a hosted Supabase Auth session or a production Data API test.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHmac,randomBytes} from "node:crypto";
import {setTimeout as sleep} from "node:timers/promises";
if(process.env.GITHUB_ACTIONS!=="true"||process.env.PGHOST!=="127.0.0.1"||process.env.PGPORT!=="5432"||
 process.env.PGDATABASE!=="aveliza_persist06_disposable"||process.env.SUPABASE_DB_URL||process.env.DATABASE_URL)
 throw Error("P07_HTTP_WRONG_ENVIRONMENT");
const q=x=>"'"+String(x).replaceAll("'","''")+"'",vals=(...v)=>v.map(q).join(",");
const sql=s=>execFileSync("psql",["-X","-v","ON_ERROR_STOP=1","-Atq","-c",s],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
assert.equal(sql("select current_database()"),"aveliza_persist06_disposable");
assert.equal(sql("select rolcanlogin from pg_roles where rolname='authenticator'"),"f");
const u=n=>"b0715000-0000-4000-8000-"+String(n).padStart(12,"0");
const old=n=>"b0714000-0000-4000-8000-"+String(n).padStart(12,"0");
const admin=old(1),driver=old(2),other=old(3),fleet=old(9),sa=u(1),so=u(2),load=u(3),bucket=u(4),demand=u(5),assignment=u(6),reservation=u(7),key=u(8);
const G="persist06_cloud_gate",N="persist06_cloud_inventory",O="persist06_cloud_ops";
const jwtSecret=randomBytes(32).toString("hex"),localPassword=randomBytes(32).toString("hex");
const name="p07-http-"+randomBytes(6).toString("hex"),base="http://127.0.0.1:33117";
const encode=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt=(a,s,overrides={},secret=jwtSecret)=>{
 const h=encode({alg:"HS256",typ:"JWT"}),p=encode({sub:a,session_id:s,role:"authenticated",aud:"authenticated",is_anonymous:false,exp:Math.floor(Date.now()/1000)+300,...overrides});
 return h+"."+p+"."+createHmac("sha256",secret).update(h+"."+p).digest("base64url");
};
const post=async(fn,p,token,headers={})=>{
 const r=await fetch(base+"/rpc/"+fn,{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{}),...headers},body:JSON.stringify(p),signal:AbortSignal.timeout(8000)});
 return {status:r.status,body:await r.json()};
};
const ok=(r)=>{assert.equal(r.status,200,JSON.stringify(r.body));return r.body;};
const denied=r=>assert.ok(r.status>=400&&r.status<500,"expected denial, got "+r.status);
const ac=jwt(admin,sa),oc=jwt(other,so),readBody={op:"SNAPSHOT",p:{load_id:load},k:key};
const read=token=>post("p07_review_dispatch_read",readBody,token);
const payload={load_id:load,assignment_id:assignment,reservation_id:reservation,expected_load_version:0,capacity_revision:"P07-HTTP",lines:[{demand_id:demand,bucket_id:bucket,quantity:3,expected_demand_version:0,expected_bucket_version:0,source_revision:"P07-HTTP-R1"}]};
const write=token=>post("p07_review_dispatch_write",{op:"ASSIGN",p:payload,k:key},token);
try{
 sql("insert into auth.sessions(id,user_id,not_after) values("+vals(sa,admin)+",null),("+vals(so,other)+",null); insert into t2.loads(id,fleet_unit_id,assigned_driver_profile_id,created_by) values("+vals(load,fleet,driver,admin)+"); insert into "+N+".loads(id,fleet_unit_id,assigned_driver_profile_id) values("+vals(load,fleet,driver)+"); insert into "+O+".loads(id,capacity_jabas,capacity_revision) values("+q(load)+",4,'P07-HTTP'); insert into "+O+".grants(actor,load_id,operation) values("+vals(admin,load,"READ")+"),("+vals(admin,load,"ASSIGN")+"); insert into "+N+".inventory_buckets(id,scope_id,location_id,zone,lot_ref,product_ref,unit,physical_qty) values("+vals(bucket,"SYNTHETIC_QA","P07-HTTP","STOCK","P07-HTTP-LOT","QA-P","JABAS")+",4); insert into "+N+".inventory_demands(id,external_order_id,external_line_id,product_ref,unit,pending_qty) values("+vals(demand,"P07-HTTP-O","L1","QA-P","JABAS")+",4); insert into "+O+".demand_sources values("+vals(demand,"P07-HTTP-R1")+"); insert into "+O+".dispatch_offers values("+vals(load,demand,bucket)+")");
 // Match the actual hosted auth.uid() definition: modern PostgREST sets
 // request.jwt.claims, not the legacy per-claim GUC used by earlier fixtures.
 const uidBody="select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'))::uuid";
 sql("create or replace function auth.uid() returns uuid language sql stable as "+q(uidBody));
 // Check modern JWT claims and legacy sub resolution before starting HTTP.
 assert.equal(sql("begin; set local \"request.jwt.claims\" to "+q(JSON.stringify({sub:admin}))+"; select auth.uid(); rollback;"),admin);
 assert.equal(sql("begin; set local \"request.jwt.claim.sub\" to "+q(driver)+"; select auth.uid(); rollback;"),driver);
 // Temporary local PostgREST login, NOT a P06 login or a hosted credential.
 sql("alter role authenticator login password "+q(localPassword));
 execFileSync("docker",["run","--rm","-d","--network","host","--name",name,
 "-e","PGRST_DB_URI=postgresql://authenticator:"+localPassword+"@127.0.0.1:5432/aveliza_persist06_disposable",
 "-e","PGRST_DB_SCHEMAS=public","-e","PGRST_DB_ANON_ROLE=anon","-e","PGRST_JWT_SECRET="+jwtSecret,"-e","PGRST_JWT_AUD=authenticated",
 "-e","PGRST_SERVER_HOST=127.0.0.1","-e","PGRST_SERVER_PORT=33117","-e","PGRST_LOG_LEVEL=error",
 "postgrest/postgrest:v14.18"],{stdio:["ignore","pipe","pipe"]});
 let ready=false;
 for(let i=0;i<60;i++){
  try{const r=await read(ac);if(r.status>=400&&r.status<500){ready=true;break;}}catch{}
  await sleep(500);
 }
 assert.equal(ready,true,"PostgREST did not reach expected gate-off response");
 denied(await read(ac));
 sql("update "+G+".control set enabled=true,expires_at=clock_timestamp()+interval '10 minutes'");
 const snapshot=ok(await read(ac));assert.equal(snapshot.capacity,4);assert.equal(snapshot.used,0);assert.equal(snapshot.can_assign,false);
 denied(await read(undefined));denied(await read(jwt(admin,sa,{},randomBytes(32).toString("hex"))));
 denied(await read(jwt(admin,sa,{exp:0})));denied(await read(jwt(admin,so)));denied(await read(oc));
 denied(await post("live_load",{a:admin,l:load,driver_required:false},ac,{"Content-Profile":"persist07_identity_review"}));
 denied(await write(ac));
 sql("update "+G+".write_control set enabled=true,expires_at=clock_timestamp()+interval '10 minutes'");
 assert.equal(ok(await read(ac)).can_assign,true);
 denied(await write(oc));denied(await write(jwt(other,so,{user_metadata:{role:"administrator"}})));
 assert.equal(ok(await write(ac)).ok,true);
 assert.equal(ok(await write(ac)).replayed,true);
 assert.equal(ok(await read(ac)).used,3);
 assert.equal(ok(await post("p07_review_dispatch_read",{op:"READ",p:{},k:key},ac)).request_key,key);
 assert.equal(sql("select count(*) from "+O+".receipts where request_key="+q(key)),"1");
 assert.equal(sql("select reserved_qty from "+N+".inventory_buckets where id="+q(bucket)),"3");
 sql("delete from auth.sessions where id="+q(sa));
 denied(await read(ac));denied(await write(ac));
 assert.equal(sql("select count(*) from "+O+".receipts where request_key="+q(key)),"1");
 console.log("P07_POSTGREST_HTTP_PASS: signed local JWT, actual HTTP RPC, RO/RW transaction modes, receipt/replay, bad signature/session denial, no hosted connection");
}finally{
 try{execFileSync("docker",["rm","-f",name],{stdio:"ignore"});}catch{}
 sql("alter role authenticator nologin password null; update "+G+".write_control set enabled=false,expires_at=clock_timestamp(); update "+G+".control set enabled=false,expires_at=clock_timestamp(); delete from auth.sessions where id in ("+vals(sa,so)+")");
}
