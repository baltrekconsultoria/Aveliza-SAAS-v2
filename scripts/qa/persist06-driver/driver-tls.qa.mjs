import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHmac,randomBytes} from "node:crypto";
import {readFileSync} from "node:fs";
import postgres from "postgres";
import {exerciseCloudMounted} from "./cloud-mounted.qa.tsx";
import {bindDriverTransaction} from "../../../docs/persist06/persist06DriverTransaction.ts";
import {createHostedSqlPort} from "../../../docs/persist06/persist06HostedSqlPort.ts";
import {createHostedWriteSqlPort} from "../../../docs/persist06/persist06HostedWriteSqlPort.ts";
import {createHostedReadReview,createHostedWriteReview,createHostedAuthVerifier} from "../../../docs/persist06/persist06HostedAuth.ts";
if(process.env.PGHOST!=="127.0.0.1"||process.env.PGDATABASE!=="aveliza_persist06_disposable"||process.env.SUPABASE_DB_URL||process.env.DATABASE_URL||!process.env.P06_CI_TLS_DIR)throw Error("WRONG_DATABASE");
const q=v=>"'"+String(v).replaceAll("'","''")+"'",vals=(...v)=>v.map(q).join(",");
const adminSql=s=>execFileSync("psql",["-X","-v","ON_ERROR_STOP=1","-Atq","-c",s],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
const G="persist06_cloud_gate",N="persist06_cloud_inventory",O="persist06_cloud_ops",RO="aveliza_p06_cloud_ro",RW="aveliza_p06_cloud_rw";
const id=n=>"9a000000-0000-4000-8000-"+String(n).padStart(12,"0");
const actor=id(1),session=id(2),load=id(3),bucket=id(4),demand=id(5),assignment=id(6),reservation=id(7),requestKey=id(8);
const principal="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const roPassword=randomBytes(24).toString("hex"),rwPassword=randomBytes(24).toString("hex"),roKey=randomBytes(32),rwKey=randomBytes(32);
const ca=readFileSync(process.env.P06_CI_TLS_DIR+"/ca.pem","utf8"),wrongCa=readFileSync(process.env.P06_CI_TLS_DIR+"/wrong.pem","utf8");
const clients=[];
const connect=(username,password,trust=ca,servername="localhost")=>{
 const c=postgres({host:"127.0.0.1",port:5432,database:"aveliza_persist06_disposable",username,password,ssl:{ca:trust,rejectUnauthorized:true,servername},prepare:false,max:1,connect_timeout:8,idle_timeout:5});
 clients.push(c);return c;
};
const tx=(client,mode)=>bindDriverTransaction(async(m,fn)=>await client.begin(m,async sql=>await fn(async(statement,parameters)=>await sql.unsafe(statement,[...parameters]))),mode);
const issuer="https://tvwjtuotawpamkgtiote.supabase.co/auth/v1",origin="https://avelizafase2.netlify.app";
const encode=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
const token=encode({alg:"HS256"})+"."+encode({sub:actor,session_id:session,iss:issuer,aud:"authenticated",role:"authenticated",is_anonymous:false,exp:Math.floor(Date.now()/1000)+180})+".fixture";
const authenticate=createHostedAuthVerifier(async t=>{assert.equal(t,token);return {data:{user:{id:actor,is_anonymous:false}},error:null};});
const common={enabled:true,issuer,origins:new Set([origin]),authenticate};
const payload={load_id:load,assignment_id:assignment,reservation_id:reservation,expected_load_version:0,capacity_revision:"CAP",lines:[{demand_id:demand,bucket_id:bucket,quantity:3,expected_demand_version:0,expected_bucket_version:0,source_revision:"R1"}]};
const http=(operation,p)=>new Request("https://edge.example.invalid/p06",{method:"POST",headers:{origin,authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({module:"DISPATCH",operation,request_key:requestKey,payload:p})});
const balance=()=>adminSql("select concat(physical_qty,':',reserved_qty,':',(select pending_qty from "+N+".inventory_demands where id="+q(demand)+"),':',(select count(*) from "+O+".receipts where request_key="+q(requestKey)+")) from "+N+".inventory_buckets where id="+q(bucket));
assert.equal(adminSql("select count(*) from "+G+".control where singleton and not enabled"),"1");
assert.equal(adminSql("select count(*) from "+G+".write_control where singleton and not enabled"),"1");
try{
 // Temporary LOGIN and synthetic data in disposable CI only; never on the managed project.
 adminSql("alter role "+RO+" login password "+q(roPassword)+"; alter role "+RW+" login password "+q(rwPassword));
 adminSql("insert into "+N+".loads(id) values("+q(load)+"); insert into "+O+".loads(id,capacity_jabas,capacity_revision) values("+q(load)+",10,'CAP'); insert into "+O+".grants(actor,load_id,operation) values("+vals(principal,load,"ASSIGN")+"),("+vals(principal,load,"READ")+"); insert into "+N+".inventory_buckets(id,scope_id,location_id,zone,lot_ref,product_ref,unit,physical_qty) values("+vals(bucket,"SYNTHETIC_QA","QA-TLS","STOCK","QA-TLS","QA-P","JABAS")+",10); insert into "+N+".inventory_demands(id,external_order_id,external_line_id,product_ref,unit,pending_qty) values("+vals(demand,"QA-TLS","L1","QA-P","JABAS")+",10); insert into "+O+".demand_sources values("+vals(demand,"R1")+"); insert into "+O+".dispatch_offers values("+vals(load,demand,bucket)+")");
 adminSql("insert into public.profiles(id,is_active,role) values("+q(actor)+",true,'administrator'); insert into auth.sessions(id,user_id,not_after) values("+vals(session,actor)+",null); insert into "+G+".actor_bindings(auth_actor,principal_id,expires_at) values("+vals(actor,principal)+",clock_timestamp()+interval '10 minutes'); insert into "+G+".admissions(actor,session_id,expires_at) values("+vals(actor,session)+",clock_timestamp()+interval '10 minutes'); insert into "+G+".write_admissions(actor,session_id,module,expires_at) values("+vals(actor,session,"DISPATCH")+",clock_timestamp()+interval '10 minutes'); insert into "+G+".signing_key values(true,decode("+q(roKey.toString("hex"))+",'hex')); insert into "+G+".write_signing_key values(true,decode("+q(rwKey.toString("hex"))+",'hex'))");
 const ro=connect(RO,roPassword),rw=connect(RW,rwPassword);
 for(const [client,role] of [[ro,RO],[rw,RW]]){
  const rows=await client`select current_user as effective,session_user as login,ssl,version from pg_stat_ssl where pid=pg_backend_pid()`;
  assert.equal(rows[0].effective,role);assert.equal(rows[0].login,role);assert.equal(rows[0].ssl,true);assert.match(rows[0].version,/^TLSv1\.[23]$/);
 }
 await assert.rejects(connect(RO,roPassword,wrongCa)`select 1`,e=>["UNABLE_TO_VERIFY_LEAF_SIGNATURE","SELF_SIGNED_CERT_IN_CHAIN","UNABLE_TO_GET_ISSUER_CERT_LOCALLY","CERT_SIGNATURE_FAILURE"].includes(e?.code));
 await assert.rejects(connect(RO,roPassword,ca,"invalid.p06.example")`select 1`,e=>e?.code==="ERR_TLS_CERT_ALTNAME_INVALID");
 await assert.rejects(connect(RO,rwPassword)`select 1`,e=>e?.code==="28P01");
 const roPort=createHostedSqlPort({enabled:true,transaction:tx(ro,"read only")});
 const rwPort=createHostedWriteSqlPort({enabled:true,transaction:tx(rw,"read write")});
 const reader=createHostedReadReview({...common,exposeWriteCapabilities:true,sign:async m=>createHmac("sha256",roKey).update(m).digest("hex"),invokeWithLiveSession:roPort});
 let lose=false;
 const writer=createHostedWriteReview({...common,sign:async m=>createHmac("sha256",rwKey).update(m).digest("hex"),invokeWithLiveSession:async a=>{const result=await rwPort(a);if(lose)throw Error("CI_ACK_LOST_AFTER_COMMIT");return result;}});
 assert.equal((await writer(http("ASSIGN",payload))).status,503);assert.equal(balance(),"10:0:10:0");
 adminSql("update "+G+".control set enabled=true,expires_at=clock_timestamp()+interval '10 minutes'");
 const snapshot=async(module="DISPATCH",context=load,handler=reader)=>{
  const field=module==="DISPATCH"?"load_id":module==="RECEPTION"?"lot_id":"route_id";
  const res=await handler(new Request("https://edge.example.invalid/p06",{method:"POST",headers:{origin,authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({module,operation:"SNAPSHOT",request_key:requestKey,payload:{[field]:context}})}));
  assert.equal(res.status,200);return (await res.json()).result;
 };
 assert.equal((await snapshot()).can_assign,false,"write switch OFF");
 adminSql("update "+G+".write_control set enabled=true,expires_at=clock_timestamp()+interval '10 minutes'");
 assert.equal((await snapshot()).can_assign,true);
 assert.equal((await snapshot()).can_cancel,false,"no CANCEL grant");
 const masked=createHostedReadReview({...common,sign:async m=>createHmac("sha256",roKey).update(m).digest("hex"),invokeWithLiveSession:roPort});
 assert.equal((await snapshot("DISPATCH",load,masked)).can_assign,false,"HTTP write disabled");
 adminSql("update "+G+".write_admissions set revoked_at=clock_timestamp() where actor="+q(actor)+" and module='DISPATCH'");
 assert.equal((await snapshot()).can_assign,false);
 adminSql("update "+G+".write_admissions set revoked_at=null where actor="+q(actor)+" and module='DISPATCH'");
 const rec="81000000-0000-4000-8000-000000000001",route="82000000-0000-4000-8000-000000000003";
 // Earlier disposable reception suite removes its READ grant as a negative test.
 adminSql("insert into "+O+".reception_grants(actor,lot_id,operation) values("+vals(principal,rec,"READ")+") on conflict do nothing");
 const recOff=await snapshot("RECEPTION",rec);assert.ok(Object.values(recOff.permissions).every(v=>v===false));assert.deepEqual(recOff.evidence,[]);
 const routeOff=await snapshot("REPARTO",route);assert.ok(Object.values(routeOff.permissions).every(v=>v===false));assert.deepEqual(routeOff.evidence,[]);assert.deepEqual(routeOff.recipients,[]);assert.ok(routeOff.handoffs.every(h=>h.destination===null));
 adminSql("insert into "+G+".write_admissions(actor,session_id,module,expires_at) values("+vals(actor,session,"RECEPTION")+",clock_timestamp()+interval '10 minutes'),("+vals(actor,session,"REPARTO")+",clock_timestamp()+interval '10 minutes')");
 assert.equal((await snapshot("RECEPTION",rec)).permissions.correct,true);
 const routeOn=await snapshot("REPARTO",route);assert.equal(routeOn.permissions.accept,true);assert.equal(routeOn.permissions.deliver,false);assert.deepEqual(routeOn.evidence,[]);assert.deepEqual(routeOn.recipients,[]);
 console.log("PERSIST06_R7_CAPABILITIES_PASS: live module admission + operational grant + independent HTTP mask");
 // HTTP goes through actual postgres.js TLS connections, not psql emulation.
 await exerciseCloudMounted({actor,token,load,lot:rec,route,requestKey,assignment,reservation,demand,bucket,masked,reader,writer,balance,lose:v=>{lose=v;}});
 const recovered=await reader(http("READ",{}));assert.equal(recovered.status,200);const receipt=await recovered.json();assert.equal(receipt.code,"CONFIRMED");assert.equal(receipt.result.request_key,requestKey);
 const replay=await writer(http("ASSIGN",payload));assert.equal(replay.status,200);assert.equal((await replay.json()).result.replayed,true);assert.equal(balance(),"10:3:7:1");
 adminSql("delete from auth.sessions where id="+q(session));
 assert.equal((await writer(http("ASSIGN",payload))).status,503);assert.equal((await reader(http("READ",{}))).status,503);assert.equal(balance(),"10:3:7:1");
 console.log("PERSIST06_DRIVER_TLS_PASS: real postgres.js TLS, independent LOGIN fixtures, negative CA/hostname/password, actual commit and RO receipt recovery");
}finally{
 await Promise.allSettled(clients.map(c=>c.end({timeout:2})));
 adminSql("update "+G+".write_control set enabled=false,expires_at=clock_timestamp(); update "+G+".control set enabled=false,expires_at=clock_timestamp(); delete from "+G+".write_signing_key; delete from "+G+".signing_key; delete from "+G+".write_admissions; delete from "+G+".admissions; delete from "+G+".actor_bindings; delete from auth.sessions where id="+q(session)+"; alter role "+RO+" nologin password null; alter role "+RW+" nologin password null");
 assert.equal(adminSql("select count(*) from pg_roles where rolname in ("+vals(RO,RW)+") and not rolcanlogin"),"2");
}
