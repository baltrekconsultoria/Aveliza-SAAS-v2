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
 // Exercise the actual browser adapter and existing dispatch controller against
 // this signed HTTP service. Never send fixture tokens to the hosted project.
 const {createP07OperationalBinding}=await import("../../src/features/warehouseT2/persist07OperationalBinding.ts");
 const {createP07RpcTransport,P07_PROJECT}=await import("../../src/features/warehouseT2/persist07RpcTransport.ts");
 const {createOperationsController}=await import("../../src/qaPersistence/operationsController.ts");
 let lostAck=false,writes=0,reads=0,currentSession={actor:admin,token:ac};
 const fetcher=async(url,options)=>{
  const target=String(url);
  assert.ok(["dispatch","reception","reparto"].some(module=>target===P07_PROJECT+"/rest/v1/rpc/p07_review_"+module+"_read"||target===P07_PROJECT+"/rest/v1/rpc/p07_review_"+module+"_write"),"unexpected RPC "+target);
  const write=target.endsWith("_write");
  if(write)writes++;else reads++;
  const response=await fetch(base+"/rpc/"+target.slice(target.lastIndexOf("/")+1),options);
  if(write&&lostAck){lostAck=false;assert.equal(response.status,200);throw Error("P07_FIXTURE_ACK_LOST_AFTER_COMMIT");}
  return response;
 };
 const session=async()=>currentSession;
 const config={enabled:true,projectUrl:P07_PROJECT,publishableKey:"sb_publishable_fixture",actor:admin,context:load,module:"DISPATCH",session,fetcher};
 const send=createP07RpcTransport(config);
 const query={module:"DISPATCH",operation:"SNAPSHOT",request_key:u(30),payload:{load_id:load}};
 assert.equal((await createP07RpcTransport({...config,enabled:false})(query)).status,404);
 assert.equal((await send({...query,payload:{load_id:u(31)}})).status,400);
 assert.equal(reads,0);assert.equal(writes,0);
 assert.equal((await send({...query,operation:"READ",payload:{}})).body.code,"RECEIPT_UNKNOWN");
 const oldSlot="aveliza:p06c:synthetic:"+admin+":"+load,newSlot="aveliza:p07:rpc:"+admin+":"+load;
 const journal=new Map([[oldSlot,"not a live RPC journal"]]);
 const storage={getItem:k=>journal.get(k)??null,setItem:(k,v)=>journal.set(k,v),removeItem:k=>journal.delete(k)};
 const compose=()=>createP07OperationalBinding({...config,context:{module:"DISPATCH",id:load},storage}).controller;
 let controller=compose();
 await controller.refresh();
 assert.equal(controller.getState().snapshot?.used,3);
 const offer=controller.getState().snapshot?.offers.find(x=>x.demand_id===demand&&x.bucket_id===bucket);
 assert.ok(offer);assert.equal(offer.available,1);
 lostAck=true;
 await controller.assign(demand,bucket,1);
 const pending=controller.getState().pending;
 assert.ok(pending);assert.equal(writes,1);assert.ok(journal.has(newSlot));assert.equal(journal.get(oldSlot),"not a live RPC journal");
 assert.equal(sql("select count(*) from "+O+".receipts where request_key="+q(pending.key)),"1");
 // Recreate controller: recover by the same key; no retry of the mutation.
 controller=compose();assert.equal(controller.getState().pending?.key,pending.key);
 await controller.recover();assert.equal(controller.getState().pending,null);
 assert.equal(controller.getState().receipt?.request_key,pending.key);
 assert.equal(controller.getState().snapshot?.used,4);assert.equal(writes,1);assert.equal(journal.has(newSlot),false);
 const switched=createP07RpcTransport({...config,fetcher:async(url,options)=>{
  const response=await fetcher(url,options);currentSession={actor:other,token:oc};return response;
 }});
 assert.equal((await switched(query)).status,401);
 currentSession={actor:admin,token:ac};
 console.log("P07_FRONTEND_RPC_HTTP_PASS: controller, signed real HTTP, exact context, no retries, lost ACK recovery, isolated journal, session change");
 // Context discovery through the same real HTTP/JWT transport. Catalog rows
 // deliberately remain synthetic until scope/source migration is certified.
 const {createP07ContextCatalog}=await import("../../src/features/warehouseT2/persist07ContextCatalog.ts");
 const list=(module,after=null,limit=50,token=ac)=>post("p07_review_contexts",{p_module:module,p_after:after,p_limit:limit},token);
 const first=ok(await list("DISPATCH",null,1));
 assert.equal(first.scope,"SYNTHETIC_QA");assert.equal(first.items.length,1);
 assert.equal(first.items[0].id,old(12));assert.equal(first.next_cursor,old(12));
 const second=ok(await list("DISPATCH",first.next_cursor,1));
 assert.equal(second.items[0].id,load);assert.equal(second.next_cursor,null);
 assert.deepEqual(ok(await list("DISPATCH",null,50,oc)).items,[]);
 denied(await list("DISPATCH",null,0));denied(await list("DISPATCH",null,101));denied(await list("INVALID"));denied(await list("DISPATCH",null,50,jwt(admin,so)));
 denied(await post("p07_review_contexts",{p_module:"DISPATCH",p_after:null,p_limit:50},undefined));
 const reception=ok(await list("RECEPTION"));assert.ok(reception.items.some(i=>i.id==="81000000-0000-4000-8000-000000000001"));
 assert.deepEqual(ok(await list("RECEPTION",null,50,oc)).items,[]);
 // Restore the previous isolated driver's live duty and open assignment to
 // verify the catalog responds immediately to revocation of either authority.
 const ds=u(40),dc=jwt(driver,ds);
 sql("insert into auth.sessions(id,user_id,not_after) values("+vals(ds,driver)+",null); update t2.operational_duties set revoked_at=null,revoked_by=null where profile_id="+q(driver)+" and duty_code='CHOFER'");
 assert.deepEqual(ok(await list("REPARTO",null,50,dc)).items.map(i=>i.id),[old(17)]);
 // P07.3: all three domain modules cross the same signed PostgREST transport.
 // The database fixtures are synthetic and remain inside this disposable job.
 const lot="81000000-0000-4000-8000-000000000001",routeContext=old(17);
 currentSession={actor:admin,token:ac};
 const receptionSend=createP07RpcTransport({...config,module:"RECEPTION",context:lot});
 const receptionStore=new Map(),receptionStorage={getItem:k=>receptionStore.get(k)??null,setItem:(k,v)=>receptionStore.set(k,v),removeItem:k=>receptionStore.delete(k)};
 const receptionController=createOperationsController({module:"RECEPTION",context:lot,identity:admin,storage:receptionStorage,send:receptionSend});
 await receptionController.refresh();
 const receptionState=receptionController.getState().snapshot;
 assert.ok(receptionState&&"lot_id" in receptionState);
 assert.equal(receptionState.physical,2);assert.equal(receptionState.ticket_status,"CLOSED");
 assert.equal(Object.values(receptionState.permissions).every(v=>v===false),true);
 const beforeDeniedReceptionWrite=writes;
 await receptionController.correct(receptionState.products[0],"Macho",0,null,"P07.3 no grant");
 assert.equal(writes,beforeDeniedReceptionWrite);assert.equal(receptionStore.size,0);
 const crossActorReception=await createP07RpcTransport({...config,actor:driver,module:"RECEPTION",context:lot,session:async()=>({actor:driver,token:dc})})({module:"RECEPTION",operation:"SNAPSHOT",request_key:u(44),payload:{lot_id:lot}});
 assert.ok(crossActorReception.status>=400&&crossActorReception.status<500,"cross-actor reception access must be denied");
 // A second stop on the already-authorized driver route exercises the
 // P07 operations controller, lost HTTP ACK and receipt recovery end-to-end.
 const arrivalStop=u(90);
 sql("insert into "+O+".route_stops(id,route_id,order_ref,customer_ref,planned_sequence) values("+vals(arrivalStop,routeContext,"P07.3-ORDER","P07.3-CUSTOMER")+",2)");
 currentSession={actor:driver,token:dc};
 const routeSend=createP07RpcTransport({...config,actor:driver,module:"REPARTO",context:routeContext,session:async()=>currentSession});
 const routeStore=new Map(),routeStorage={getItem:k=>routeStore.get(k)??null,setItem:(k,v)=>routeStore.set(k,v),removeItem:k=>routeStore.delete(k)};
 const routeController=createOperationsController({module:"REPARTO",context:routeContext,identity:driver,storage:routeStorage,send:routeSend,now:()=>"2026-11-26T15:00:00.000Z"});
 await routeController.refresh();
 const routeState=routeController.getState().snapshot;
 assert.ok(routeState&&"route_id" in routeState);assert.equal(routeState.permissions.arrive,true);
 assert.ok(routeState.stops.some(s=>s.id===arrivalStop&&s.actual_sequence===null));
 const routeEventsBefore=sql("select count(*) from "+O+".route_events where route_id="+q(routeContext));
 const routeWritesBefore=writes;lostAck=true;
 await routeController.arrive(arrivalStop,"P07.3 signed HTTP recovery");
 const routePending=routeController.getState().pending;assert.ok(routePending);
 assert.equal(writes,routeWritesBefore+1);
 assert.equal(sql("select count(*) from "+O+".route_events where route_id="+q(routeContext)),String(Number(routeEventsBefore)+1));
 await routeController.recover();
 assert.equal(routeController.getState().pending,null);assert.equal(routeController.getState().confirmed,routePending.key);
 assert.equal(writes,routeWritesBefore+1);assert.equal(routeStore.size,0);
 assert.ok(routeController.getState().snapshot?.stops.some(s=>s.id===arrivalStop&&s.actual_sequence!==null));
 assert.equal(sql("select count(*) from "+O+".route_events where route_id="+q(routeContext)),String(Number(routeEventsBefore)+1));
 currentSession={actor:admin,token:ac};
 console.log("P07_ALL_MODULES_POSTGREST_PASS: dispatch, reception and reparto signed HTTP snapshots; least-privilege denial; driver ARRIVE controller, lost ACK receipt recovery without duplicate write");

 assert.deepEqual(ok(await list("DISPATCH",null,50,dc)).items,[]);
 sql("update public.driver_fleet_assignments set end_date=current_date where id="+q(old(11)));
 assert.deepEqual(ok(await list("REPARTO",null,50,dc)).items,[]);
 sql("update public.driver_fleet_assignments set end_date=null where id="+q(old(11))+"; update t2.operational_duties set revoked_at=clock_timestamp(),revoked_by="+q(admin)+" where profile_id="+q(driver)+" and duty_code='CHOFER'; delete from auth.sessions where id="+q(ds));
 denied(await list("REPARTO",null,50,dc));
 // The frontend refuses QA scopes in a productive composition.
 const catalogFetcher=async(url,options)=>{
  assert.equal(String(url),P07_PROJECT+"/rest/v1/rpc/p07_review_contexts");
  return fetch(base+"/rpc/p07_review_contexts",options);
 };
 const catalogConfig={enabled:true,projectUrl:P07_PROJECT,publishableKey:"sb_publishable_fixture",actor:admin,session,fetcher:catalogFetcher};
 const catalog=createP07ContextCatalog({...catalogConfig,expectedScope:"SYNTHETIC_QA"});
 assert.equal((await catalog("DISPATCH",null,1)).items[0].id,old(12));
 await assert.rejects(()=>createP07ContextCatalog({...catalogConfig,expectedScope:"PRODUCTIVE"})("DISPATCH"),/P07_CATALOG_UNAVAILABLE/);
 // A stale permission grant cannot leave the context listed.
 sql("update "+O+".grants set revoked_at=clock_timestamp() where actor="+q(admin)+" and load_id="+q(old(12))+" and operation='READ'");
 assert.deepEqual((await catalog("DISPATCH")).items.map(i=>i.id),[load]);
 assert.equal(sql("select has_function_privilege('anon','public.p07_review_contexts(text,uuid,integer)','EXECUTE') or has_function_privilege('service_role','public.p07_review_contexts(text,uuid,integer)','EXECUTE')"),"f");
 assert.equal(sql("select prosecdef from pg_proc where oid='public.p07_review_contexts(text,uuid,integer)'::regprocedure"),"f");
 console.log("P07_CONTEXT_CATALOG_HTTP_PASS: scoped pagination, no foreign contexts, live grant/duty/fleet/session revocation, productive scope rejects QA");
 sql("delete from auth.sessions where id="+q(sa));
 denied(await read(ac));denied(await write(ac));
 assert.equal(sql("select count(*) from "+O+".receipts where request_key="+q(key)),"1");
 console.log("P07_POSTGREST_HTTP_PASS: signed local JWT, actual HTTP RPC, RO/RW transaction modes, receipt/replay, bad signature/session denial, no hosted connection");
}finally{
 try{execFileSync("docker",["rm","-f",name],{stdio:"ignore"});}catch{}
 sql("alter role authenticator nologin password null; update "+G+".write_control set enabled=false,expires_at=clock_timestamp(); update "+G+".control set enabled=false,expires_at=clock_timestamp(); delete from auth.sessions where id in ("+vals(sa,so)+")");
}
