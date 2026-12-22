// AVZ-INT-05: the delivery link on the accredited dispatch fixture: real Auth, PostgREST and SQL, synthetic data only.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {resolve} from 'node:path';
import {createServer} from 'vite';
import {installRut} from '../../ops/f2DesInstall.mjs';
import {parseReport,provisionScript} from '../../ops/f2DesQaProvision.mjs';

/** Installs the delivery chain and drives the dispatch up to the authorised departure of one truck with two orders. */
export async function rutFixture({psql,read,rpc,ok,login,uid,day,TRUCK,DRIVER,BUCKET}){
 installRut(file=>psql(read(resolve(file)),'postgres'));
 psql(`create or replace function public.p07_verified_order_scope_v1(date,text) returns boolean language sql stable as $$select $2 in ('o','p','101','102','103')$$;
  notify pgrst,'reload schema';`);
 await sleep(1500);
 // The same reference the order reader records before an assignment can be saved.
 const line=(orderId,lineId)=>({orderId,lineId,unit:'JABAS',quantity:3,male:2,female:1,product:'Pollo Brasa',bird:'Pollo',supplier:null});
 psql(`select public.f2_eval_record_order_limits('${uid(2)}','${day}','["o","p"]','${JSON.stringify([line('o','j'),line('p','k')])}');`);
 const token=await login(2);
 const revision=async()=>(await ok(rpc('f2_eval_session_load',{p_day:day},token))).revision;
 const save=async payload=>ok(rpc('f2_eval_session_save',{p_day:day,p_expected:await revision(),p_request:randomUUID(),p_payload:payload},token));
 const document={plans:[{id:'a',orderId:'o',lineId:'j',trailer:'T2-A',crates:3,male:2,female:1},{id:'b',orderId:'p',lineId:'k',trailer:'T2-A',crates:3,male:2,female:1}],
  captures:[],origins:[],trailers:['T2-A'],history:[],trailerVehicles:{'T2-A':`t2:${TRUCK}`}};
 await save(document);
 document.history=[{sequence:1,action:'Confirmación de camión',reason:'T2-A',before:null,after:null,at:'2026-12-18T10:00:00Z'}];
 await save(document);
 const {sources}=parseReport(psql(provisionScript({day,receipt:'eval-receipt',product:'PRODUCT-QA',category:'QA-CAT',transientRole:true}),'postgres'));
 const capture=(id,plan,orderId,lineId,label,customer)=>({id,assignmentId:plan,trailer:'T2-A',orderId,lineId,crates:3,net:30,source:'simulator',assignmentLabel:label,customer});
 document.captures=[capture('c1','a','o','j','101 · Pollo Brasa','Cliente QA Norte'),capture('c2','b','p','k','102 · Pollo Brasa','Cliente QA Centro')];
 await save(document);
 for(const c of document.captures){
  const source=sources.find(s=>s.orderId===c.orderId).sourceId;
  await ok(rpc('f2_eval_bind_synthetic_source',{p_day:day,p_capture:c.id,p_source:source},token));
 }
 document.lists=[{code:'L-1',customer:'Cliente QA Norte',captureIds:['c1'],closedAt:'2026-12-01T12:00:00Z'},{code:'L-2',customer:'Cliente QA Centro',captureIds:['c2'],closedAt:'2026-12-01T12:05:00Z'}];
 await save(document);
 for(const list of ['L-1','L-2'])await ok(rpc('f2_eval_emit_ticket',{p_day:day,p_expected:await revision(),p_request:randomUUID(),p_list:list,p_module:'M1'},token));
 await ok(rpc('f2_eval_close_load',{p_day:day,p_expected:await revision(),p_request:randomUUID(),p_truck:'T2-A',p_driver:DRIVER,p_reasons:{}},token));
 psql(`insert into f2_eval_private.des_exit_scope(actor,day,expires_at) values('${uid(2)}','${day}',now()+interval '12 hours') on conflict do nothing;`);
 await ok(rpc('f2_eval_authorize_departure',{p_day:day,p_expected:await revision(),p_request:randomUUID(),p_truck:'T2-A'},token));
 // The driver's account is linked by an administrator to the T2 driver of the closure.
 psql(`begin;select set_config('request.jwt.claims','{"sub":"${uid(2)}"}',true);insert into public.f2_rut_driver_links(profile_id,driver_id) values('${uid(3)}','${DRIVER}');commit;`);
 return {stock:psql(`select physical_qty||':'||reserved_qty from t2.inventory_buckets where id='${BUCKET}';`)};
}

/** The application's own client (queue, rules, transport and close) against the running services. */
export async function rutWalkthrough({rpc,login,uid,day,step,psql,BUCKET,stock}){
 const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent',optimizeDeps:{noDiscovery:true,include:[]}});
 try{
  const load=name=>vite.ssrLoadModule('/src/features/driverRepartoT2/mobile/'+name+'.ts');
  const ops=await load('operations'),store=await load('store'),sync=await load('sync'),server=await load('serverTransport');
  const token=await login(3);let offline=false,loseReply=false;
  const driverRpc=async(name,args)=>{
   if(offline)throw new Error('offline');
   const r=await rpc(name,args,token);
   if(loseReply&&name==='f2_rut_submit'){loseReply=false;throw new Error('reply lost');}
   return r.status===200?{data:r.data,error:null,status:200}:{data:null,error:r.data,status:r.status};
  };
  const route=(await server.fetchRoutes(driverRpc,day)).routes[0];
  assert.equal(route.qaReady,true);assert.deepEqual(route.stops.map(s=>s.stopId),['order:o','order:p']);
  assert.ok(route.stops.every(s=>s.products.every(p=>p.productCodeSource==='synthetic-receipt'&&p.productCode==='PRODUCT-QA')));
  const other=await rpc('f2_rut_route',{p_day:day},await login(5));assert.ok(other.status>=400&&other.data.message==='RUT_ROUTE_DENIED',JSON.stringify(other));
  step('the linked driver reads the departed truck as QA-ready, one stop per order; another account is denied');
  const projection=server.projectionFromRoute(day,[uid(3),day,route.routeId].join('::'),route),backing=new Map(),open=()=>store.openMemoryStore(projection.driver.id,backing);
  let queue=open();const transport=server.serverTransport(driverRpc,day,projection),send=()=>sync.syncPending(queue,transport);
  const q=n=>({quantity:n,unit:'jabas',kg:null,birds:null,crates:null}),photos=[{bytes:new Uint8Array([255,216,255,224,1,2,3,4,255,217]).buffer,mime:'image/jpeg'}];
  const register=async input=>{const r=await ops.registerOperation(queue,projection,input,[]);assert.ok(r.ok,r.error);return r.operation;};
  offline=true;
  const first=await register({kind:'DELIVERY',stopId:'order:o',lines:[{lineId:'c1',accepted:q(2),rejected:q(1),reasons:[{text:'Jaba golpeada',quantity:1}],photos}]});
  let result=await send();assert.equal(result.stopped,'sin conexión');
  const back=(await queue.list()).find(o=>o.returnOrigin==='RECHAZO');assert.equal((await queue.photos(back.id)).length,1);
  assert.match((await server.closeBlockers(queue,projection,route)).join(' '),/pendientes o retenidas.*sin acuse/);
  step('partial delivery with rejection and photo registered offline; nothing is lost and the route cannot close');
  offline=false;loseReply=true;result=await send();assert.equal(result.stopped,'sin conexión');assert.equal((await queue.photos(back.id)).length,1);
  queue.close();queue=open();await sync.recoverInterrupted(queue);
  result=await send();assert.equal(result.synced,1,JSON.stringify([result,(await queue.list()).map(o=>[o.state,o.rejection,o.lastError])]));
  assert.equal((await server.fetchRoutes(driverRpc,day)).routes[0].operations.length,1);assert.equal((await queue.photos(back.id)).length,0);
  step('after a lost reply and a reload the same envelope is acknowledged once; the local photo goes only then');
  await register({kind:'RELOCATION',stopId:'order:o',lineId:'c1',quantity:q(1),source:back.id,receiverCustomerId:'order:p',receiverOrderId:'p',reason:'Cliente Centro la recibe'});
  result=await send();assert.equal(result.synced,1,JSON.stringify([result,(await queue.list()).map(o=>[o.state,o.rejection,o.lastError])]));
  step('the rejected crate is relocated to another order from its original return');
  const short=await ops.registerOperation(queue,projection,{kind:'DELIVERY',stopId:'order:p',lines:[{lineId:'c2',accepted:q(2)}]},[]);
  assert.match(short.error,/diferencia/);
  const half=(await server.fetchRoutes(driverRpc,day)).routes[0];
  assert.match((await server.closeBlockers(queue,projection,half)).join(' '),/1 parada\(s\) sin resultado/);
  // The server refuses on its own, even with the exact receipts and no screen in between.
  const forced=await rpc('f2_rut_close_route',{p_day:day,p_route:half.routeId,p_request:randomUUID(),p_expected_receipts:half.operations.map(o=>o.receiptId)},token);
  assert.equal(forced.status,409,JSON.stringify(forced));assert.equal(forced.data.message,'RUT_STOPS_PENDING');
  step('a route with a pending stop cannot be closed, not even by calling the server directly');
  await register({kind:'DELIVERY',stopId:'order:p',lines:[{lineId:'c2',accepted:q(0),rejected:q(2),reasons:[{text:'Cliente no conforme',quantity:2}],differenceReason:'El cliente pidió una jaba menos',photos}]});
  result=await send();assert.equal(result.synced,1,JSON.stringify([result,(await queue.list()).map(o=>[o.state,o.rejection,o.lastError])]));
  step('a short, fully rejected delivery needs its reason and resolves the stop');
  const request=randomUUID(),closed=await server.closeRoute(driverRpc,day,queue,projection,request);assert.ok(closed.ok,JSON.stringify(closed));assert.equal(closed.pendingWarehouseReceipt,true);
  const again=await server.closeRoute(driverRpc,day,queue,projection,request);assert.equal(again.ok&&again.replayed,true,JSON.stringify(again));
  const after=(await server.fetchRoutes(driverRpc,day)).routes[0];
  assert.equal(after.routeClosure.inventoryApplied,false);assert.equal(after.operations.length,3);
  assert.deepEqual(after.balances.map(b=>[b.captureId,b.loaded,b.accepted,b.rejected,b.relocated,b.physicalRemaining]),[['c1',3,2,1,1,0],['c2',3,0,2,0,3]]);
  assert.equal(psql(`select physical_qty||':'||reserved_qty from t2.inventory_buckets where id='${BUCKET}';`),stock);
  step('route closed once on reconciled receipts and balances; the returns await warehouse reception and stock is untouched');
  queue.close();
 }finally{await vite.close();}
}

/** AVZ-ENTREGA-02B: a stop not attended, the finish requested offline, and both sent after a reload. */
export async function rutUnattended({rpc,login,uid,day,step,psql,BUCKET,stock}){
 const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent',optimizeDeps:{noDiscovery:true,include:[]}});
 try{
  const load=name=>vite.ssrLoadModule('/src/features/driverRepartoT2/mobile/'+name+'.ts');
  const ops=await load('operations'),store=await load('store'),sync=await load('sync'),server=await load('serverTransport'),outcome=await load('routeOutcome');
  const token=await login(3);let offline=false,lose='';
  const driverRpc=async(name,args)=>{
   if(offline)throw new Error('offline');
   const r=await rpc(name,args,token);
   if(lose===name){lose='';throw new Error('reply lost');}
   return r.status===200?{data:r.data,error:null,status:200}:{data:null,error:r.data,status:r.status};
  };
  const route=(await server.fetchRoutes(driverRpc,day)).routes[0];
  const projection=server.projectionFromRoute(day,[uid(3),day,route.routeId].join('::'),route),backing=new Map(),open=()=>store.openMemoryStore(projection.driver.id,backing);
  let queue=open();const transport=server.serverTransport(driverRpc,day,projection);
  const settle=async()=>{await sync.recoverInterrupted(queue);const r=await sync.syncPending(queue,transport);return r.stopped?queue.route():server.settleRoute(driverRpc,day,queue,projection);};
  const session=()=>psql(`select md5(payload::text) from f2_eval_private.session_current where day='${day}';`),order=session();
  const close=(receipts=[])=>rpc('f2_rut_close_route',{p_day:day,p_route:route.routeId,p_request:randomUUID(),p_expected_receipts:receipts},token);
  const mark=(stop,reason)=>rpc('f2_rut_mark_unattended',{p_day:day,p_route:route.routeId,p_stop:stop,p_request:randomUUID(),p_reason:reason},token);

  const blank=await mark('order:p','   ');assert.equal(blank.data.message,'RUT_UNATTENDED_INVALID',JSON.stringify(blank));
  assert.equal((await outcome.markUnattended(queue,projection,'order:p','  ')).ok,false);
  step('a stop without attention needs a reason, on the device and on the server');
  offline=true;
  const q=n=>({quantity:n,unit:'jabas',kg:null,birds:null,crates:null});
  const delivery=await ops.registerOperation(queue,projection,{kind:'DELIVERY',stopId:'order:o',lines:[{lineId:'c1',accepted:q(3)}]},[]);assert.ok(delivery.ok,delivery.error);
  assert.match((await outcome.requestFinish(queue,projection)).error,/sin resultado/);
  assert.ok((await outcome.markUnattended(queue,projection,'order:p','Local cerrado')).ok);
  assert.equal((await ops.registerOperation(queue,projection,{kind:'DELIVERY',stopId:'order:p',lines:[{lineId:'c2',accepted:q(3)}]},[])).ok,false);
  const intent=(await outcome.requestFinish(queue,projection)).state.finish;assert.equal(intent.state,'pending');
  await settle();
  queue.close();queue=open();
  const kept=await queue.route();assert.equal(kept.finish.requestId,intent.requestId);assert.equal(kept.finish.state,'pending');assert.equal(kept.unattended[0].state,'pending');
  step('offline, the delivery, the unattended stop and the finish request survive a reload and are not a closure');
  offline=false;
  const early=await close();assert.equal(early.status,409,JSON.stringify(early));assert.equal(early.data.message,'RUT_STOPS_PENDING');
  lose='f2_rut_mark_unattended';let state=await settle();
  assert.equal(state.unattended[0].state,'pending');assert.equal(state.finish.state,'pending');assert.match(state.finish.problems.join(' '),/sin enviar/);
  const half=(await server.fetchRoutes(driverRpc,day)).routes[0];
  assert.deepEqual(half.unattended.map(u=>[u.stopId,u.reason]),[['order:p','Local cerrado']]);
  lose='f2_rut_close_route';state=await settle();
  assert.equal(state.unattended[0].state,'synced');assert.equal(state.finish.state,'pending');
  queue.close();queue=open();state=await settle();
  assert.equal(state.finish.state,'confirmed',JSON.stringify(state.finish));assert.equal(state.finish.requestId,intent.requestId);
  assert.equal(psql('select (select count(*) from f2_eval_private.rut_operations)||\':\'||(select count(*) from f2_eval_private.rut_unattended_stops)||\':\'||(select count(*) from f2_eval_private.rut_route_closures);'),'1:1:1');
  step('after lost replies and reloads the same requests are resent: one delivery, one unattended stop, one closure');
  const after=(await server.fetchRoutes(driverRpc,day)).routes[0];
  assert.deepEqual(after.balances.map(b=>[b.captureId,b.loaded,b.accepted,b.rejected,b.returned,b.unpresented,b.pendingWarehouseReceipt]),[['c1',3,3,0,0,0,0],['c2',3,0,0,0,3,3]]);
  assert.equal(after.routeClosure.inventoryApplied,false);assert.equal(after.routeClosure.pendingWarehouseReceipt,true);
  assert.equal(session(),order);assert.equal(psql(`select physical_qty||':'||reserved_qty from t2.inventory_buckets where id='${BUCKET}';`),stock);
  step('the unattended order keeps its quantity and assignment, the crates stay on the truck and warehouse stock is untouched');
  queue.close();
 }finally{await vite.close();}
}
