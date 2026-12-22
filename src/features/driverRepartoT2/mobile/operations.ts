import {DRIVER_REPARTO_T2_QA_PROJECTION,driverRepartoT2QaBalance,registerDriverRepartoT2QaRelocation,registerDriverRepartoT2QaReturn,type DriverRepartoT2QaOperation,type DriverRepartoT2QaProjection,type DriverRepartoT2QaQuantity} from '../driverRepartoT2QaModel';
import type {MobileStore,StoredOperation,StoredPhoto} from './types';

/** Ruta ficticia del modelo QA existente (DRT2-04) a nombre del usuario local; nunca datos reales. */
export function projectionFor(owner:{id:string;name:string}):DriverRepartoT2QaProjection{
 const base=DRIVER_REPARTO_T2_QA_PROJECTION;
 return {...base,driver:{id:owner.id,displayName:owner.name},route:{...base.route,driverId:owner.id}};
}

/** Lo que ocurrió con un producto en la atención. Programado y cargado vienen de la ruta; presentado es opcional. */
export interface LineAttention{lineId:string;accepted:DriverRepartoT2QaQuantity;presented?:DriverRepartoT2QaQuantity|null;rejected?:DriverRepartoT2QaQuantity|null;reason?:string;photos?:readonly NewPhoto[]}
export type OperationInput=
 |{kind:'DELIVERY';stopId:string;lines:readonly LineAttention[]}
 |{kind:'RETURN';stopId:string;lineId:string;sourceOperationId:string;quantity:DriverRepartoT2QaQuantity;reason?:string}
 |{kind:'RELOCATION';stopId:string;lineId:string;quantity:DriverRepartoT2QaQuantity;source:string;receiverCustomerId:string;receiverOrderId?:string;reason?:string};
/** Procedencia «carga inicial» de una recolocación; cualquier otro valor es el id de una devolución. */
export const FROM_LOAD='CARGA';
export interface NewPhoto{bytes:ArrayBuffer;mime:string;takenAt?:string}
export type RegisterResult={ok:true;operation:StoredOperation;duplicate:boolean}|{ok:false;error:string};

/**
 * Eventos que mueven el saldo del camión. Lo rechazado nunca bajó, así que su devolución no suma (solo lo aceptado resta, una vez).
 * Una operación rechazada por el receptor tampoco cuenta.
 */
export const activeEvents=(ops:readonly StoredOperation[]):DriverRepartoT2QaOperation[]=>ops.filter(o=>o.state!=='rejected'&&o.returnOrigin!=='RECHAZO').map(o=>o.event);

/** Devoluciones de un producto con lo que todavía no se recolocó desde cada una. */
export function returnSources(ops:readonly StoredOperation[],lineId:string){
 const live=ops.filter(o=>o.state!=='rejected');
 return live.filter(o=>o.event.kind==='RETURN'&&o.event.originLineId===lineId)
  .map(o=>({operation:o,remaining:o.event.quantity.quantity-live.filter(r=>r.sourceReturnId===o.id).reduce((n,r)=>n+r.event.quantity.quantity,0)}))
  .filter(s=>s.remaining>0);
}

const common=(ownerId:string,deviceTime:string)=>({ownerId,deviceTime,state:'pending' as const,attempts:0,lastAttemptAt:null,lastError:null,rejection:null,receiptId:null,syncedAt:null});
const photosOf=(owner:string,photos:readonly NewPhoto[],deviceTime:string):StoredPhoto[]=>photos.map((p,i)=>({id:owner+'-foto-'+(i+1),operationId:owner,mime:p.mime,size:p.bytes.byteLength,takenAt:p.takenAt??deviceTime,bytes:p.bytes}));
const validQuantity=(q:DriverRepartoT2QaQuantity,unit:string)=>Number.isFinite(q.quantity)&&q.quantity>=0&&q.unit===unit&&(unit!=='jabas'||Number.isInteger(q.quantity))&&[q.kg,q.birds,q.crates].every(x=>x===null||Number.isFinite(x)&&x>=0)&&(q.crates===null||Number.isInteger(q.crates));

/**
 * Una única atención por cliente: todos sus productos en un registro, con las devoluciones de lo rechazado, en una sola transacción.
 * Lo entregado no se limita a lo programado; el único tope es lo que hay en el camión. No se impone relación entre presentado,
 * aceptado y rechazado (pendiente de confirmación funcional).
 */
async function registerAttention(store:MobileStore,projection:DriverRepartoT2QaProjection,input:Extract<OperationInput,{kind:'DELIVERY'}>,photos:readonly NewPhoto[],id:string,deviceTime:string):Promise<RegisterResult>{
 const history=await store.list(),events=activeEvents(history),stop=projection.route.stops.find(s=>s.id===input.stopId);
 const order=projection.orders.find(o=>o.id===stop?.salesOrderId);
 if(!stop||!order)return {ok:false,error:'La parada no pertenece a la ruta.'};
 if(history.some(o=>o.state!=='rejected'&&o.event.kind==='DELIVERY'&&o.event.stopId===stop.id))return {ok:false,error:'Ya existe una atención para este cliente.'};
 if(new Set(input.lines.map(l=>l.lineId)).size!==input.lines.length)return {ok:false,error:'Cada producto se informa una sola vez.'};
 const items=[];
 for(const item of input.lines){
  const line=order.lines.find(l=>l.id===item.lineId);
  if(!line)return {ok:false,error:'El producto no pertenece a la parada.'};
  const rejected=item.rejected&&item.rejected.quantity!==0?item.rejected:null,reason=item.reason?.trim()||undefined,evidence=item.photos??[];
  if([item.accepted,rejected,item.presented].some(q=>q&&!validQuantity(q,line.unit)))return {ok:false,error:'Las cantidades de '+line.productName+' deben ser números válidos en '+line.unit+'.'};
  if(rejected&&!reason)return {ok:false,error:'Indique el motivo del rechazo de '+line.productName+'.'};
  if(rejected&&!evidence.length)return {ok:false,error:'El rechazo requiere al menos una fotografía de '+line.productName+'.'};
  const offered=item.accepted.quantity+(rejected?.quantity??0),onTruck=driverRepartoT2QaBalance(projection,events,line.id).available;
  if(offered>onTruck)return {ok:false,error:'Lo aceptado más lo rechazado de '+line.productName+' supera lo que hay en el camión ('+onTruck+' '+line.unit+').'};
  if(offered>0||item.presented)items.push({item,line,rejected,reason,evidence});
 }
 if(!items.some(i=>i.item.accepted.quantity>0||i.rejected))return {ok:false,error:'Indique al menos una cantidad aceptada o rechazada.'};
 const first=await store.nextSeq(),operations:StoredOperation[]=[],stored=photosOf(id,photos,deviceTime);
 for(const {item,line,rejected,reason,evidence} of items){
  const deliveryId=operations.length?crypto.randomUUID():id,returnId=rejected?crypto.randomUUID():null;
  const base={routeId:projection.route.id,stopId:stop.id,orderId:order.id,originLineId:line.id,productCode:line.productCode,timestamp:deviceTime,operatorId:projection.driver.id,reason:reason??null};
  operations.push({...common(store.ownerId,deviceTime),id:deliveryId,seq:first+operations.length,attentionId:id,presented:item.presented??null,photoIds:deliveryId===id?stored.map(p=>p.id):[],
   event:{...base,id:deliveryId,kind:'DELIVERY',outcome:!rejected?'ENTREGADO':item.accepted.quantity>0?'PARCIAL':'RECHAZADO',quantity:item.accepted,evidenceReference:deliveryId===id?stored[0]?.id??null:null}});
  if(!rejected||!returnId)continue;
  const taken=photosOf(returnId,evidence,deviceTime);stored.push(...taken);
  operations.push({...common(store.ownerId,deviceTime),id:returnId,seq:first+operations.length,attentionId:id,returnOrigin:'RECHAZO',photoIds:taken.map(p=>p.id),
   event:{...base,id:returnId,kind:'RETURN',quantity:rejected,evidenceReference:taken[0].id,sourceDeliveryEventId:deliveryId,staysInVehicle:true,physicalWarehouseReturn:false}});
 }
 const added=await store.add(operations[0],stored,operations.slice(1));
 return added?{ok:true,operation:operations[0],duplicate:false}:{ok:true,operation:(await store.get(id))!,duplicate:true};
}

/**
 * Registra en el dispositivo una atención, una devolución posterior o una recolocación, con sus fotografías, en una sola transacción.
 * La recolocación declara su procedencia (carga inicial o una devolución) y no requiere autorización de sede. No hay tolerancias.
 */
export async function registerOperation(store:MobileStore,projection:DriverRepartoT2QaProjection,input:OperationInput,photos:readonly NewPhoto[],opts:{id?:string;now?:()=>Date}={}):Promise<RegisterResult>{
 const existing=opts.id?await store.get(opts.id):null;
 if(existing)return {ok:true,operation:existing,duplicate:true};
 const id=opts.id??crypto.randomUUID(),deviceTime=(opts.now?.()??new Date()).toISOString();
 if(input.kind==='DELIVERY')return registerAttention(store,projection,input,photos,id,deviceTime);
 const history=await store.list(),events=activeEvents(history);
 const line=projection.orders.flatMap(o=>o.lines).find(l=>l.id===input.lineId),stop=projection.route.stops.find(s=>s.id===input.stopId);
 if(!line||!stop)return {ok:false,error:'La parada o el producto no pertenecen a la ruta.'};
 const reason=input.reason?.trim()||undefined;
 if(input.kind==='RETURN'&&!photos.length)return {ok:false,error:'La devolución requiere al menos una fotografía.'};
 if(!reason)return {ok:false,error:'Indique el motivo de la '+(input.kind==='RETURN'?'devolución':'recolocación')+'.'};
 let sourceReturnId:string|null=null;
 if(input.kind==='RELOCATION'&&input.source!==FROM_LOAD){
  const from=returnSources(history,line.id).find(s=>s.operation.id===input.source);
  if(!from)return {ok:false,error:'La procedencia no es una devolución con saldo de este producto.'};
  if(input.quantity.quantity>from.remaining)return {ok:false,error:'La recolocación excede lo que queda de esa devolución ('+from.remaining+' '+line.unit+').'};
  sourceReturnId=from.operation.id;
 }else if(input.kind==='RELOCATION'&&!input.source)return {ok:false,error:'Indique la procedencia del producto.'};
 const stored=photosOf(id,photos,deviceTime);
 const base={stopId:input.stopId,orderId:stop.salesOrderId,originLineId:input.lineId,quantity:input.quantity,reason,evidenceReference:stored[0]?.id,timestamp:deviceTime};
 const done=input.kind==='RETURN'?registerDriverRepartoT2QaReturn(projection,events,{...base,sourceDeliveryEventId:input.sourceOperationId})
  :registerDriverRepartoT2QaRelocation(projection,events,{...base,receiverCustomerId:input.receiverCustomerId,receiverOrderId:input.receiverOrderId});
 if('error' in done)return {ok:false,error:done.error};
 // El id del evento es el UUID del dispositivo (el del modelo QA es un ordinal de sesión). Una recolocación rápida usa una referencia única.
 let event:DriverRepartoT2QaOperation={...done.operation,id,evidenceReference:stored[0]?.id??null};
 if(event.kind==='RELOCATION'&&event.quickOrder)event={...event,receiverOrderId:'rapido-'+id,receiverOrderReference:'RECOLOCACION-'+id.slice(0,8).toUpperCase()};
 const operation:StoredOperation={...common(store.ownerId,deviceTime),id,seq:await store.nextSeq(),event,photoIds:stored.map(p=>p.id),...(input.kind==='RELOCATION'?{sourceReturnId}:{})};
 const added=await store.add(operation,stored);
 return added?{ok:true,operation,duplicate:false}:{ok:true,operation:(await store.get(id))!,duplicate:true};
}

/** Cantidad rechazada que se registró en devoluciones; sigue en el camión y ya está incluida en el saldo disponible. */
export const rejectedQuantity=(ops:readonly StoredOperation[],lineId:string)=>ops.filter(o=>o.state!=='rejected'&&o.returnOrigin==='RECHAZO'&&o.event.originLineId===lineId).reduce((n,o)=>n+o.event.quantity.quantity,0);
export const lineBalance=(projection:DriverRepartoT2QaProjection,ops:readonly StoredOperation[],lineId:string)=>driverRepartoT2QaBalance(projection,activeEvents(ops),lineId);
