import {NetworkUnavailable,type SyncEnvelope,type SyncTransport} from './receiver';
import type {MobileStore,StoredOperation} from './types';

export interface SyncResult{attempted:number;synced:number;rejected:number;stopped:string|null}
const running=new WeakMap<MobileStore,Promise<SyncResult>>();

async function envelopeOf(store:MobileStore,op:StoredOperation):Promise<SyncEnvelope>{
 const e=op.event,photos=await store.photos(op.id);
 return {
  protocol:1,operationId:op.id,seq:op.seq,deviceTime:op.deviceTime,kind:e.kind,routeId:e.routeId,stopId:e.stopId,orderId:e.orderId,originLineId:e.originLineId,productCode:e.productCode,
  quantity:{...e.quantity},reason:e.reason,
  ...(e.kind==='DELIVERY'?{outcome:e.outcome}:{}),
  ...(e.kind==='RETURN'?{sourceOperationId:e.sourceDeliveryEventId}:{}),
  ...(e.kind==='RELOCATION'?{receiverCustomerId:e.receiverCustomerId,receiverOrderId:e.receiverOrderId,receiverOrderReference:e.receiverOrderReference,quickOrder:e.quickOrder}:{}),
  photos:op.photoIds.map(id=>photos.find(p=>p.id===id)).filter((p):p is NonNullable<typeof p>=>!!p).map(p=>({id:p.id,mime:p.mime,size:p.size,takenAt:p.takenAt,bytes:p.bytes})),
 };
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
  const result:SyncResult={attempted:0,synced:0,rejected:0,stopped:null};
  for(const op of (await store.list()).filter(o=>o.state==='pending'&&!o.awaitsContract)){
   result.attempted++;
   await store.update(op.id,{state:'syncing',attempts:op.attempts+1,lastAttemptAt:now().toISOString(),lastError:null});
   try{
    const reply=await transport.send(await envelopeOf(store,op));
    if(reply.status==='rejected'){await store.update(op.id,{state:'rejected',rejection:reply.reason??'Rechazada por el servidor.'});result.rejected++;}
    // Sin acuse no hay recepción confirmada: se trata como fallo transitorio y las fotografías se conservan.
    else if(!reply.receiptId||reply.status!=='accepted'&&reply.status!=='duplicate')throw new Error('respuesta sin acuse de recepción');
    else{await store.update(op.id,{state:'synced',receiptId:reply.receiptId,syncedAt:now().toISOString(),rejection:null,lastError:null});await store.deletePhotos(op.id);result.synced++;}
   }catch(error){
    await store.update(op.id,{state:'pending',lastError:error instanceof NetworkUnavailable?error.message:'Fallo transitorio: '+(error instanceof Error?error.message:'desconocido')});
    result.stopped=error instanceof NetworkUnavailable?'sin conexión':'error transitorio';break;
   }
  }
  return result;
 })().finally(()=>running.delete(store));
 running.set(store,run);return run;
}

/** Reintento deliberado de una operación rechazada (mismo identificador: el receptor responde igual si el problema ya no existe). */
export async function retryRejected(store:MobileStore,id:string){
 const op=await store.get(id);return op&&op.state==='rejected'?store.update(id,{state:'pending',rejection:null,lastError:null}):null;
}
/** Pendientes que se pueden enviar hoy. */
export const pendingCount=(ops:readonly StoredOperation[])=>ops.filter(o=>(o.state==='pending'||o.state==='syncing')&&!o.awaitsContract).length;
/** Retenidas en el dispositivo hasta acordar el esquema. */
export const heldCount=(ops:readonly StoredOperation[])=>ops.filter(o=>o.awaitsContract&&o.state==='pending').length;
