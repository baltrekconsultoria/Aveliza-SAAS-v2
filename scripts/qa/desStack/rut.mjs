// AVZ-INT-05: the delivery link on the accredited dispatch fixture: real Auth, PostgREST and SQL, synthetic data only.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {resolve} from 'node:path';
import {createServer} from 'vite';
import {installRut} from '../../ops/f2DesInstall.mjs';
import {parseReport,provisionScript} from '../../ops/f2DesQaProvision.mjs';

/** Installs the delivery chain and drives the dispatch up to the authorised departure of one truck with two orders. */
export async function rutFixture({psql,read,rpc,ok,login,uid,day,TRUCK,DRIVER,BUCKET,receipt='eval-receipt',configured=false}){
 if(!configured)installRut(file=>psql(read(resolve(file)),'postgres'));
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
 const {sources}=parseReport(psql(provisionScript({day,receipt,product:'PRODUCT-QA',category:'QA-CAT',transientRole:true}),'postgres'));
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
 if(!configured)psql(`begin;select set_config('request.jwt.claims','{"sub":"${uid(2)}"}',true);insert into public.f2_rut_driver_links(profile_id,driver_id) values('${uid(3)}','${DRIVER}');commit;`);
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

/** AVZ-ENTREGA-02B/03: a failed visit, the second visit that attends it, and the finish requested offline. */
export async function rutUnattended({rpc,login,uid,day,step,psql,BUCKET,stock}){
 const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent',optimizeDeps:{noDiscovery:true,include:[]}});
 try{
  const load=name=>vite.ssrLoadModule('/src/features/driverRepartoT2/mobile/'+name+'.ts');
  const ops=await load('operations'),store=await load('store'),sync=await load('sync'),server=await load('serverTransport'),outcome=await load('routeOutcome');
  const token=await login(3);let offline=false,lose='';const sent=[];
  const driverRpc=async(name,args)=>{
   if(offline)throw new Error('offline');
   if(name==='f2_rut_submit')sent.push(args.p_envelope);
   const r=await rpc(name,args,token);
   if(lose===name){lose='';throw new Error('reply lost');}
   return r.status===200?{data:r.data,error:null,status:200}:{data:null,error:r.data,status:r.status};
  };
  const fetchRoute=async()=>(await server.fetchRoutes(driverRpc,day)).routes[0];
  const route=await fetchRoute();
  const projection=server.projectionFromRoute(day,[uid(3),day,route.routeId].join('::'),route),backing=new Map(),open=()=>store.openMemoryStore(projection.driver.id,backing);
  let queue=open();const transport=server.serverTransport(driverRpc,day,projection);
  const settle=async()=>{await sync.recoverInterrupted(queue);const r=await sync.syncPending(queue,transport);return r.stopped?queue.route():server.settleRoute(driverRpc,day,queue,projection);};
  const session=()=>psql(`select md5(payload::text) from f2_eval_private.session_current where day='${day}';`),order=session();
  const close=(receipts=[])=>rpc('f2_rut_close_route',{p_day:day,p_route:route.routeId,p_request:randomUUID(),p_expected_receipts:receipts},token);
  const mark=(stop,reason,time=new Date().toISOString())=>rpc('f2_rut_mark_unattended',{p_day:day,p_route:route.routeId,p_stop:stop,p_request:randomUUID(),p_reason:reason,p_time:time},token);
  const quantities=b=>b.map(x=>[x.captureId,x.loaded,x.accepted,x.rejected,x.unpresented,x.pendingWarehouseReceipt]);
  const q=n=>({quantity:n,unit:'jabas',kg:null,birds:null,crates:null});
  const deliver=(stopId,line,photos)=>ops.registerOperation(queue,projection,{kind:'DELIVERY',stopId,lines:[line]},photos??[]);

  const blank=await mark('order:p','   ');assert.equal(blank.data.message,'RUT_UNATTENDED_INVALID',JSON.stringify(blank));
  assert.equal((await outcome.markUnattended(queue,projection,'order:p','  ')).ok,false);
  step('a failed visit needs a reason, on the device and on the server');

  const before=quantities((await fetchRoute()).balances),visited=new Date(Date.now()-60_000);
  assert.ok((await outcome.markUnattended(queue,projection,'order:p','Local cerrado',()=>visited)).ok);
  await settle();
  const marked=await fetchRoute();assert.deepEqual(quantities(marked.balances),before);assert.equal(marked.operations.length,0);
  assert.deepEqual(marked.unattended.map(u=>[u.stopId,u.reason,Date.parse(u.deviceTime)]),[['order:p','Local cerrado',visited.getTime()]]);
  const history=()=>psql(`select string_agg(u::text,';' order by stop_id) from f2_eval_private.rut_unattended_stops u where stop_id='order:p';`),original=history();
  step('the failed visit keeps time, reason and driver and moves no balance');

  offline=true;
  const tooMuch=await deliver('order:p',{lineId:'c2',accepted:q(4)});assert.equal(tooMuch.ok,false,'more than loaded must be refused on the device');
  // The other stop also fails once and is attended on a second visit, everything registered without connection.
  assert.ok((await outcome.markUnattended(queue,projection,'order:o','Sin responsable para recibir',()=>new Date(Date.now()-30_000))).ok);
  assert.match((await outcome.requestFinish(queue,projection)).state.finish.state,/pending/);
  assert.equal((await deliver('order:o',{lineId:'c1',accepted:q(3)})).ok,false,'a finishing route takes no new records');
  await outcome.resumeRoute(queue);
  const full=await deliver('order:o',{lineId:'c1',accepted:q(3)});assert.ok(full.ok,full.error);
  const canvasBytes=new Uint8Array([255,216,255,224,0,16,74,70,73,70,0,1,255,217]).buffer;
  const partial=await deliver('order:p',{lineId:'c2',accepted:q(2),rejected:q(1),reasons:[{text:'Producto golpeado',quantity:1}],photos:[{mime:'image/jpeg',size:canvasBytes.byteLength,takenAt:new Date().toISOString(),bytes:canvasBytes}]});assert.ok(partial.ok,partial.error);
  const intent=(await outcome.requestFinish(queue,projection)).state.finish;assert.equal(intent.state,'pending');
  await settle();queue.close();queue=open();
  const kept=await queue.route();assert.equal(kept.finish.requestId,intent.requestId);assert.deepEqual(kept.unattended.map(u=>u.state).sort(),['pending','synced']);
  step('offline, the second visits and the finish request survive a reload');

  offline=false;lose='f2_rut_submit';let state=await settle();assert.equal(state.finish.state,'pending');
  lose='f2_rut_mark_unattended';state=await settle();assert.equal(state.finish.state,'pending');
  lose='f2_rut_close_route';state=await settle();assert.equal(state.finish.state,'pending');
  queue.close();queue=open();state=await settle();
  assert.equal(state.finish.state,'confirmed',JSON.stringify([state,(await queue.list()).map(o=>[o.state,o.rejection,o.lastError])]));assert.equal(state.finish.requestId,intent.requestId);
  assert.equal(psql('select (select count(*) from f2_eval_private.rut_operations)||\':\'||(select count(*) from f2_eval_private.rut_unattended_stops)||\':\'||(select count(*) from f2_eval_private.rut_route_closures);'),'2:2:1');
  step('delivery first and its earlier failed visit afterwards both arrive; resends create no duplicates');

  assert.equal(history(),original);
  const after=await fetchRoute();
  assert.deepEqual(quantities(after.balances),[['c1',3,3,0,0,0],['c2',3,2,1,0,1]]);
  assert.equal(after.unattended.length,2);assert.equal(after.stops.length,2);
  assert.equal(session(),order);assert.equal(psql(`select physical_qty||':'||reserved_qty from t2.inventory_buckets where id='${BUCKET}';`),stock);
  step('second visits resolve the same orders (full and partial rejection); the original records and warehouse stock are unchanged');

  const again=structuredClone(sent.find(e=>e.stopId==='order:p'));again.operationId=randomUUID();again.seq+=10;
  const refused=await rpc('f2_rut_submit',{p_day:day,p_envelope:again},token);assert.equal(refused.data.code,'RUT_ROUTE_CLOSED',JSON.stringify(refused.data));
  step('no new delivery after the definitive closure');
  queue.close();
 }finally{await vite.close();}
}

/** A second visit cannot use more than the order\'s own accredited balance, even calling the server directly. */
export async function rutInsufficient({rpc,login,day,step}){
 const token=await login(3),route=(await rpc('f2_rut_route',{p_day:day},token)).data.routes[0];
 const marked=await rpc('f2_rut_mark_unattended',{p_day:day,p_route:route.routeId,p_stop:'order:p',p_request:randomUUID(),p_reason:'Local cerrado',p_time:new Date().toISOString()},token);assert.equal(marked.status,200,JSON.stringify(marked.data));
 const q=n=>({quantity:n,unit:'jabas',kg:null,birds:null,crates:n});
 const reply=await rpc('f2_rut_submit',{p_day:day,p_envelope:{protocol:2,operationId:randomUUID(),seq:1,deviceTime:new Date().toISOString(),kind:'DELIVERY',routeId:route.routeId,stopId:'order:p',photos:[],lines:[{orderId:'p',originLineId:'k',captureId:'c2',productCode:'PRODUCT-QA',presented:q(4),accepted:q(4),rejection:null}]}},token);
 assert.equal(reply.data.code,'RUT_QUANTITY_EXCEEDED',JSON.stringify(reply.data));step('a second visit above the accredited balance is refused by the server');
}
