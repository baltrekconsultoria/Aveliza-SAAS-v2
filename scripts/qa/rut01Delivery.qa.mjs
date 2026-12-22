// AVZ-RUT-01: reparto móvil · registro, persistencia, cola de sincronización y receptor simulado (almacén en memoria; IndexedDB real en rut01Idb).
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
try{
 const ops=await server.ssrLoadModule('/src/features/driverRepartoT2/mobile/operations.ts'),store=await server.ssrLoadModule('/src/features/driverRepartoT2/mobile/store.ts');
 const rx=await server.ssrLoadModule('/src/features/driverRepartoT2/mobile/receiver.ts'),sync=await server.ssrLoadModule('/src/features/driverRepartoT2/mobile/sync.ts');
 const A={id:'qa-driver-t2-001',name:'Chofer QA T2'},B={id:'qa-driver-t2-002',name:'Chofer QA B'},P=ops.projectionFor(A);
 const backing=new Map(),open=o=>store.openMemoryStore(o.id,backing);
 const bytes=(n,seed=1)=>{const b=new Uint8Array(n).map((_,i)=>(i*seed+7)%251);return b.buffer;};
 const clockAt=iso=>()=>new Date(iso);
 const L2='qa-sales-line-t2-002',L3='qa-sales-line-t2-003',S2='qa-stop-t2-002';
 const q=(quantity,unit,extra={})=>({quantity,unit,kg:null,birds:null,crates:null,...extra});
 const failure=async(p)=>{const r=await p;assert.equal(r.ok,false);return r.error;};

 // 1 · Registro sin conexión: validaciones sin tolerancias, fotografías obligatorias, hora del dispositivo, id único.
 let sA=await open(A);
 assert.match(await failure(ops.registerOperation(sA,P,{kind:'DELIVERY',stopId:S2,lineId:L2,outcome:'ENTREGADO',quantity:q(23,'unidades')},[])),/cantidad programada \(24 unidades\)/,'completa = lo programado, sin tolerancia');
 assert.match(await failure(ops.registerOperation(sA,P,{kind:'DELIVERY',stopId:S2,lineId:L2,outcome:'PARCIAL',quantity:q(24,'unidades'),reason:'x'},[{bytes:bytes(8),mime:'image/jpeg'}])),/menor que lo programado/);
 assert.match(await failure(ops.registerOperation(sA,P,{kind:'DELIVERY',stopId:S2,lineId:L2,outcome:'PARCIAL',quantity:q(10,'unidades')},[{bytes:bytes(8),mime:'image/jpeg'}])),/motivo de la entrega parcial/);
 assert.match(await failure(ops.registerOperation(sA,P,{kind:'DELIVERY',stopId:S2,lineId:L2,outcome:'RECHAZADO',quantity:q(0,'unidades'),reason:'Cliente no recibe'},[])),/rechazo requiere al menos una fotografía/);
 assert.equal((await sA.list()).length,0,'un registro inválido no deja nada');
 const t0='2026-12-21T13:05:07.000Z';
 const d1=await ops.registerOperation(sA,P,{kind:'DELIVERY',stopId:S2,lineId:L2,outcome:'ENTREGADO',quantity:q(24,'unidades',{kg:61.5,birds:48,crates:8})},[],{now:clockAt(t0)});
 assert.equal(d1.ok,true);assert.equal(d1.operation.state,'pending');assert.equal(d1.operation.deviceTime,t0);assert.equal(d1.operation.event.timestamp,t0);
 assert.match(d1.operation.id,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);assert.equal(d1.operation.event.id,d1.operation.id);
 assert.deepEqual([d1.operation.event.quantity.kg,d1.operation.event.quantity.birds,d1.operation.event.quantity.crates],[61.5,48,8],'kg, aves y jabas');
 assert.match(await failure(ops.registerOperation(sA,P,{kind:'DELIVERY',stopId:S2,lineId:L2,outcome:'ENTREGADO',quantity:q(24,'unidades')},[])),/Ya existe una entrega/);
 // Rechazo en la otra línea: exige foto; la cantidad entregada es cero.
 const rej=await ops.registerOperation(sA,P,{kind:'DELIVERY',stopId:S2,lineId:L3,outcome:'RECHAZADO',quantity:q(0,'jabas'),rejected:q(12,'jabas',{crates:12,kg:300}),reason:'Producto fuera de especificación'},[{bytes:bytes(2048,3),mime:'image/jpeg'}],{now:clockAt('2026-12-21T13:20:00.000Z')});
 assert.equal(rej.ok,true);assert.equal(rej.operation.event.quantity.quantity,0);assert.equal(rej.operation.awaitsContract,true);
 // El rechazo genera una devolución vinculada, con motivo y fotografía, que no mueve el saldo.
 const back=(await sA.list()).find(o=>o.returnOrigin==='RECHAZO');
 assert.deepEqual([back.event.kind,back.event.sourceDeliveryEventId,back.event.quantity.quantity,back.event.reason,back.photoIds.length,back.awaitsContract],['RETURN',rej.operation.id,12,'Producto fuera de especificación',1,true]);
 assert.equal(back.event.evidenceReference,back.photoIds[0]);assert.equal((await sA.photos(back.id)).length,1);assert.equal((await sA.photos(rej.operation.id)).length,0);
 const b3=ops.lineBalance(P,await sA.list(),L3);assert.deepEqual([b3.delivered,b3.returnedByCustomer,b3.available],[0,0,12],'lo rechazado sigue en el camión, una sola vez');assert.equal(ops.rejectedQuantity(await sA.list(),L3),12);
 // Devolución: foto, motivo, entrega de origen y no más de lo entregado.
 const ret={kind:'RETURN',stopId:S2,lineId:L2,sourceOperationId:d1.operation.id,quantity:q(4,'unidades',{kg:10})};
 assert.match(await failure(ops.registerOperation(sA,P,{...ret,reason:'Jaba mojada'},[])),/devolución requiere al menos una fotografía/);
 assert.match(await failure(ops.registerOperation(sA,P,ret,[{bytes:bytes(10),mime:'image/jpeg'}])),/motivo de la devolución/);
 assert.match(await failure(ops.registerOperation(sA,P,{...ret,quantity:q(25,'unidades'),reason:'x'},[{bytes:bytes(10),mime:'image/jpeg'}])),/excede lo entregado/);
 const r1=await ops.registerOperation(sA,P,{...ret,reason:'Jaba mojada'},[{bytes:bytes(4096,5),mime:'image/jpeg'},{bytes:bytes(1024,9),mime:'image/png'}],{now:clockAt('2026-12-21T13:30:00.000Z')});
 assert.equal(r1.ok,true);assert.equal(r1.operation.event.sourceDeliveryEventId,d1.operation.id);assert.equal(r1.operation.photoIds.length,2);
 // Recolocación: motivo y cliente receptor; pedido rápido con referencia única.
 assert.match(await failure(ops.registerOperation(sA,P,{kind:'RELOCATION',stopId:S2,lineId:L2,quantity:q(2,'unidades'),receiverCustomerId:'qa-customer-t2-003'},[])),/motivo de la recolocación/);
 const rel=await ops.registerOperation(sA,P,{kind:'RELOCATION',stopId:S2,lineId:L2,quantity:q(3,'unidades'),receiverCustomerId:'qa-customer-t2-003',reason:'Cliente nuevo pidió producto'},[]);
 assert.equal(rel.ok,true);assert.equal(rel.operation.event.quickOrder,true);assert.match(rel.operation.event.receiverOrderReference,/^RECOLOCACION-[0-9A-F]{8}$/);
 assert.deepEqual((await sA.list()).map(o=>o.seq),[1,2,3,4,5],'orden de registro');
 const bal=ops.lineBalance(P,await sA.list(),L2);assert.deepEqual([bal.loaded,bal.delivered,bal.returnedByCustomer,bal.relocated,bal.available],[24,24,4,3,1]);
 assert.equal(new Set((await sA.list()).map(o=>o.id)).size,5,'identificadores únicos');

 // 2 · Reenvío del mismo formulario: mismo id, sin duplicar.
 const again=await ops.registerOperation(sA,P,{kind:'DELIVERY',stopId:S2,lineId:L2,outcome:'ENTREGADO',quantity:q(24,'unidades')},[],{id:d1.operation.id});
 assert.equal(again.duplicate,true);assert.equal((await sA.list()).length,5);

 assert.equal((await ops.registerOperation(sA,P,{kind:'DELIVERY',stopId:S2,lineId:L3,outcome:'RECHAZADO',quantity:q(0,'jabas'),rejected:q(12,'jabas'),reason:'x'},[],{id:rej.operation.id})).duplicate,true);assert.equal((await sA.list()).length,5,'reenviar el rechazo no crea otra devolución');

 // 3 · Cerrar y volver a abrir: operaciones y fotografías idénticas.
 sA.close();sA=await open(A);
 const reopened=await sA.list();assert.equal(reopened.length,5);assert.ok(reopened.every(o=>o.state==='pending'));
 const ph=await sA.photos(r1.operation.id);assert.equal(ph.length,2);assert.deepEqual([...new Uint8Array(ph.find(p=>p.id===r1.operation.photoIds[0]).bytes)],[...new Uint8Array(bytes(4096,5))],'los bytes de la fotografía se conservan');
 assert.equal((await sA.photos(back.id))[0].mime,'image/jpeg');

 // 4 · Aislamiento entre usuarios.
 const sB=await open(B);assert.equal((await sB.list()).length,0);assert.equal(await sB.get(d1.operation.id),null);
 await assert.rejects(()=>sB.add({...d1.operation,id:'x'},[]),/otro usuario/);
 await sB.update(d1.operation.id,{state:'rejected'});assert.equal((await sA.get(d1.operation.id)).state,'pending','otro usuario no modifica mis operaciones');
 const PB=ops.projectionFor(B),bb=await ops.registerOperation(sB,PB,{kind:'DELIVERY',stopId:S2,lineId:L2,outcome:'ENTREGADO',quantity:q(24,'unidades')},[]);assert.equal(bb.ok,true,'cada usuario tiene su propio saldo');assert.equal((await sA.list()).length,5);

 // 5 · Sin conexión: la sincronización falla, todo queda pendiente con sus fotografías.
 const receiver=new rx.SimulatedDeliveryReceiver(),tA=receiver.transportFor(A.id);
 receiver.mode='offline';
 let res=await sync.syncPending(sA,tA);
 assert.deepEqual([res.synced,res.stopped],[0,'sin conexión']);assert.equal(res.attempted,1,'se detiene en el primer fallo para conservar el orden');
 let list=await sA.list();assert.ok(list.every(o=>o.state==='pending'));assert.equal(list[0].attempts,1);assert.match(list[0].lastError,/Sin conexión/);assert.equal((await sA.photos(r1.operation.id)).length,2);assert.equal(receiver.received.size,0);

 // 6 · Recuperación de conexión: se envía todo en orden, una sola vez; las fotos locales se liberan.
 receiver.mode='online';
 const [x,y]=await Promise.all([sync.syncPending(sA,tA),sync.syncPending(sA,tA)]);assert.equal(x,y,'dos disparos simultáneos comparten una sola tanda');
 assert.equal(x.synced,3);list=await sA.list();assert.ok(list.filter(o=>!o.awaitsContract).every(o=>o.state==='synced'&&o.receiptId&&o.syncedAt));
 assert.deepEqual(list.filter(o=>o.awaitsContract).map(o=>o.state),['pending','pending'],'el protocolo 1 no las puede expresar: no se envían');assert.equal((await sA.photos(back.id)).length,1,'su fotografía se conserva');
 assert.equal(receiver.receivedFor(A.id).length,3);assert.deepEqual(receiver.receivedFor(A.id).map(r=>r.envelope.seq),[1,4,5],'orden de registro');
 assert.equal((await sA.photos(r1.operation.id)).length,0,'ya enviadas: se libera el espacio del dispositivo');
 const sent=receiver.receivedFor(A.id).find(r=>r.envelope.operationId===r1.operation.id).envelope;assert.equal(sent.photos.length,2);assert.equal(sent.photos[0].bytes.byteLength,4096);assert.equal(sent.deviceTime,'2026-12-21T13:30:00.000Z');

 // 7 · Reenvío de la misma operación: el receptor no duplica.
 const attemptsBefore=receiver.attempts;
 await sA.update(d1.operation.id,{state:'pending'});
 res=await sync.syncPending(sA,tA);assert.equal(res.synced,1);assert.equal(receiver.receivedFor(A.id).length,3,'sin duplicados');assert.equal(receiver.attempts,attemptsBefore+1);
 // El mismo identificador de otro usuario no es un duplicado del mío.
 const sB2=await open(B);
 // Mismo id con otro contenido: conflicto.
 const conflict=await receiver.transportFor(A.id).send({...sent,quantity:{...sent.quantity,quantity:99}});assert.equal(conflict.status,'rejected');assert.match(conflict.reason,/otro contenido/);
 assert.equal((await receiver.transportFor(B.id).send({...sent})).status,'accepted','la clave de idempotencia es por usuario');

 // 8 · Respuesta perdida tras guardar en el receptor: queda pendiente y el reintento no duplica.
 const g=await ops.registerOperation(sA,P,{kind:'DELIVERY',stopId:'qa-stop-t2-001',lineId:'qa-sales-line-t2-001',outcome:'ENTREGADO',quantity:q(40,'unidades')},[]);
 const n0=receiver.receivedFor(A.id).length;receiver.loseResponses=1;
 res=await sync.syncPending(sA,tA);assert.equal(res.stopped,'sin conexión');assert.equal(receiver.receivedFor(A.id).length,n0+1,'el receptor sí la guardó');
 assert.equal((await sA.get(g.operation.id)).state,'pending');assert.match((await sA.get(g.operation.id)).lastError,/respuesta/);
 res=await sync.syncPending(sA,tA);assert.equal(res.synced,1);assert.equal(receiver.receivedFor(A.id).length,n0+1,'el reintento fue reconocido como duplicado');assert.equal((await sA.get(g.operation.id)).state,'synced');

 // 9 · Interrupción durante la sincronización (la app se cierra con la operación «sincronizando»).
 const h=await ops.registerOperation(sA,P,{kind:'RELOCATION',stopId:'qa-stop-t2-003',lineId:'qa-sales-line-t2-004',quantity:q(2,'unidades'),receiverCustomerId:'qa-customer-t2-001',receiverOrderId:'qa-sales-order-t2-001',reason:'Faltaba producto'},[]);
 await sA.update(h.operation.id,{state:'syncing',attempts:1});sA.close();
 sA=await open(A);assert.equal((await sA.get(h.operation.id)).state,'syncing');
 assert.equal(await sync.recoverInterrupted(sA),1);assert.equal((await sA.get(h.operation.id)).state,'pending');
 res=await sync.syncPending(sA,tA);assert.equal(res.synced,1);

 // 10 · Rechazo: definitivo para esa operación, no frena a las demás, no cuenta para el saldo y puede reintentarse a propósito.
 receiver.rejectIf=e=>e.kind==='RETURN'?'Devolución fuera de plazo (simulada)':null;
 const i1=await ops.registerOperation(sA,P,{kind:'RETURN',stopId:'qa-stop-t2-001',lineId:'qa-sales-line-t2-001',sourceOperationId:g.operation.id,quantity:q(1,'unidades'),reason:'Empaque roto'},[{bytes:bytes(300),mime:'image/jpeg'}]);
 const i2=await ops.registerOperation(sA,P,{kind:'RELOCATION',stopId:'qa-stop-t2-003',lineId:'qa-sales-line-t2-004',quantity:q(1,'unidades'),receiverCustomerId:'qa-customer-t2-001',reason:'Pedido adicional'},[]);
 const before=ops.lineBalance(P,await sA.list(),'qa-sales-line-t2-001').available;
 res=await sync.syncPending(sA,tA);assert.deepEqual([res.synced,res.rejected,res.stopped],[1,1,null]);
 const rj=await sA.get(i1.operation.id);assert.equal(rj.state,'rejected');assert.match(rj.rejection,/fuera de plazo/);assert.equal((await sA.get(i2.operation.id)).state,'synced');
 assert.equal((await sA.photos(i1.operation.id)).length,1,'una operación rechazada conserva su evidencia');
 assert.equal(ops.lineBalance(P,await sA.list(),'qa-sales-line-t2-001').available,before-1,'la devolución rechazada ya no suma al saldo local');
 res=await sync.syncPending(sA,tA);assert.equal(res.attempted,0,'una rechazada no se reenvía sola');
 await sync.retryRejected(sA,i1.operation.id);assert.equal((await sA.get(i1.operation.id)).state,'pending');
 res=await sync.syncPending(sA,tA);assert.equal(res.rejected,1,'si el motivo persiste vuelve a rechazarse');
 receiver.rejectIf=null;await sync.retryRejected(sA,i1.operation.id);res=await sync.syncPending(sA,tA);assert.equal(res.synced,1);assert.equal((await sA.get(i1.operation.id)).state,'synced');

 // 11 · Un error transitorio distinto de la red también deja pendiente y detiene la tanda.
 const j=await ops.registerOperation(sA,P,{kind:'RELOCATION',stopId:'qa-stop-t2-003',lineId:'qa-sales-line-t2-004',quantity:q(1,'unidades'),receiverCustomerId:'qa-customer-t2-002',reason:'Prueba'},[]);
 res=await sync.syncPending(sA,{send:async()=>{throw new Error('HTTP 503');}});assert.equal(res.stopped,'error transitorio');assert.equal((await sA.get(j.operation.id)).state,'pending');assert.match((await sA.get(j.operation.id)).lastError,/503/);

 // 13 · Acuse sin recibo: no hay recepción confirmada; la fotografía no se borra.
 const C={id:'qa-driver-t2-003',name:'Chofer QA C'},PC=ops.projectionFor(C),sC=await open(C),L4='qa-sales-line-t2-004',S3='qa-stop-t2-003';
 const full=await ops.registerOperation(sC,PC,{kind:'DELIVERY',stopId:S2,lineId:L2,outcome:'ENTREGADO',quantity:q(24,'unidades')},[{bytes:bytes(64),mime:'image/jpeg'}]);
 res=await sync.syncPending(sC,{send:async()=>({status:'accepted',receiptId:null})});assert.equal(res.synced,0);assert.equal((await sC.get(full.operation.id)).state,'pending');assert.equal((await sC.photos(full.operation.id)).length,1);
 // 14 · Parcial: aceptado y rechazado del mismo producto; solo lo aceptado descuenta y la recolocación no pide autorización.
 const part=(accepted,rejected,photos=[{bytes:bytes(32),mime:'image/jpeg'}])=>ops.registerOperation(sC,PC,{kind:'DELIVERY',stopId:S3,lineId:L4,outcome:'PARCIAL',quantity:q(accepted,'unidades'),...(rejected===null?{}:{rejected:q(rejected,'unidades')}),reason:'Empaque dañado'},photos);
 assert.match(await failure(part(10,null)),/cantidad rechazada/);assert.match(await failure(part(10,0)),/cantidad rechazada/);assert.match(await failure(part(10,9)),/supera lo programado/);assert.match(await failure(part(10,5,[])),/rechazo requiere al menos una fotografía/);
 const p=await part(10,5),pBack=(await sC.list()).find(o=>o.returnOrigin==='RECHAZO');assert.equal(p.ok,true);assert.equal(pBack.event.sourceDeliveryEventId,p.operation.id);
 assert.equal(ops.lineBalance(PC,await sC.list(),L4).available,8,'18 − 10 aceptadas; las 5 rechazadas no se restan ni se suman');
 const original=JSON.stringify(await sC.get(pBack.id)),relocate=n=>ops.registerOperation(sC,PC,{kind:'RELOCATION',stopId:S3,lineId:L4,quantity:q(n,'unidades'),receiverCustomerId:'qa-customer-t2-001',reason:'Otro cliente lo recibe'},[]);
 assert.match(await failure(relocate(9)),/excede el saldo/);assert.equal((await relocate(8)).ok,true);assert.equal(ops.lineBalance(PC,await sC.list(),L4).available,0);
 assert.equal(JSON.stringify(await sC.get(pBack.id)),original,'la devolución original no se reescribe al recolocar');
 // Una devolución posterior sobre una entrega retenida también espera.
 const later=await ops.registerOperation(sC,PC,{kind:'RETURN',stopId:S3,lineId:L4,sourceOperationId:p.operation.id,quantity:q(1,'unidades'),reason:'Cambio'},[{bytes:bytes(16),mime:'image/jpeg'}]);assert.equal(later.operation.awaitsContract,true);assert.equal(later.operation.returnOrigin,undefined);assert.equal(ops.lineBalance(PC,await sC.list(),L4).available,1);
 assert.equal(sync.heldCount(await sC.list()),3);assert.equal(sync.pendingCount(await sC.list()),2);
 const rc=new rx.SimulatedDeliveryReceiver();res=await sync.syncPending(sC,rc.transportFor(C.id));assert.equal(res.synced,2);assert.deepEqual(rc.receivedFor(C.id).map(r=>r.envelope.kind),['DELIVERY','RELOCATION']);assert.equal((await sC.photos(pBack.id)).length,1);

 // 12 · La cola no guarda credenciales ni identidad de sesión.
 const dump=JSON.stringify([await sA.list(),receiver.receivedFor(A.id).map(r=>({...r.envelope,photos:r.envelope.photos.map(p=>p.id)}))]);
 assert.doesNotMatch(dump,/token|password|passwd|authorization|bearer|apikey|api_key|secret|cookie|jwt/i);
 assert.deepEqual(Object.keys(await sA.get(j.operation.id)).sort(),['attempts','deviceTime','event','id','lastAttemptAt','lastError','ownerId','photoIds','receiptId','rejection','seq','state','syncedAt']);
 assert.ok(!('actor' in receiver.receivedFor(A.id)[0].envelope)&&!('ownerId' in receiver.receivedFor(A.id)[0].envelope),'el sobre no declara identidad: la pone el servidor desde la sesión');
 void sB2;
 console.log('F2_RUT01_DELIVERY_PASS: offline registration, validation without tolerances, persistence, per-user isolation, queue, idempotent resend, interruption, rejection and recovery');
}finally{await server.close();}
