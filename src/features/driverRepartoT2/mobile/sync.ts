import {NetworkUnavailable,RetainedByServer,type SyncEnvelope,type SyncPhoto,type SyncTransport} from './receiver';
import type {MobileStore,StoredOperation} from './types';

export interface SyncResult{attempted:number;synced:number;rejected:number;held:number;stopped:string|null}
const running=new WeakMap<MobileStore,Promise<SyncResult>>();

/** Clave del sobre: la atención completa, o la propia operación. */
const envelopeKey=(o:StoredOperation)=>o.attentionId??o.id;

async function photosFor(store:MobileStore,op:StoredOperation):Promise<SyncPhoto[]>{
 const photos=await store.photos(op.id);
 return op.photoIds.map(id=>photos.find(p=>p.id===id)).filter((p):p is NonNullable<typeof p>=>!!p).map(p=>({id:p.id,mime:p.mime,size:p.size,takenAt:p.takenAt,bytes:p.bytes}));
}

/** Arma el sobre a partir de todos los registros del grupo (protocolo 2). */
async function envelopeOf(store:MobileStore,group:readonly StoredOperation[]):Promise<SyncEnvelope>{
 const op=group[0],e=op.event,head={protocol:2 as const,operationId:envelopeKey(op),seq:op.seq,deviceTime:op.deviceTime,kind:e.kind,routeId:e.routeId,stopId:e.stopId};
 if(e.kind==='DELIVERY'){
  const lines=[];
  for(const d of group.filter(o=>o.event.kind==='DELIVERY')){
   const r=group.find(o=>o.event.kind==='RETURN'&&o.event.sourceDeliveryEventId===d.event.id);
   lines.push({orderId:d.event.orderId,originLineId:d.event.originLineId,productCode:d.event.productCode,presented:d.presented??null,accepted:{...d.event.quantity},...(d.differenceReason?{differenceReason:d.differenceReason}:{}),
    rejection:r?{returnOperationId:r.id,quantity:{...r.event.quantity},reasons:r.reasons?.map(x=>({...x}))??[{text:r.event.reason!,quantity:r.event.quantity.quantity}],photos:await photosFor(store,r)}:null});
  }
  return {...head,lines,photos:await photosFor(store,op)};
 }
 const line={...head,orderId:e.orderId,originLineId:e.originLineId,productCode:e.productCode,quantity:{...e.quantity},photos:await photosFor(store,op)};
 if(e.kind==='RETURN'){
  const source=await store.get(e.sourceDeliveryEventId);
  return {...line,reasons:[{text:e.reason!,quantity:e.quantity.quantity}],sourceOperationId:source?envelopeKey(source):e.sourceDeliveryEventId};
 }
 return {...line,reason:e.reason,source:op.sourceReturnId?{type:'RETURN',returnOperationId:op.sourceReturnId}:{type:'LOAD'},
  receiverCustomerId:e.receiverCustomerId,receiverOrderId:e.receiverOrderId,receiverOrderReference:e.receiverOrderReference,quickOrder:e.quickOrder};
}

/** Si la app se cerró en medio de un envío, esas operaciones quedaron «sincronizando»: vuelven a pendientes (el receptor evita el duplicado). */
export async function recoverInterrupted(store:MobileStore):Promise<number>{
 let n=0;for(const op of await store.list())if(op.state==='syncing'){await store.update(op.id,{state:'pending'});n++;}return n;
}

/**
 * Envía en orden de registro las pendientes. Se persiste «sincronizando» antes de enviar. Un rechazo es definitivo para esa operación
 * y no frena las demás; un fallo de red o transitorio deja la operación pendiente y detiene la tanda para conservar el orden.
 * Una sola tanda a la vez por almacén.
 */
export function syncPending(store:MobileStore,transport:SyncTransport,now:()=>Date=()=>new Date()):Promise<SyncResult>{
 const active=running.get(store);if(active)return active;
 const run=(async():Promise<SyncResult>=>{
  const result:SyncResult={attempted:0,synced:0,rejected:0,held:0,stopped:null};
  const groups=new Map<string,StoredOperation[]>();
  for(const op of await store.list())if(op.state==='pending')groups.set(envelopeKey(op),[...groups.get(envelopeKey(op))??[],op]);
  const all=async(group:StoredOperation[],patch:(op:StoredOperation)=>Parameters<MobileStore['update']>[1])=>{for(const op of group)await store.update(op.id,patch(op));};
  for(const group of groups.values()){
   result.attempted++;
   await all(group,op=>({state:'syncing',attempts:op.attempts+1,lastAttemptAt:now().toISOString(),lastError:null}));
   try{
    const reply=await transport.send(await envelopeOf(store,group));
    if(reply.status==='rejected'){await all(group,()=>({state:'rejected',rejection:reply.reason??'Rechazada por el servidor.'}));result.rejected++;}
    // Sin acuse no hay recepción confirmada: se trata como fallo transitorio y las fotografías se conservan.
    else if(!reply.receiptId||reply.status!=='accepted'&&reply.status!=='duplicate')throw new Error('respuesta sin acuse de recepción');
    else{await all(group,()=>({state:'synced',receiptId:reply.receiptId,syncedAt:now().toISOString(),rejection:null,lastError:null}));for(const op of group)await store.deletePhotos(op.id);result.synced++;}
   }catch(error){
    // Retenida por el servidor: se conserva con sus fotografías y no frena a las demás.
    if(error instanceof RetainedByServer){await all(group,()=>({state:'pending',lastError:'Retenida por el servidor: '+error.message}));result.held++;continue;}
    await all(group,()=>({state:'pending',lastError:error instanceof NetworkUnavailable?error.message:'Fallo transitorio: '+(error instanceof Error?error.message:'desconocido')}));
    result.stopped=error instanceof NetworkUnavailable?'sin conexión':'error transitorio';break;
   }
  }
  return result;
 })().finally(()=>running.delete(store));
 running.set(store,run);return run;
}

/** Reintento deliberado de un envío rechazado (mismo identificador). Una atención vuelve completa a pendientes. */
export async function retryRejected(store:MobileStore,id:string){
 const op=await store.get(id);if(!op||op.state!=='rejected')return null;
 for(const o of await store.list())if(envelopeKey(o)===envelopeKey(op))await store.update(o.id,{state:'pending',rejection:null,lastError:null});
 return store.get(id);
}
/** Envíos pendientes: una atención cuenta una vez. */
export const pendingCount=(ops:readonly StoredOperation[])=>new Set(ops.filter(o=>o.state==='pending'||o.state==='syncing').map(envelopeKey)).size;
