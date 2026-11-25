// P07.1 disposable PostgreSQL proof. No real JWT, hosted connection, secrets or deploy.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
if(process.env.PGHOST!=="127.0.0.1" || process.env.PGDATABASE!=="aveliza_persist06_disposable" ||
   process.env.SUPABASE_DB_URL || process.env.DATABASE_URL) throw Error("P07_WRONG_ENVIRONMENT");
const q=x=>"'"+String(x).replaceAll("'","''")+"'";
const sql=s=>execFileSync("psql",["-X","-v","ON_ERROR_STOP=1","-Atq","-c",s],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
assert.equal(sql("select current_database()"),"aveliza_persist06_disposable");
const G="persist06_cloud_gate",I="persist06_cloud_identity",N="persist06_cloud_inventory",O="persist06_cloud_ops";
const id=n=>"b0700000-0000-4000-8000-"+String(n).padStart(12,"0");
const actor=id(1),session=id(2),newSession=id(3),principal=id(4),otherActor=id(5),otherSession=id(6),otherPrincipal=id(7);
const load=id(8),otherLoad=id(9),bucket=id(10),demand=id(11),assignment=id(12),reservation=id(13),key=id(14);
const claims=(a=actor,s=session,overrides={})=>({sub:a,session_id:s,role:"authenticated",aud:"authenticated",is_anonymous:false,exp:Math.floor(Date.now()/1000)+300,...overrides});
const req=(channel,op,p,k=key,token=claims(),opts={})=>{
 const mode=opts.mode??(channel==="read"?"read only":"read write"), login=opts.login??"authenticator", role=opts.role??"authenticated";
 // This emulates trusted claims injected by PostgREST, not JWT verification itself.
 const setRole="set local session authorization "+login+"; set local role "+role+";";
 const ctx="set local \"request.jwt.claims\" to "+q(JSON.stringify(token))+"; set local \"request.jwt.claim.sub\" to "+q(token.sub??"")+";";
 const result=sql("begin "+mode+"; "+setRole+ctx+" select coalesce(public.p07_review_"+(opts.module??"dispatch")+"_"+channel+"("+q(op)+","+q(JSON.stringify(p))+"::jsonb,"+q(k)+"::uuid),'null'::jsonb); commit;");
 return JSON.parse(result);
};
const read=(p={load_id:load},t=claims(),opts={})=>req("read","SNAPSHOT",p,key,t,opts);
const write=(t=claims(),p=payload)=>req("write","ASSIGN",p,key,t);
const denied=(fn,re=/P07_DENIED|P06C_FORBIDDEN|P06_FORBIDDEN|permission denied/)=>assert.throws(fn,e=>re.test(String(e.stderr??e.message)));
const payload={load_id:load,assignment_id:assignment,reservation_id:reservation,expected_load_version:0,capacity_revision:"P07-CAP",
 lines:[{demand_id:demand,bucket_id:bucket,quantity:3,expected_demand_version:0,expected_bucket_version:0,source_revision:"P07-R1"}]};
const balances=()=>sql("select concat(physical_qty,':',reserved_qty,':',(select pending_qty from "+N+".inventory_demands where id="+q(demand)+"),':',(select count(*) from "+O+".receipts where request_key="+q(key)+")) from "+N+".inventory_buckets where id="+q(bucket));
const vals=(...v)=>v.map(q).join(",");
assert.equal(sql("select count(*) from pg_proc p where p.oid in ('public.p07_review_dispatch_read(text,jsonb,uuid)'::regprocedure,'public.p07_review_dispatch_write(text,jsonb,uuid)'::regprocedure) and not prosecdef"),"2");
assert.equal(sql("select count(*) from pg_proc p where p.oid in ('persist07_rpc_review.dispatch_read(text,jsonb,uuid)'::regprocedure,'persist07_rpc_review.dispatch_write(text,jsonb,uuid)'::regprocedure) and prosecdef and pg_get_userbyid(proowner) in ('aveliza_p06_cloud_reader','aveliza_p06_cloud_writer')"),"2");
assert.equal(sql("select has_function_privilege('authenticated','persist07_rpc_review.resolve_principal(boolean)','EXECUTE')"),"f");
for(const role of ["anon","service_role"]){
 for(const name of ["read","write"]) assert.equal(sql("select has_function_privilege("+q(role)+","+q("public.p07_review_dispatch_"+name+"(text,jsonb,uuid)")+",'EXECUTE')"),"f");
}
assert.equal(sql("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname like 'persist06_cloud_%' and c.relkind='r' and has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')"),"0");
try{
 sql("insert into "+I+".profiles(id,is_active,role) values("+vals(principal,true,"administrator")+"),("+vals(otherPrincipal,true,"administrator")+"); insert into public.profiles(id,is_active,role) values("+vals(actor,true,"administrator")+"),("+vals(otherActor,true,"administrator")+"); insert into auth.sessions(id,user_id,not_after) values("+vals(session,actor)+",null),("+vals(newSession,actor)+",null),("+vals(otherSession,otherActor)+",null); insert into "+G+".actor_bindings(auth_actor,principal_id,expires_at) values("+vals(actor,principal)+",clock_timestamp()+interval '10 minutes'),("+vals(otherActor,otherPrincipal)+",clock_timestamp()+interval '10 minutes')");
 sql("insert into "+N+".loads(id) values("+q(load)+"),("+q(otherLoad)+"); insert into "+O+".loads(id,capacity_jabas,capacity_revision) values("+q(load)+",10,'P07-CAP'),("+q(otherLoad)+",10,'P07-CAP'); insert into "+O+".grants(actor,load_id,operation) values("+vals(principal,load,"READ")+"),("+vals(principal,load,"ASSIGN")+"); insert into "+N+".inventory_buckets(id,scope_id,location_id,zone,lot_ref,product_ref,unit,physical_qty) values("+vals(bucket,"SYNTHETIC_QA","P07-QA","STOCK","P07-LOT","P07-P","JABAS")+",10); insert into "+N+".inventory_demands(id,external_order_id,external_line_id,product_ref,unit,pending_qty) values("+vals(demand,"P07-O","P07-L","P07-P","JABAS")+",10); insert into "+O+".demand_sources values("+vals(demand,"P07-R1")+"); insert into "+O+".dispatch_offers values("+vals(load,demand,bucket)+")");
 denied(()=>read());
 sql("update "+G+".control set enabled=true,expires_at=clock_timestamp()+interval '10 minutes'");
 let s=read();assert.equal(s.capacity,10);assert.equal(s.used,0);assert.equal(s.can_assign,false);assert.equal(s.offers.length,1);
 denied(()=>write());
 denied(()=>read({load_id:otherLoad}));
 denied(()=>read({load_id:load},claims(otherActor,otherSession)));
 denied(()=>read({load_id:load},claims(actor,otherSession)));
 denied(()=>read({load_id:load},claims(actor,id(99))));
 denied(()=>read({load_id:load},claims(actor,session,{is_anonymous:true})));
 denied(()=>read({load_id:load},claims(actor,session,{exp:0})));
 denied(()=>read({load_id:load},claims(actor,session,{role:"service_role"})));
 denied(()=>read({load_id:load,actor:principal}),/P06C_BAD_REQUEST/);
 denied(()=>read({load_id:load},claims(),{login:"authenticated"}));
 denied(()=>read({load_id:load},claims(),{role:"anon"}));
 denied(()=>read({load_id:load},claims(),{mode:"read write"}));
 denied(()=>req("read","ASSIGN",payload));
 sql("update "+G+".write_control set enabled=true,expires_at=clock_timestamp()+interval '10 minutes'");
 assert.equal(read().can_assign,true);
 denied(()=>write(claims(otherActor,otherSession)));
 denied(()=>req("write","ASSIGN",payload,key,claims(),{mode:"read only"}));
 assert.equal(balances(),"10:0:10:0");
 const out=write();assert.equal(out.ok,true);assert.equal(balances(),"10:3:7:1");
 assert.equal(write().replayed,true);assert.equal(balances(),"10:3:7:1");
 assert.equal(req("read","READ",{}).request_key,key);
 assert.equal(req("read","READ",{},key,claims(otherActor,otherSession)),null);
 assert.equal(read().used,3);
 // No manual per-session P06 admission or HMAC needed; live session + mapping + grants.
 assert.equal(sql("select count(*) from "+G+".admissions where actor="+q(actor)),"0");
 sql("delete from auth.sessions where id="+q(session));
 denied(()=>read());
 assert.equal(read({load_id:load},claims(actor,newSession)).used,3);
 sql("update public.profiles set is_active=false where id="+q(actor));
 denied(()=>read({load_id:load},claims(actor,newSession)));
 sql("update public.profiles set is_active=true,role='driver' where id="+q(actor));
 denied(()=>read({load_id:load},claims(actor,newSession)));
 sql("update public.profiles set role='administrator' where id="+q(actor));
 sql("update auth.sessions set not_after=clock_timestamp()-interval '1 minute' where id="+q(newSession));
 denied(()=>read({load_id:load},claims(actor,newSession)));
 sql("update auth.sessions set not_after=null where id="+q(newSession));
 sql("update "+O+".grants set revoked_at=clock_timestamp() where actor="+q(principal)+" and operation='READ'");
 denied(()=>read({load_id:load},claims(actor,newSession)));
 sql("update "+O+".grants set revoked_at=null where actor="+q(principal)+" and operation='READ'");
 sql("update "+G+".actor_bindings set revoked_at=clock_timestamp() where auth_actor="+q(actor));
 denied(()=>read({load_id:load},claims(actor,newSession)));
 sql("update "+G+".actor_bindings set revoked_at=null where auth_actor="+q(actor));
 sql("update "+G+".control set enabled=false");
 denied(()=>read({load_id:load},claims(actor,newSession)));
 assert.equal(balances(),"10:3:7:1");
 console.log("P07_RPC_DISPOSABLE_PASS: authenticated-role fixture, RO and RW dispatch, receipt/replay, live session/mapping/grant revocation, no HMAC");
}finally{
 sql("update "+G+".write_control set enabled=false,expires_at=clock_timestamp(); update "+G+".control set enabled=false,expires_at=clock_timestamp(); delete from "+G+".actor_bindings where auth_actor in ("+vals(actor,otherActor)+"); delete from auth.sessions where id in ("+vals(session,newSession,otherSession)+")");
}

// Reuse the completed P06 reception and reparto fixtures installed by the
// earlier CI steps. Both modules replay existing receipts; prior P06 tests prove fresh commits.
// Fresh reparto commits through actual HTTP remain a separate acceptance case.
const u81=n=>"81000000-0000-4000-8000-"+String(n).padStart(12,"0");
const u82=n=>"82000000-0000-4000-8000-"+String(n).padStart(12,"0");
const admin="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",driver="dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const aa=id(40),as=id(41),da=id(42),ds=id(43),lot=u81(1),route=u82(3),ck=id(44);
const ac=claims(aa,as),dc=claims(da,ds);
const invoke=(module,channel,op,p,k,t)=>req(channel,op,p,k,t,{module});
const reception=(t=ac)=>invoke("reception","read","SNAPSHOT",{lot_id:lot},ck,t);
const reparto=(t=dc)=>invoke("reparto","read","SNAPSHOT",{route_id:route},ck,t);
const routeEvents=()=>sql("select count(*) from "+O+".route_events where route_id="+q(route));
for(const module of ["reception","reparto"]){
 for(const role of ["anon","service_role"]){
  for(const channel of ["read","write"])assert.equal(sql("select has_function_privilege("+q(role)+","+q("public.p07_review_"+module+"_"+channel+"(text,jsonb,uuid)")+",'EXECUTE')"),"f");
 }
 for(const channel of ["read","write"]){
  assert.equal(sql("select prosecdef from pg_proc where oid="+q("public.p07_review_"+module+"_"+channel+"(text,jsonb,uuid)")+"::regprocedure"),"f");
  assert.equal(sql("select pg_get_userbyid(proowner) from pg_proc where oid="+q("persist07_rpc_review."+module+"_"+channel+"(text,jsonb,uuid)")+"::regprocedure"),channel==="read"?"aveliza_p06_cloud_reader":"aveliza_p06_cloud_writer");
 }
}
try{
 // Restore the READ grants intentionally removed at the end of P06 regression.
 // These fixtures are exclusively in the disposable CI database.
 sql("insert into public.profiles(id,is_active,role) values("+vals(aa,true,"administrator")+"),("+vals(da,true,"driver")+"); insert into auth.sessions(id,user_id,not_after) values("+vals(as,aa)+",null),("+vals(ds,da)+",null); insert into "+G+".actor_bindings(auth_actor,principal_id,expires_at) values("+vals(aa,admin)+",clock_timestamp()+interval '10 minutes'),("+vals(da,driver)+",clock_timestamp()+interval '10 minutes'); insert into "+O+".reception_grants(actor,lot_id,operation) values("+vals(admin,lot,"READ")+") on conflict do nothing; insert into "+O+".route_grants(actor,route_id,operation) values("+vals(driver,route,"READ")+") on conflict do nothing");
 denied(()=>reception());
 denied(()=>reparto());
 sql("update "+G+".control set enabled=true,expires_at=clock_timestamp()+interval '10 minutes'");
 const r0=reception(),d0=reparto();
 assert.equal(r0.physical,2);assert.equal(r0.ticket_status,"CLOSED");
 assert.equal(Object.values(r0.permissions).every(v=>v===false),true);
 assert.deepEqual(r0.evidence,[]);
 assert.equal(Object.values(d0.permissions).every(v=>v===false),true);
 assert.deepEqual(d0.recipients,[]);assert.deepEqual(d0.evidence,[]);
 assert.equal(d0.handoffs.every(h=>h.destination===null),true);
 denied(()=>reception(dc));denied(()=>reparto(claims(aa,ds)));
 const correction={lot_id:lot,purchase_order_id:u81(2),purchase_order_item_id:u81(3),source_revision:"QA-T1-R1",expected_version:1,product_ref:"QA-P2",dimension:"Macho",crates:0,density:null,reason:"QA overlay"};
 const arrival={route_id:route,stop_id:u82(4),expected_route_version:0,source:"AUTO",observed_at:"2026-11-25T14:00:00Z"};
 const writeCorrection=()=>invoke("reception","write","CORRECT",correction,u81(11),ac);
 const replayArrival=()=>invoke("reparto","write","ARRIVE",arrival,u82(30),dc);
 denied(writeCorrection);denied(replayArrival);
 sql("update "+G+".write_control set enabled=true,expires_at=clock_timestamp()+interval '10 minutes'");
 assert.equal(reception().permissions.correct,true);
 assert.equal(reparto().permissions.arrive,true);
 denied(()=>invoke("reception","write","ARRIVE",arrival,ck,ac));
 denied(()=>invoke("reparto","write","CORRECT",correction,ck,dc));
 // Existing receipt fingerprint includes the original expected_version.
 assert.equal(invoke("reception","write","CORRECT",{...correction,expected_version:0},u81(11),ac).replayed,true);
 assert.equal(invoke("reception","read","READ",{},u81(11),ac).request_key,u81(11));
 const before=routeEvents();assert.equal(replayArrival().replayed,true);assert.equal(routeEvents(),before);
 assert.equal(invoke("reparto","read","READ",{},u82(30),dc).request_key,u82(30));
 assert.equal(invoke("reparto","read","READ",{},u82(30),ac),null);
 denied(()=>invoke("reparto","write","ARRIVE",arrival,u82(30),ac),/P06D_FORBIDDEN|P07_DENIED/);
 sql("update "+O+".route_grants set revoked_at=clock_timestamp() where actor="+q(driver)+" and route_id="+q(route)+" and operation='ARRIVE'");
 denied(replayArrival,/P06D_FORBIDDEN|P07_DENIED/);
 sql("update "+O+".route_grants set revoked_at=null where actor="+q(driver)+" and route_id="+q(route)+" and operation='ARRIVE'");
 sql("delete from auth.sessions where id="+q(ds));
 denied(()=>reparto());denied(replayArrival);
 assert.equal(routeEvents(),before);
 console.log("P07_RPC_OPERATIONS_PASS: reception and reparto scoped snapshots, masks, receipt/replay, cross-module denial, grant/session revocation; fixtures only");
}finally{
 sql("update "+G+".write_control set enabled=false,expires_at=clock_timestamp(); update "+G+".control set enabled=false,expires_at=clock_timestamp(); delete from "+G+".actor_bindings where auth_actor in ("+vals(aa,da)+"); delete from auth.sessions where id in ("+vals(as,ds)+")");
}
