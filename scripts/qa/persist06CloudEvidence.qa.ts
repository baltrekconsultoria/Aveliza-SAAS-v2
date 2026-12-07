import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHmac,createHash,randomBytes,randomUUID} from "node:crypto";
import {finalizeEvidence,type PendingEvidence} from "../../docs/persist06/persist06Evidence.review";
if(process.env.PGHOST!=="127.0.0.1"||process.env.PGDATABASE!=="aveliza_persist06_disposable"||process.env.DATABASE_URL||process.env.SUPABASE_DB_URL)throw Error("WRONG_DATABASE");
const q=(v:unknown)=>"'"+String(v).replaceAll("'","''")+"'",vals=(...v:unknown[])=>v.map(q).join(",");
const sql=(s:string)=>execFileSync("psql",["-X","-v","ON_ERROR_STOP=1","-Atq","-c",s],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
const G="persist06_cloud_gate",O="persist06_cloud_ops",E="aveliza_p06_cloud_evidence",admin="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",driver="dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const actor=randomUUID(),session=randomUUID(),driverActor=randomUUID(),driverSession=randomUUID(),lot="81000000-0000-4000-8000-000000000001",ticket="81000000-0000-4000-8000-000000000004",route="82000000-0000-4000-8000-000000000003",id=randomUUID(),key=randomBytes(32);
const bytes=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS6sAAAAASUVORK5CYII=","base64"),sha256=createHash("sha256").update(bytes).digest("hex");
const payload={context:ticket,purpose:"WEIGHING",mime:"image/png",bytes:bytes.length,sha256};
const run=(op:string,k:string,p:unknown=payload,m="RECEPTION",a=actor,s=session,role=E,secret=key)=>{
 const body=JSON.stringify(p),expiry=Math.floor(Date.now()/1000)+20,sig=createHmac("sha256",secret).update(["P06E-v1",a,s,m,op,k,expiry,body].join(":")).digest("hex");
 return JSON.parse(sql("begin read write; set session authorization "+role+"; select "+G+".invoke_evidence("+vals(a,s,m,op,k,body,expiry,sig)+"); commit"));
};
const count=(table:string,k:string)=>sql("select count(*) from "+table+" where id="+q(k));
assert.equal(sql("select count(*) from pg_roles where rolname="+q(E)+" and not rolcanlogin and not rolbypassrls"),"1");
assert.equal(sql("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname="+q(G)+" and c.relname like 'evidence_%' and c.relkind='r' and c.relrowsecurity and c.relforcerowsecurity"),"3");
assert.throws(()=>run("INIT",id));
try{
 // Reopen the prior synthetic ticket only in CI to exercise live permission check.
 sql("update "+O+".reception_tickets set status='OPEN' where id="+q(ticket)+"; insert into public.profiles(id,is_active,role) values("+vals(actor,true,"administrator")+"),("+vals(driverActor,true,"driver")+"); insert into auth.sessions(id,user_id,not_after) values("+vals(session,actor)+",null),("+vals(driverSession,driverActor)+",null); insert into "+G+".actor_bindings(auth_actor,principal_id,expires_at) values("+vals(actor,admin)+",clock_timestamp()+interval '10 minutes'),("+vals(driverActor,driver)+",clock_timestamp()+interval '10 minutes'); insert into "+G+".admissions(actor,session_id,expires_at) values("+vals(actor,session)+",clock_timestamp()+interval '10 minutes'),("+vals(driverActor,driverSession)+",clock_timestamp()+interval '10 minutes'); insert into "+G+".write_admissions(actor,session_id,module,expires_at) values("+vals(actor,session,"RECEPTION")+",clock_timestamp()+interval '10 minutes'),("+vals(driverActor,driverSession,"REPARTO")+",clock_timestamp()+interval '10 minutes'); insert into "+G+".evidence_signing_key values(true,decode("+q(key.toString("hex"))+",'hex')); update "+G+".control set enabled=true,expires_at=clock_timestamp()+interval '10 minutes'; update "+G+".write_control set enabled=true,expires_at=clock_timestamp()+interval '10 minutes'");
 assert.throws(()=>run("INIT",id));
 sql("update "+G+".evidence_control set enabled=true,expires_at=clock_timestamp()+interval '10 minutes'");
 for(const role of ["anon","authenticated","service_role","aveliza_p06_cloud_ro","aveliza_p06_cloud_rw","aveliza_p06_cloud_reader","aveliza_p06_cloud_writer"])assert.throws(()=>run("INIT",id,payload,"RECEPTION",actor,session,role));
 assert.throws(()=>run("INIT",id,payload,"RECEPTION",actor,session,E,randomBytes(32)));
 assert.throws(()=>run("FINALIZE",id));
 assert.equal(run("INIT",id).status,"pending");assert.equal(run("INIT",id).status,"pending");assert.equal(count(O+".reception_evidence",id),"0");
 assert.throws(()=>run("INIT",id,{...payload,bytes:1}));
 assert.throws(()=>run("FINALIZE",id,{...payload,sha256:"a".repeat(64)}));
 const row:PendingEvidence={id,actor,session,module:"RECEPTION",context:ticket,purpose:"WEIGHING",mime:"image/png",bytes:bytes.length,sha256,expiresAt:Date.now()+120000,status:"pending"};
 const ports={enabled:true,now:Date.now,authorize:async()=>true,get:async()=>new Response(bytes,{headers:{"content-type":"image/png","content-length":String(bytes.length)}}),confirm:async()=>run("FINALIZE",id).status==="ready"};
 sql("update "+G+".write_admissions set revoked_at=clock_timestamp() where actor="+q(actor));
 assert.equal(await finalizeEvidence(row,ports),"PENDING");assert.equal(count(O+".reception_evidence",id),"0");
 sql("update "+G+".write_admissions set revoked_at=null where actor="+q(actor));
 sql("alter table "+O+".reception_evidence add constraint qa_evidence_fail check(id<>"+q(id)+"::uuid) not valid");
 assert.equal(await finalizeEvidence(row,ports),"PENDING");assert.equal(sql("select status from "+G+".evidence_files where id="+q(id)),"pending");
 sql("alter table "+O+".reception_evidence drop constraint qa_evidence_fail");
 assert.equal(await finalizeEvidence(row,ports),"READY");assert.equal(count(O+".reception_evidence",id),"1");assert.equal(run("FINALIZE",id).replayed,true);
 for(const purpose of ["DELIVERY","RETURN"]){
  const routeId=randomUUID(),p={...payload,context:route,purpose};
  assert.equal(run("INIT",routeId,p,"REPARTO",driverActor,driverSession).status,"pending");assert.equal(count(O+".route_evidence",routeId),"0");
  assert.equal(run("FINALIZE",routeId,p,"REPARTO",driverActor,driverSession).status,"ready");assert.equal(count(O+".route_evidence",routeId),"1");
 }
 sql("delete from auth.sessions where id="+q(session));assert.throws(()=>run("FINALIZE",id));
 assert.equal(sql("select count(*) from "+G+".evidence_files where status='ready'"),"3");
 console.log("P06_EVIDENCE_SQL_PASS: signed isolated channel, pending excluded, CAS rollback, verified receipt, replay, permission revocation and all 3 purposes");
}finally{
 sql("update "+O+".reception_tickets set status='CLOSED' where id="+q(ticket)+"; update "+G+".evidence_control set enabled=false,expires_at=clock_timestamp(); update "+G+".write_control set enabled=false,expires_at=clock_timestamp(); update "+G+".control set enabled=false,expires_at=clock_timestamp(); delete from "+G+".evidence_signing_key; delete from "+G+".write_admissions; delete from "+G+".admissions; delete from "+G+".actor_bindings; delete from auth.sessions where id in ("+vals(session,driverSession)+")");
}
