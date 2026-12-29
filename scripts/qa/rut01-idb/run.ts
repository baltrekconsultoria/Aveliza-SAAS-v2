// Se ejecuta en un navegador real (Edge/Chromium headless): IndexedDB verdadero, tres procesos distintos sobre el mismo perfil.
import {lineBalance,projectionFor,registerOperation} from '../../../src/features/driverRepartoT2/mobile/operations';
import {SimulatedDeliveryReceiver} from '../../../src/features/driverRepartoT2/mobile/receiver';
import {openIdbStore,dbNameFor} from '../../../src/features/driverRepartoT2/mobile/store';
import {recoverInterrupted,retryRejected,syncPending} from '../../../src/features/driverRepartoT2/mobile/sync';

const params=new URLSearchParams(location.search),phase=Number(params.get('phase')),run=params.get('run')??'x';
const A={id:'qa-idb-a-'+run,name:'Chofer QA A'},B={id:'qa-idb-b-'+run,name:'Chofer QA B'};
const checks:string[]=[],fail:string[]=[];
const ok=(c:boolean,m:string)=>{(c?checks:fail).push(m);};
const bytes=(n:number,seed:number)=>{const b=new Uint8Array(n);for(let i=0;i<n;i++)b[i]=(i*seed+7)%251;return b.buffer;};
const sum=(b:ArrayBuffer)=>new Uint8Array(b).reduce((n,x)=>(n*31+x)>>>0,7);
const q=(quantity:number,unit:string,extra={})=>({quantity,unit,kg:null,birds:null,crates:null,...extra});
const S2='qa-stop-t2-002',L2='qa-sales-line-t2-002',L3='qa-sales-line-t2-003';
async function main(){
 const PA=projectionFor(A),PB=projectionFor(B);
 if(phase===1){
  const sA=await openIdbStore(A.id),sB=await openIdbStore(B.id);
  const d=await registerOperation(sA,PA,{kind:'DELIVERY',stopId:S2,lines:[{lineId:L2,accepted:q(24,'unidades',{kg:61.5})},{lineId:L3,accepted:q(0,'jabas'),rejected:q(12,'jabas',{crates:12}),reason:'Fuera de especificación',photos:[{bytes:bytes(2048,3),mime:'image/jpeg'}]}]},[]);
  const r=d;
  const dev=await registerOperation(sA,PA,{kind:'RETURN',stopId:S2,lineId:L2,sourceOperationId:(d as any).operation.id,quantity:q(4,'unidades'),reason:'Jaba mojada'},[{bytes:bytes(5120,5),mime:'image/jpeg'},{bytes:bytes(900,9),mime:'image/png'}]);
  const b=await registerOperation(sB,PB,{kind:'DELIVERY',stopId:S2,lines:[{lineId:L2,accepted:q(24,'unidades')}]},[]);
  ok(d.ok&&r.ok&&dev.ok&&b.ok&&(await sA.list()).length===4,'atención de dos productos, devolución del rechazo y devolución posterior sin red');
  const again=await registerOperation(sA,PA,{kind:'DELIVERY',stopId:S2,lines:[{lineId:L2,accepted:q(24,'unidades')}]},[],{id:(d as any).operation.id});
  ok(again.ok&&(again as any).duplicate===true&&(await sA.list()).length===4,'el mismo id no duplica');
  ok((await sA.list()).length===4&&(await sB.list()).length===1,'cada usuario ve lo suyo');
  sA.close();sB.close();return {sums:[sum(bytes(5120,5)),sum(bytes(900,9)),sum(bytes(2048,3))]};
 }
 if(phase===2){
  const sA=await openIdbStore(A.id),sB=await openIdbStore(B.id),list=await sA.list();
  ok(list.length===4&&list.every(o=>o.state==='pending'),'tras cerrar y volver a abrir el navegador siguen las 4 operaciones pendientes');
  const dev=list.find(o=>o.event.kind==='RETURN'&&!o.returnOrigin)!,photos=await sA.photos(dev.id);
  ok(photos.length===2,'la devolución conserva sus 2 fotografías');
  const exp=[sum(bytes(5120,5)),sum(bytes(900,9))];
  ok(photos.map(p=>sum(p.bytes)).sort().join()===exp.sort().join(),'los bytes de las fotografías son idénticos');
  ok(photos.some(p=>p.mime==='image/png'&&p.size===900),'tipo y tamaño conservados');
  const rej=list.find(o=>o.returnOrigin==='RECHAZO')!;ok((await sA.photos(rej.id)).length===1,'el rechazo conserva su fotografía');
  ok((await sB.list()).length===1&&(await sB.list())[0].ownerId===B.id,'la base del otro usuario está aparte');
  const names=((await indexedDB.databases?.())??[]).map(d=>d.name);ok(names.includes(dbNameFor(A.id))&&names.includes(dbNameFor(B.id)),'una base por usuario: '+names.filter(n=>n?.includes(run)).join(' | '));
  ok(Math.abs(Date.now()-Date.parse(list[0].deviceTime))<10*60*1000,'hora del dispositivo conservada: '+list[0].deviceTime);
  await sA.update(list[0].id,{state:'syncing',attempts:1}); // la app «muere» a mitad de un envío
  sA.close();sB.close();return {};
 }
 if(phase===3){
  const sA=await openIdbStore(A.id),receiver=new SimulatedDeliveryReceiver(),t=receiver.transportFor(A.id);
  ok((await sA.list()).filter(o=>o.state==='syncing').length===1,'queda una operación «sincronizando» del proceso anterior');
  ok(await recoverInterrupted(sA)===1,'se recupera la interrumpida');
  receiver.mode='offline';let r=await syncPending(sA,t);ok(r.synced===0&&r.stopped==='sin conexión'&&(await sA.list()).every(o=>o.state==='pending'),'sin red: todo sigue pendiente');
  receiver.mode='online';receiver.loseResponses=1;r=await syncPending(sA,t);ok(r.stopped==='sin conexión'&&receiver.receivedFor(A.id).length===1,'se pierde la respuesta tras guardar en el receptor');
  r=await syncPending(sA,t);ok(r.synced===2&&receiver.receivedFor(A.id).length===2,'el reintento no duplica: atención y devolución recibidas');
  const list=await sA.list();ok(list.every(o=>o.state==='synced'),'todo sincronizado, incluido el rechazo');
  ok(receiver.receivedFor(A.id)[0].envelope.lines!.length===2&&receiver.receivedFor(A.id)[0].envelope.lines![1].rejection!.photos.length===1,'la atención llevó sus dos productos y la evidencia del rechazo');
  ok((await sA.photos(list.find(o=>o.returnOrigin==='RECHAZO')!.id)).length===0,'la fotografía del rechazo se libera con el acuse');
  const dev=list.find(o=>o.event.kind==='RETURN'&&!o.returnOrigin)!;ok((await sA.photos(dev.id)).length===0,'fotografías locales liberadas tras sincronizar');
  const sent=receiver.receivedFor(A.id).find(x=>x.envelope.operationId===dev.id)!.envelope;ok(sent.photos.length===2&&sent.photos[0].bytes.byteLength>0,'el sobre llevó las 2 fotografías');
  ok(lineBalance(PA,list,L2).available===4,'saldo local recalculado desde lo guardado');
  const extra=await registerOperation(sA,PA,{kind:'DELIVERY',stopId:'qa-stop-t2-001',lines:[{lineId:'qa-sales-line-t2-001',accepted:q(1,'unidades')}]},[]);
  const id=(extra as any).operation.id;
  receiver.rejectIf=()=>'rechazo simulado';
  r=await syncPending(sA,t);ok(r.rejected===1,'un rechazo se guarda con su motivo');
  ok((await sA.get(id))!.rejection==='rechazo simulado','motivo conservado');
  r=await syncPending(sA,t);ok(r.attempted===0,'una rechazada no se reenvía sola');
  receiver.rejectIf=null;await retryRejected(sA,id);r=await syncPending(sA,t);ok(r.synced===1&&(await sA.get(id))!.state==='synced','reintento posterior');
  sA.close();return {};
 }
 return {};
}
const publish=(r:unknown)=>{const text=JSON.stringify(r);document.getElementById('result')!.textContent=text;void fetch('/__result',{method:'POST',body:text});};
main().then(extra=>publish({phase,ok:fail.length===0,checks,fail,extra})).catch(e=>publish({phase,ok:false,checks,fail:[...fail,String(e&&e.stack||e)]}));
