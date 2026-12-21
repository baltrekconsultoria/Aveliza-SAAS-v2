import {DRIVER_REPARTO_T2_QA_PROJECTION,driverRepartoT2QaBalance,registerDriverRepartoT2QaDelivery,registerDriverRepartoT2QaRelocation,registerDriverRepartoT2QaReturn,type DriverRepartoT2QaDeliveryOutcome,type DriverRepartoT2QaOperation,type DriverRepartoT2QaProjection,type DriverRepartoT2QaQuantity} from '../driverRepartoT2QaModel';
import type {MobileStore,StoredOperation,StoredPhoto} from './types';

/** Ruta ficticia del modelo QA existente (DRT2-04) a nombre del usuario local; nunca datos reales. */
export function projectionFor(owner:{id:string;name:string}):DriverRepartoT2QaProjection{
 const base=DRIVER_REPARTO_T2_QA_PROJECTION;
 return {...base,driver:{id:owner.id,displayName:owner.name},route:{...base.route,driverId:owner.id}};
}

export type OperationInput=
 |{kind:'DELIVERY';stopId:string;lineId:string;outcome:DriverRepartoT2QaDeliveryOutcome;quantity:DriverRepartoT2QaQuantity;reason?:string}
 |{kind:'RETURN';stopId:string;lineId:string;sourceOperationId:string;quantity:DriverRepartoT2QaQuantity;reason?:string}
 |{kind:'RELOCATION';stopId:string;lineId:string;quantity:DriverRepartoT2QaQuantity;receiverCustomerId:string;receiverOrderId?:string;reason?:string};
export interface NewPhoto{bytes:ArrayBuffer;mime:string;takenAt?:string}
export type RegisterResult={ok:true;operation:StoredOperation;duplicate:boolean}|{ok:false;error:string};

/** Un rechazo cuenta como lo no entregado: no mueve saldo. Una operación rechazada por el receptor no cuenta para el saldo local. */
export const activeEvents=(ops:readonly StoredOperation[]):DriverRepartoT2QaOperation[]=>ops.filter(o=>o.state!=='rejected').map(o=>o.event);

/**
 * Valida con las reglas del modelo QA existente y guarda la operación y sus fotografías en una sola transacción.
 * Fotografía obligatoria en devoluciones y rechazos. Entrega completa = cantidad programada; parcial = menos que la programada, con motivo.
 * No hay tolerancias: cualquier otra diferencia se registra como parcial con su motivo.
 */
export async function registerOperation(store:MobileStore,projection:DriverRepartoT2QaProjection,input:OperationInput,photos:readonly NewPhoto[],opts:{id?:string;now?:()=>Date}={}):Promise<RegisterResult>{
 const existing=opts.id?await store.get(opts.id):null;
 if(existing)return {ok:true,operation:existing,duplicate:true};
 const id=opts.id??crypto.randomUUID(),now=(opts.now?.()??new Date()),deviceTime=now.toISOString(),history=await store.list(),events=activeEvents(history);
 const line=projection.orders.flatMap(o=>o.lines).find(l=>l.id===input.lineId),stop=projection.route.stops.find(s=>s.id===input.stopId);
 if(!line||!stop)return {ok:false,error:'La parada o el producto no pertenecen a la ruta.'};
 const reason=input.reason?.trim()||undefined;
 const needsPhoto=input.kind==='RETURN'||(input.kind==='DELIVERY'&&input.outcome==='RECHAZADO');
 if(needsPhoto&&!photos.length)return {ok:false,error:input.kind==='RETURN'?'La devolución requiere al menos una fotografía.':'El rechazo requiere al menos una fotografía.'};
 if(input.kind==='DELIVERY'){
  if(input.outcome!=='ENTREGADO'&&!reason)return {ok:false,error:'Indique el motivo de la entrega '+(input.outcome==='PARCIAL'?'parcial':'rechazada')+'.'};
  if(input.outcome==='ENTREGADO'&&input.quantity.quantity!==line.programmedQuantity)return {ok:false,error:'La entrega completa es la cantidad programada ('+line.programmedQuantity+' '+line.unit+'); si es otra cantidad, regístrela como parcial.'};
  if(input.outcome==='PARCIAL'&&!(input.quantity.quantity>0&&input.quantity.quantity<line.programmedQuantity))return {ok:false,error:'Una entrega parcial es mayor que cero y menor que lo programado ('+line.programmedQuantity+' '+line.unit+').'};
 }
 if(input.kind==='RETURN'&&!reason)return {ok:false,error:'Indique el motivo de la devolución.'};
 if(input.kind==='RELOCATION'&&!reason)return {ok:false,error:'Indique el motivo de la recolocación.'};
 const photoIds=photos.map((_,i)=>id+'-foto-'+(i+1)),evidence=photoIds[0]??(input.kind==='DELIVERY'&&input.outcome==='PARCIAL'?'sin-fotografia':undefined);
 const base={stopId:input.stopId,orderId:stop.salesOrderId,originLineId:input.lineId,quantity:input.quantity,reason,evidenceReference:evidence,timestamp:deviceTime};
 const done=input.kind==='DELIVERY'?registerDriverRepartoT2QaDelivery(projection,events,{...base,outcome:input.outcome})
  :input.kind==='RETURN'?registerDriverRepartoT2QaReturn(projection,events,{...base,sourceDeliveryEventId:input.sourceOperationId})
  :registerDriverRepartoT2QaRelocation(projection,events,{...base,receiverCustomerId:input.receiverCustomerId,receiverOrderId:input.receiverOrderId});
 if('error' in done)return {ok:false,error:done.error};
 // El id del evento es el UUID del dispositivo (el del modelo QA es un ordinal de sesión). Una recolocación rápida usa una referencia única.
 let event:DriverRepartoT2QaOperation={...done.operation,id,evidenceReference:photoIds[0]??null};
 if(event.kind==='RELOCATION'&&event.quickOrder)event={...event,receiverOrderId:'rapido-'+id,receiverOrderReference:'RECOLOCACION-'+id.slice(0,8).toUpperCase()};
 const stored:StoredPhoto[]=photos.map((p,i)=>({id:photoIds[i],operationId:id,mime:p.mime,size:p.bytes.byteLength,takenAt:p.takenAt??deviceTime,bytes:p.bytes}));
 const operation:StoredOperation={id,ownerId:store.ownerId,seq:await store.nextSeq(),deviceTime,event,photoIds,state:'pending',attempts:0,lastAttemptAt:null,lastError:null,rejection:null,receiptId:null,syncedAt:null};
 const added=await store.add(operation,stored);
 return added?{ok:true,operation,duplicate:false}:{ok:true,operation:(await store.get(id))!,duplicate:true};
}

export const lineBalance=(projection:DriverRepartoT2QaProjection,ops:readonly StoredOperation[],lineId:string)=>driverRepartoT2QaBalance(projection,activeEvents(ops),lineId);
