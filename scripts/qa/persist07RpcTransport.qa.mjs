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
// earlier CI steps. Replay existing receipts and commit new synthetic reception and reparto operations.
// Actual HTTP PostgREST remains a separate acceptance case.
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
 // Fresh writes through the new RPC wrappers, not just replay.
 const nl=id(50),no=id(51),ni=id(52),nt=id(53),ne=id(54),nw=id(55),nc=id(56),nb=id(57),ncontainer=id(58);
 const freshBase={lot_id:nl,purchase_order_id:no,purchase_order_item_id:ni,source_revision:"P07-RX"};
 sql("insert into "+O+".reception_lots(id,purchase_order_id,purchase_order_item_id,source_revision,product_ref,native_unit) values("+vals(nl,no,ni,"P07-RX","QA-P","JABAS")+"); insert into "+O+".reception_tickets(id,lot_id) values("+vals(nt,nl)+"); insert into "+O+".reception_evidence values("+vals(ne,nt,"c".repeat(64))+",true); insert into "+O+".reception_grants(actor,lot_id,operation) select "+q(admin)+","+q(nl)+",op from unnest(array['CORRECT','RECORD','CLOSE','RECEIVE','READ']) op; insert into "+N+".inventory_buckets(id,scope_id,location_id,zone,lot_ref,product_ref,unit,physical_qty) values("+vals(nb,"SYNTHETIC_QA","P07-RX","TEMPORAL",nl,"QA-P","JABAS")+",0)");
 sql("set role aveliza_p06_cloud_writer; select "+N+".private_inventory_command("+q(admin)+",'ARRIVAL',"+q(JSON.stringify({arrival_ref:"P07-RX-ARRIVAL",bucket_id:nb,lot_ref:nl}))+"::jsonb,"+q(id(59))+")");
 sql("insert into "+O+".reception_contexts values("+vals(nl,nt,ncontainer,nb,"P07-RX-ARRIVAL")+")");
 const rxcall=(op,p,k)=>invoke("reception","write",op,p,k,ac);
 const rxread=()=>invoke("reception","read","SNAPSHOT",{lot_id:nl},id(60),ac);
 assert.equal(rxread().physical,0);
 assert.equal(rxcall("CORRECT",{...freshBase,expected_version:0,product_ref:"QA-P2",dimension:"Macho",crates:0,density:null,reason:"P07 QA correction"},id(61)).ok,true);
 const capture={...freshBase,ticket_id:nt,expected_ticket_version:0,weighing_id:nw,capture_id:nc,evidence_id:ne,container_id:ncontainer,net_weight_kg:12.345,actual_birds:20,crates:2,captured_at:"2026-11-25T14:00:00Z",weighing_mode:"CRATED",product_ref:"QA-P"};
 assert.equal(rxcall("RECORD",capture,id(62)).ok,true);
 assert.equal(rxread().physical,0);
 assert.equal(rxcall("CLOSE",{...freshBase,ticket_id:nt,expected_ticket_version:1},id(63)).ok,true);
 const intake={...freshBase,ticket_id:nt,expected_ticket_version:2,weighing_id:nw,bucket_id:nb,expected_bucket_version:0,arrival_ref:"P07-RX-ARRIVAL"};
 assert.equal(rxcall("RECEIVE",intake,id(64)).ok,true);
 assert.equal(rxread().physical,2);
 assert.equal(rxcall("RECEIVE",intake,id(64)).replayed,true);
 assert.equal(rxread().physical,2);
 assert.equal(invoke("reception","read","READ",{},id(64),ac).request_key,id(64));

 // New locked load and departed reservation: reuse the established synthetic
 // fleet assignment, prepare inventory via private fixture setup (not an RPC).
 const fl=u82(2),rl=id(70),rr=id(71),rs=id(72),rline=id(73),ra=id(74),rv=id(75),rb=id(76),rd=id(77);
 sql("insert into "+N+".loads(id,fleet_unit_id,assigned_driver_profile_id) values("+vals(rl,fl,driver)+"); insert into "+O+".loads(id,capacity_jabas,capacity_revision) values("+q(rl)+",4,'P07-ROUTE'); insert into "+O+".grants(actor,load_id,operation) values("+vals(admin,rl,"ASSIGN")+"); insert into "+N+".inventory_buckets(id,scope_id,location_id,zone,lot_ref,product_ref,unit,physical_qty) values("+vals(rb,"SYNTHETIC_QA","P07-R","STOCK","P07-R-LOT","QA-P","JABAS")+",4); insert into "+N+".inventory_demands(id,external_order_id,external_line_id,product_ref,unit,pending_qty) values("+vals(rd,"P07-R-O","L1","QA-P","JABAS")+",4); insert into "+O+".demand_sources values("+vals(rd,"P07-R1")+"); insert into "+O+".dispatch_offers values("+vals(rl,rd,rb)+")");
 const prep=(schema,fn,op,p,k)=>sql("set role aveliza_p06_cloud_writer; select "+schema+"."+fn+"("+q(admin)+","+q(op)+","+q(JSON.stringify(p))+"::jsonb,"+q(k)+")");
 prep(O,"command","ASSIGN",{load_id:rl,assignment_id:ra,reservation_id:rv,expected_load_version:0,capacity_revision:"P07-ROUTE",lines:[{demand_id:rd,bucket_id:rb,quantity:4,expected_demand_version:0,expected_bucket_version:0,source_revision:"P07-R1"}]},id(78));
 prep(N,"private_inventory_command","AUTHORIZE",{reservation_id:rv,expected_version:1},id(79));
 prep(N,"private_inventory_command","DEPART",{reservation_id:rv,expected_version:2},id(80));
 sql("update "+O+".loads set state='LOCKED' where id="+q(rl)+"; insert into "+O+".route_runs(id,load_id,driver_id) values("+vals(rr,rl,driver)+"); insert into "+O+".route_stops(id,route_id,order_ref,customer_ref,planned_sequence) values("+vals(rs,rr,"P07-R-O","P07-C1")+",1); insert into "+O+".route_lines(id,stop_id,assignment_id,reservation_id,demand_id,bucket_id) values("+vals(rline,rs,ra,rv,rd,rb)+"); insert into "+O+".route_grants(actor,route_id,operation) select "+q(driver)+","+q(rr)+",op from unnest(array['ARRIVE','DELIVER','READ']) op");
 const freshRoute=()=>invoke("reparto","read","SNAPSHOT",{route_id:rr},id(81),dc);
 const arrive={route_id:rr,stop_id:rs,expected_route_version:0,source:"AUTO",observed_at:"2026-11-25T14:00:00Z"};
 assert.equal(freshRoute().version,0);
 assert.equal(invoke("reparto","write","ARRIVE",arrive,id(82),dc).ok,true);
 const delivery={route_id:rr,stop_id:rs,line_id:rline,unit:"JABAS",expected_route_version:1,expected_line_version:0,quantity:4,outcome:"ENTREGADO"};
 assert.equal(invoke("reparto","write","DELIVER",delivery,id(83),dc).ok,true);
 assert.equal(freshRoute().lines[0].available,0);
 assert.equal(invoke("reparto","write","DELIVER",delivery,id(83),dc).replayed,true);
 assert.equal(freshRoute().lines[0].available,0);
 assert.equal(invoke("reparto","read","READ",{},id(83),dc).request_key,id(83));
 assert.equal(sql("select count(*) from "+O+".route_events where route_id="+q(rr)),"2");
 console.log("P07_RPC_FRESH_WRITES_PASS: reception correction/weighing/close/intake and driver arrival/delivery, replay and readback");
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
