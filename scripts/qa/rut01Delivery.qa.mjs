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
 const PHOTO=[{bytes:bytes(32),mime:'image/jpeg'}];
 const line=(lineId,accepted,unit,extra={})=>({lineId,accepted:q(accepted,unit),...extra});
 const attend=(st,who,stopId,lines,extra=[],opts={})=>ops.registerOperation(st,who,{kind:'DELIVERY',stopId,lines},extra,opts);
 const failure=async(p)=>{const r=await p;assert.equal(r.ok,false);return r.error;};

 // 1 · Registro sin conexión: validaciones sin tolerancias, fotografías obligatorias, hora del dispositivo, id único.
 let sA=await open(A);
 const rejected12={rejected:q(12,'jabas',{crates:12,kg:300}),reason:'Producto fuera de especificación',photos:[{bytes:bytes(2048,3),mime:'image/jpeg'}]};
 assert.match(await failure(attend(sA,P,S2,[line(L2,25,'unidades')])),/supera lo que hay en el camión \(24/);
 assert.match(await failure(attend(sA,P,S2,[line(L3,0,'jabas',{rejected:q(12,'jabas'),photos:PHOTO})])),/motivo del rechazo/);
 assert.match(await failure(attend(sA,P,S2,[line(L3,0,'jabas',{rejected:q(12,'jabas'),reason:'x'})])),/rechazo requiere al menos una fotografía/);
 assert.match(await failure(attend(sA,P,S2,[line(L2,0,'unidades'),line(L3,0,'jabas')])),/al menos una cantidad/);
 assert.match(await failure(attend(sA,P,S2,[line(L2,1,'unidades'),line(L2,1,'unidades')])),/una sola vez/);
 // Si un producto es inválido no se guarda nada de la atención.
 assert.match(await failure(attend(sA,P,S2,[line(L2,24,'unidades'),line(L3,1.5,'jabas')])),/números válidos en jabas/);
 assert.equal((await sA.list()).length,0,'un registro inválido no deja nada');
 // Una sola atención con los dos productos: uno aceptado y el otro rechazado con su devolución.
 const t0='2026-12-21T13:05:07.000Z';
 const d1=await attend(sA,P,S2,[{lineId:L2,accepted:q(24,'unidades',{kg:61.5,birds:48,crates:8}),presented:q(24,'unidades')},line(L3,0,'jabas',rejected12)],[],{now:clockAt(t0)});
 assert.equal(d1.ok,true);assert.equal(d1.operation.state,'pending');assert.equal(d1.operation.deviceTime,t0);assert.equal(d1.operation.event.timestamp,t0);
 assert.match(d1.operation.id,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);assert.equal(d1.operation.event.id,d1.operation.id);assert.equal(d1.operation.presented.quantity,24);
 assert.deepEqual([d1.operation.event.quantity.kg,d1.operation.event.quantity.birds,d1.operation.event.quantity.crates],[61.5,48,8],'kg, aves y jabas');
 assert.match(await failure(attend(sA,P,S2,[line(L2,0,'unidades',{presented:q(1,'unidades')})])),/Ya existe una atención/);
 const first=await sA.list(),rej=first.find(o=>o.event.originLineId===L3&&o.event.kind==='DELIVERY'),back=first.find(o=>o.returnOrigin==='RECHAZO');
 assert.deepEqual([first.length,rej.event.quantity.quantity,rej.event.outcome,new Set(first.map(o=>o.attentionId)).size],[3,0,'RECHAZADO',1]);
 // El rechazo genera una devolución vinculada, con motivo y fotografía, que no mueve el saldo.
 assert.deepEqual([back.event.kind,back.event.sourceDeliveryEventId,back.event.quantity.quantity,back.event.reason,back.photoIds.length],['RETURN',rej.id,12,'Producto fuera de especificación',1]);
 assert.equal(back.event.evidenceReference,back.photoIds[0]);assert.equal((await sA.photos(back.id)).length,1);assert.equal((await sA.photos(rej.id)).length,0);
 const b3=ops.lineBalance(P,first,L3);assert.deepEqual([b3.delivered,b3.returnedByCustomer,b3.available],[0,0,12],'lo rechazado sigue en el camión, una sola vez');assert.equal(ops.rejectedQuantity(first,L3),12);
 // Devolución: foto, motivo, entrega de origen y no más de lo entregado.
 const ret={kind:'RETURN',stopId:S2,lineId:L2,sourceOperationId:d1.operation.id,quantity:q(4,'unidades',{kg:10})};
 assert.match(await failure(ops.registerOperation(sA,P,{...ret,reason:'Jaba mojada'},[])),/devolución requiere al menos una fotografía/);
 assert.match(await failure(ops.registerOperation(sA,P,ret,[{bytes:bytes(10),mime:'image/jpeg'}])),/motivo de la devolución/);
 assert.match(await failure(ops.registerOperation(sA,P,{...ret,quantity:q(25,'unidades'),reason:'x'},[{bytes:bytes(10),mime:'image/jpeg'}])),/excede lo entregado/);
 const r1=await ops.registerOperation(sA,P,{...ret,reason:'Jaba mojada'},[{bytes:bytes(4096,5),mime:'image/jpeg'},{bytes:bytes(1024,9),mime:'image/png'}],{now:clockAt('2026-12-21T13:30:00.000Z')});
 assert.equal(r1.ok,true);assert.equal(r1.operation.event.sourceDeliveryEventId,d1.operation.id);assert.equal(r1.operation.photoIds.length,2);
 // Recolocación: motivo y cliente receptor; pedido rápido con referencia única.
 assert.match(await failure(ops.registerOperation(sA,P,{kind:'RELOCATION',stopId:S2,lineId:L2,source:'CARGA',quantity:q(2,'unidades'),receiverCustomerId:'qa-customer-t2-003'},[])),/motivo de la recolocación/);
 const rel=await ops.registerOperation(sA,P,{kind:'RELOCATION',stopId:S2,lineId:L2,source:r1.operation.id,quantity:q(3,'unidades'),receiverCustomerId:'qa-customer-t2-003',reason:'Cliente nuevo pidió producto'},[]);
 assert.equal(rel.ok,true);assert.equal(rel.operation.event.quickOrder,true);assert.match(rel.operation.event.receiverOrderReference,/^RECOLOCACION-[0-9A-F]{8}$/);
 assert.deepEqual((await sA.list()).map(o=>o.seq),[1,2,3,4,5],'orden de registro');
 const bal=ops.lineBalance(P,await sA.list(),L2);assert.deepEqual([bal.loaded,bal.delivered,bal.returnedByCustomer,bal.relocated,bal.available],[24,24,4,3,1]);
 assert.equal(new Set((await sA.list()).map(o=>o.id)).size,5,'identificadores únicos');

 // 2 · Reenvío del mismo formulario: mismo id, sin duplicar.
 const again=await attend(sA,P,S2,[line(L2,24,'unidades'),line(L3,0,'jabas',rejected12)],[],{id:d1.operation.id});
 assert.equal(again.duplicate,true);assert.equal((await sA.list()).length,5,'reenviar la atención no crea nada');

 // 3 · Cerrar y volver a abrir: operaciones y fotografías idénticas.
 sA.close();sA=await open(A);
 const reopened=await sA.list();assert.equal(reopened.length,5);assert.ok(reopened.every(o=>o.state==='pending'));
 const ph=await sA.photos(r1.operation.id);assert.equal(ph.length,2);assert.deepEqual([...new Uint8Array(ph.find(p=>p.id===r1.operation.photoIds[0]).bytes)],[...new Uint8Array(bytes(4096,5))],'los bytes de la fotografía se conservan');
 assert.equal((await sA.photos(back.id))[0].mime,'image/jpeg');

 // 4 · Aislamiento entre usuarios.
 const sB=await open(B);assert.equal((await sB.list()).length,0);assert.equal(await sB.get(d1.operation.id),null);
 await assert.rejects(()=>sB.add({...d1.operation,id:'x'},[]),/otro usuario/);
 await sB.update(d1.operation.id,{state:'rejected'});assert.equal((await sA.get(d1.operation.id)).state,'pending','otro usuario no modifica mis operaciones');
 const PB=ops.projectionFor(B),bb=await attend(sB,PB,S2,[line(L2,24,'unidades')]);assert.equal(bb.ok,true,'cada usuario tiene su propio saldo');assert.equal((await sA.list()).length,5);

 // 5 · Sin conexión: la sincronización falla, todo queda pendiente con sus fotografías.
 const receiver=new rx.SimulatedDeliveryReceiver(),tA=receiver.transportFor(A.id);
 receiver.mode='offline';
 let res=await sync.syncPending(sA,tA);
 assert.deepEqual([res.synced,res.stopped],[0,'sin conexión']);assert.equal(res.attempted,1,'se detiene en el primer fallo para conservar el orden');
 let list=await sA.list();assert.ok(list.every(o=>o.state==='pending'));assert.equal(list[0].attempts,1);assert.match(list[0].lastError,/Sin conexión/);assert.equal((await sA.photos(r1.operation.id)).length,2);assert.equal(receiver.received.size,0);

 // 6 · Recuperación de conexión: se envía todo en orden, una sola vez; las fotos locales se liberan.
 receiver.mode='online';
 const [x,y]=await Promise.all([sync.syncPending(sA,tA),sync.syncPending(sA,tA)]);assert.equal(x,y,'dos disparos simultáneos comparten una sola tanda');
 assert.equal(x.synced,3,'la atención viaja como un solo envío');list=await sA.list();assert.ok(list.every(o=>o.state==='synced'&&o.receiptId&&o.syncedAt));
 assert.equal(receiver.receivedFor(A.id).length,3);assert.deepEqual(receiver.receivedFor(A.id).map(r=>r.envelope.seq),[1,4,5],'orden de registro');
 const attention=receiver.receivedFor(A.id)[0].envelope;
 assert.deepEqual([attention.protocol,attention.kind,attention.operationId,attention.lines.length],[2,'DELIVERY',d1.operation.id,2]);
 assert.deepEqual(attention.lines.map(l=>[l.presented?.quantity??null,l.accepted.quantity,l.rejection?.quantity.quantity??null]),[[24,24,null],[12,0,12]],'presentado = aceptado + rechazado');
 assert.deepEqual([attention.lines[1].rejection.returnOperationId,attention.lines[1].rejection.photos.length,attention.lines[1].rejection.reasons],[back.id,1,[{text:'Producto fuera de especificación',quantity:12}]]);
 assert.equal((await sA.photos(back.id)).length,0);assert.equal((await sA.photos(r1.operation.id)).length,0,'ya enviadas: se libera el espacio del dispositivo');
 const sent=receiver.receivedFor(A.id).find(r=>r.envelope.operationId===r1.operation.id).envelope;assert.equal(sent.photos.length,2);assert.equal(sent.photos[0].bytes.byteLength,4096);assert.equal(sent.deviceTime,'2026-12-21T13:30:00.000Z');assert.equal(sent.sourceOperationId,d1.operation.id);
 assert.deepEqual(receiver.receivedFor(A.id)[2].envelope.source,{type:'RETURN',returnOperationId:r1.operation.id});

 // 7 · Reenvío de la misma operación: el receptor no duplica.
 const attemptsBefore=receiver.attempts;
 receiver.loseResponses=0;for(const o of (await sA.list()).filter(o=>o.id===r1.operation.id))await sA.update(o.id,{state:'pending'});
 // La foto local ya se liberó: se reenvía el mismo sobre guardado por el receptor.
 assert.equal((await receiver.transportFor(A.id).send(sent)).status,'duplicate');assert.equal(receiver.receivedFor(A.id).length,3,'sin duplicados');assert.equal(receiver.attempts,attemptsBefore+1);
 await sA.update(r1.operation.id,{state:'synced'});
 // El mismo identificador de otro usuario no es un duplicado del mío.
 const sB2=await open(B);
 // Mismo id con otro contenido: conflicto.
 const conflict=await receiver.transportFor(A.id).send({...sent,quantity:{...sent.quantity,quantity:99}});assert.equal(conflict.status,'rejected');assert.match(conflict.reason,/otro contenido/);
 assert.equal((await receiver.transportFor(B.id).send(attention)).status,'accepted','la clave de idempotencia es por usuario');
 assert.equal((await receiver.transportFor(A.id).send({...attention,operationId:crypto.randomUUID()})).reason,'El cliente ya tiene una atención registrada.');
 assert.equal((await receiver.transportFor(A.id).send({...attention,protocol:1,operationId:crypto.randomUUID()})).status,'rejected');

 // 8 · Respuesta perdida tras guardar en el receptor: queda pendiente y el reintento no duplica.
 const g=await attend(sA,P,'qa-stop-t2-001',[line('qa-sales-line-t2-001',40,'unidades')]);
 const n0=receiver.receivedFor(A.id).length;receiver.loseResponses=1;
 res=await sync.syncPending(sA,tA);assert.equal(res.stopped,'sin conexión');assert.equal(receiver.receivedFor(A.id).length,n0+1,'el receptor sí la guardó');
 assert.equal((await sA.get(g.operation.id)).state,'pending');assert.match((await sA.get(g.operation.id)).lastError,/respuesta/);
 res=await sync.syncPending(sA,tA);assert.equal(res.synced,1);assert.equal(receiver.receivedFor(A.id).length,n0+1,'el reintento fue reconocido como duplicado');assert.equal((await sA.get(g.operation.id)).state,'synced');

 // 9 · Interrupción durante la sincronización (la app se cierra con la operación «sincronizando»).
 const h=await ops.registerOperation(sA,P,{kind:'RELOCATION',stopId:'qa-stop-t2-003',lineId:'qa-sales-line-t2-004',source:'CARGA',quantity:q(2,'unidades'),receiverCustomerId:'qa-customer-t2-001',receiverOrderId:'qa-sales-order-t2-001',reason:'Faltaba producto'},[]);
 await sA.update(h.operation.id,{state:'syncing',attempts:1});sA.close();
 sA=await open(A);assert.equal((await sA.get(h.operation.id)).state,'syncing');
 assert.equal(await sync.recoverInterrupted(sA),1);assert.equal((await sA.get(h.operation.id)).state,'pending');
 res=await sync.syncPending(sA,tA);assert.equal(res.synced,1);

 // 10 · Rechazo: definitivo para esa operación, no frena a las demás, no cuenta para el saldo y puede reintentarse a propósito.
 receiver.rejectIf=e=>e.kind==='RETURN'?'Devolución fuera de plazo (simulada)':null;
 const i1=await ops.registerOperation(sA,P,{kind:'RETURN',stopId:'qa-stop-t2-001',lineId:'qa-sales-line-t2-001',sourceOperationId:g.operation.id,quantity:q(1,'unidades'),reason:'Empaque roto'},[{bytes:bytes(300),mime:'image/jpeg'}]);
 const i2=await ops.registerOperation(sA,P,{kind:'RELOCATION',stopId:'qa-stop-t2-003',lineId:'qa-sales-line-t2-004',source:'CARGA',quantity:q(1,'unidades'),receiverCustomerId:'qa-customer-t2-001',reason:'Pedido adicional'},[]);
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
 const j=await ops.registerOperation(sA,P,{kind:'RELOCATION',stopId:'qa-stop-t2-003',lineId:'qa-sales-line-t2-004',source:'CARGA',quantity:q(1,'unidades'),receiverCustomerId:'qa-customer-t2-002',reason:'Prueba'},[]);
 res=await sync.syncPending(sA,{send:async()=>{throw new Error('HTTP 503');}});assert.equal(res.stopped,'error transitorio');assert.equal((await sA.get(j.operation.id)).state,'pending');assert.match((await sA.get(j.operation.id)).lastError,/503/);

 // 13 · Acuse sin recibo: no hay recepción confirmada; la fotografía no se borra.
 const C={id:'qa-driver-t2-003',name:'Chofer QA C'},PC=ops.projectionFor(C),sC=await open(C),L4='qa-sales-line-t2-004',S3='qa-stop-t2-003';
 const full=await attend(sC,PC,S2,[line(L2,24,'unidades')],[{bytes:bytes(64),mime:'image/jpeg'}]);
 res=await sync.syncPending(sC,{send:async()=>({status:'accepted',receiptId:null})});assert.equal(res.synced,0);assert.equal((await sC.get(full.operation.id)).state,'pending');assert.equal((await sC.photos(full.operation.id)).length,1);
 // 14 · Aceptado y rechazado del mismo producto; solo lo aceptado descuenta. Recolocación con procedencia y sin autorización.
 const p=await attend(sC,PC,S3,[line(L4,10,'unidades',{rejected:q(5,'unidades'),reason:'Empaque dañado',photos:PHOTO})]),pBack=(await sC.list()).find(o=>o.returnOrigin==='RECHAZO');
 assert.equal(p.ok,true);assert.equal(p.operation.event.outcome,'PARCIAL');assert.equal(pBack.event.sourceDeliveryEventId,p.operation.id);
 assert.equal(ops.lineBalance(PC,await sC.list(),L4).available,8,'18 − 10 aceptadas; las 5 rechazadas no se restan ni se suman');
 const original=JSON.stringify(await sC.get(pBack.id)),relocate=(n,source)=>ops.registerOperation(sC,PC,{kind:'RELOCATION',stopId:S3,lineId:L4,source,quantity:q(n,'unidades'),receiverCustomerId:'qa-customer-t2-001',reason:'Otro cliente lo recibe'},[]);
 assert.match(await failure(relocate(9,'CARGA')),/excede el saldo/);assert.match(await failure(relocate(6,pBack.id)),/queda de esa devolución \(5/);assert.match(await failure(relocate(1,'')),/procedencia/);assert.match(await failure(relocate(1,p.operation.id)),/no es una devolución/);
 const fromRejection=await relocate(3,pBack.id);assert.equal(fromRejection.operation.sourceReturnId,pBack.id);
 assert.deepEqual(ops.returnSources(await sC.list(),L4).map(s=>s.remaining),[2]);assert.match(await failure(relocate(5,'CARGA')),/desde la carga excede el saldo sin devoluciones \(3/,'lo devuelto no sale como carga inicial');
 assert.equal((await relocate(3,'CARGA')).ok,true);assert.equal(ops.lineBalance(PC,await sC.list(),L4).available,2);
 assert.equal(JSON.stringify(await sC.get(pBack.id)),original,'la devolución original no se reescribe al recolocar');
 const later=await ops.registerOperation(sC,PC,{kind:'RETURN',stopId:S3,lineId:L4,sourceOperationId:p.operation.id,quantity:q(1,'unidades'),reason:'Cambio'},[{bytes:bytes(16),mime:'image/jpeg'}]);assert.equal(later.operation.returnOrigin,undefined);assert.equal(ops.lineBalance(PC,await sC.list(),L4).available,3);
 assert.equal(sync.pendingCount(await sC.list()),5);
 const rc=new rx.SimulatedDeliveryReceiver();res=await sync.syncPending(sC,rc.transportFor(C.id));assert.equal(res.synced,5);
 assert.deepEqual(rc.receivedFor(C.id).map(r=>r.envelope.kind),['DELIVERY','DELIVERY','RELOCATION','RELOCATION','RETURN']);assert.deepEqual(rc.receivedFor(C.id)[2].envelope.source,{type:'RETURN',returnOperationId:pBack.id});
 // 15 · Lo entregado puede superar lo programado si la carga lo permite; el rechazo de la atención completa es atómico.
 const D={id:'qa-driver-t2-004',name:'Chofer QA D'},base=ops.projectionFor(D),PD={...base,orders:base.orders.map(o=>({...o,lines:o.lines.map(l=>l.id===L2?{...l,loadedQuantity:30}:l)}))},sD=await open(D);
 const over=await attend(sD,PD,S2,[line(L2,27,'unidades',{presented:q(28,'unidades')})]);assert.equal(over.ok,true);assert.equal(over.operation.event.quantity.quantity,27);assert.equal(ops.lineBalance(PD,await sD.list(),L2).available,3);
 const sD2=await open({id:'qa-driver-t2-005'});const PE={...ops.projectionFor({id:'qa-driver-t2-005',name:'E'})};
 await attend(sD2,PE,S2,[line(L2,20,'unidades'),line(L3,0,'jabas',rejected12)]);
 res=await sync.syncPending(sD2,{send:async()=>({status:'rejected',receiptId:null,reason:'x'})});assert.equal(res.rejected,1);
 assert.ok((await sD2.list()).every(o=>o.state==='rejected'),'la atención y su devolución cambian de estado juntas');assert.equal(ops.lineBalance(PE,await sD2.list(),L2).available,24);
 await sync.retryRejected(sD2,(await sD2.list())[2].id);assert.ok((await sD2.list()).every(o=>o.state==='pending'));

 // 16 · AVZ-RUT-02B: presentado calculado, motivos con cantidad, saldos separados, diferencia de entrega y corrección.
 const F={id:'qa-driver-t2-006',name:'Chofer QA F'},PF=ops.projectionFor(F),sF=await open(F),reasons=(a,b)=>[{text:'Golpeadas',quantity:a},{text:'Fuera de peso',quantity:b}];
 const partial=(a,b)=>line(L3,5,'jabas',{rejected:q(4,'jabas'),reasons:reasons(a,b),photos:PHOTO,differenceReason:'El cliente pidió menos'});
 assert.match(await failure(attend(sF,PF,S2,[partial(3,2)])),/deben sumar 4 jabas rechazadas \(suman 5\)/);
 assert.match(await failure(attend(sF,PF,S2,[partial(3.5,0.5)])),/cantidad válida en jabas/);
 assert.match(await failure(attend(sF,PF,S2,[partial(4,null)])),/cantidad válida/);
 assert.equal((await sF.list()).length,0);
 assert.equal(ops.lineSummary(PF,[],L3).assigned,12,'antes de atender, lo cargado está asignado a su cliente');
 const at=await attend(sF,PF,S2,[partial(3,1),line(L2,0,'unidades',{differenceReason:'No se ofreció'})]);assert.equal(at.ok,true);
 const s3=ops.lineSummary(PF,await sF.list(),L3),s2=ops.lineSummary(PF,await sF.list(),L2);
 assert.deepEqual([s3.programmed,s3.loaded,s3.presented,s3.accepted,s3.rejected,s3.notPresented,s3.onTruck,s3.assigned,s3.returns,s3.unassigned],[12,12,9,5,4,3,7,3,4,0],'lo no presentado conserva su asignación');
 assert.deepEqual([s2.presented,s2.notPresented,s2.onTruck,s2.assigned,s2.unassigned],[0,24,24,24,0]);
 const rc2=new rx.SimulatedDeliveryReceiver();res=await sync.syncPending(sF,rc2.transportFor(F.id));assert.equal(res.synced,1);
 const env=rc2.receivedFor(F.id)[0].envelope,l3=env.lines.find(l=>l.originLineId===L3);
 assert.deepEqual([l3.presented.quantity,l3.rejection.reasons],[9,reasons(3,1)]);
 assert.equal(l3.differenceReason,'El cliente pidió menos');assert.doesNotMatch(JSON.stringify(env,(k,v)=>k==='bytes'?0:v),/correction/,'la solicitud de corrección no viaja');
 assert.equal((await rc2.transportFor(F.id).send({...env,operationId:crypto.randomUUID(),stopId:'qa-stop-t2-009',lines:[{...l3,presented:q(10,'jabas')}]})).reason,'Lo presentado no es aceptado más rechazado.');
 // Corrección: solo sobre sincronizadas, una por atención, sin tocar cantidades.
 const stamp=JSON.stringify((await sF.list()).map(o=>[o.event,o.state]));
 assert.equal((await ops.requestCorrection(sF,at.operation.id,' ')).ok,false);
 assert.equal((await ops.requestCorrection(sF,at.operation.id,'Cantidad equivocada',clockAt('2026-12-22T10:00:00.000Z'))).ok,true);
 assert.ok((await sF.list()).every(o=>o.correction?.text==='Cantidad equivocada'));assert.match((await ops.requestCorrection(sF,at.operation.id,'Otra')).error,/ya tiene/);
 assert.equal(JSON.stringify((await sF.list()).map(o=>[o.event,o.state])),stamp);
 assert.match((await ops.requestCorrection(sA,j.operation.id,'x')).error,/sincronizada/);

 // 12 · La cola no guarda credenciales ni identidad de sesión.
 const dump=JSON.stringify([await sA.list(),receiver.receivedFor(A.id).map(r=>({...r.envelope,photos:r.envelope.photos.map(p=>p.id)}))]);
 assert.doesNotMatch(dump,/token|password|passwd|authorization|bearer|apikey|api_key|secret|cookie|jwt/i);
 assert.deepEqual(Object.keys(await sA.get(j.operation.id)).sort(),['attempts','deviceTime','event','id','lastAttemptAt','lastError','ownerId','photoIds','receiptId','rejection','seq','sourceReturnId','state','syncedAt']);
 assert.ok(!('actor' in receiver.receivedFor(A.id)[0].envelope)&&!('ownerId' in receiver.receivedFor(A.id)[0].envelope),'el sobre no declara identidad: la pone el servidor desde la sesión');
 void sB2;
 console.log('F2_RUT01_DELIVERY_PASS: offline registration, validation without tolerances, persistence, per-user isolation, queue, idempotent resend, interruption, rejection and recovery');
}finally{await server.close();}
