import {DRIVER_REPARTO_T2_QA_PROJECTION,driverRepartoT2QaBalance,registerDriverRepartoT2QaRelocation,registerDriverRepartoT2QaReturn,type DriverRepartoT2QaOperation,type DriverRepartoT2QaProjection,type DriverRepartoT2QaQuantity} from '../driverRepartoT2QaModel';
import type {MobileStore,RejectionReason,StoredOperation,StoredPhoto} from './types';

/** Ruta ficticia del modelo QA existente (DRT2-04) a nombre del usuario local; nunca datos reales. */
export function projectionFor(owner:{id:string;name:string}):DriverRepartoT2QaProjection{
 const base=DRIVER_REPARTO_T2_QA_PROJECTION;
 return {...base,driver:{id:owner.id,displayName:owner.name},route:{...base.route,driverId:owner.id}};
}

/** Lo que ocurrió con un producto en la atención. Programado y cargado vienen de la ruta; lo presentado se calcula.
 *  `reason` es el atajo para un solo motivo por todo lo rechazado. */
export interface LineAttention{lineId:string;accepted:DriverRepartoT2QaQuantity;rejected?:DriverRepartoT2QaQuantity|null;reason?:string;reasons?:readonly {text:string;quantity:number|null}[];differenceReason?:string;photos?:readonly NewPhoto[]}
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

/** Suma exacta a tres decimales, que es la precisión que admite el registro. */
const milli=(n:number)=>Math.round(n*1000);
const sum=(list:readonly number[])=>list.reduce((n,x)=>n+milli(x),0)/1000;
/** Lo presentado: aceptado + rechazado. Una medida opcional solo se suma si ambas partes la informan. */
function presentedOf(accepted:DriverRepartoT2QaQuantity,rejected:DriverRepartoT2QaQuantity|null):DriverRepartoT2QaQuantity{
 if(!rejected)return {...accepted};
 const measure=(a:number|null,b:number|null)=>accepted.quantity===0?b:a===null||b===null?null:sum([a,b]);
 return {quantity:sum([accepted.quantity,rejected.quantity]),unit:accepted.unit,kg:measure(accepted.kg,rejected.kg),birds:measure(accepted.birds,rejected.birds),crates:measure(accepted.crates,rejected.crates)};
}
/** Motivos con cantidad que suman exactamente lo rechazado, o el error. */
function rejectionReasons(item:LineAttention,total:number,unit:string,product:string):RejectionReason[]|string{
 const given=(item.reasons??(item.reason?.trim()?[{text:item.reason,quantity:null}]:[])).map(r=>({text:r.text.trim(),quantity:r.quantity}));
 if(!given.length||given.some(r=>!r.text))return 'Indique el motivo del rechazo de '+product+'.';
 const list=given.map(r=>({text:r.text,quantity:given.length===1&&r.quantity===null?total:r.quantity??0}));
 if(list.some(r=>!(r.quantity>0)||!Number.isFinite(r.quantity)||unit==='jabas'&&!Number.isInteger(r.quantity)))return 'Cada motivo de '+product+' necesita una cantidad válida en '+unit+'.';
 const added=sum(list.map(r=>r.quantity));
 return milli(added)===milli(total)?list:'Los motivos de '+product+' deben sumar '+total+' '+unit+' rechazadas (suman '+added+').';
}

/**
 * Diferencia de un producto que nada explica todavía: programado − aceptado − rechazado (con sus motivos)
 * − lo que el cierre de carga ya justificó. Positiva si faltó, negativa si sobró.
 */
export function unexplainedDifference(lines:readonly {programmedQuantity:number;accreditedDifference?:number}[],accepted:number,rejected:number){
 return lines.length?sum([lines[0].programmedQuantity,-accepted,-rejected,-(lines[0].accreditedDifference??0)]):0;
}
export const groupOf=(line:{id:string;groupId?:string})=>line.groupId??line.id;

/**
 * Una única atención por cliente: todos sus productos en un registro, con las devoluciones de lo rechazado, en una sola transacción.
 * Lo entregado no se limita a lo programado; el único tope es lo que hay en el camión. Lo presentado es aceptado + rechazado.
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
  const rejected=item.rejected&&item.rejected.quantity!==0?item.rejected:null,evidence=item.photos??[],difference=item.differenceReason?.trim()||undefined;
  if([item.accepted,rejected].some(q=>q&&!validQuantity(q,line.unit)))return {ok:false,error:'Las cantidades de '+line.productName+' deben ser números válidos en '+line.unit+'.'};
  // El servidor exige las mismas medidas en lo aceptado y en lo rechazado cuando hay de ambos.
  if(rejected&&item.accepted.quantity>0&&(['kg','birds'] as const).some(k=>(item.accepted[k]===null)!==(rejected[k]===null)))return {ok:false,error:'Informe kg y aves de '+line.productName+' en lo aceptado y en lo rechazado, o en ninguno.'};
  const reasons=rejected?rejectionReasons(item,rejected.quantity,line.unit,line.productName):[];
  if(typeof reasons==='string')return {ok:false,error:reasons};
  if(rejected&&!evidence.length)return {ok:false,error:'El rechazo requiere al menos una fotografía de '+line.productName+'.'};
  const offered=item.accepted.quantity+(rejected?.quantity??0),onTruck=driverRepartoT2QaBalance(projection,events,line.id).available;
  if(offered>onTruck)return {ok:false,error:'Lo aceptado más lo rechazado de '+line.productName+' supera lo que hay en el camión ('+onTruck+' '+line.unit+').'};
  if(offered>0||difference)items.push({item,line,rejected,reasons,difference,evidence});
 }
 for(const group of new Set(order.lines.map(groupOf))){
  const lines=order.lines.filter(l=>groupOf(l)===group),given=input.lines.filter(i=>lines.some(l=>l.id===i.lineId));
  const open=unexplainedDifference(lines,sum(given.map(i=>i.accepted.quantity)),sum(given.map(i=>i.rejected?.quantity??0)));
  const mine=items.filter(i=>groupOf(i.line)===group);
  if(open===0)mine.forEach(i=>{i.difference=undefined;});
  else if(projection.connected&&!mine.some(i=>i.difference))return {ok:false,error:'Indique el motivo de la diferencia de '+lines[0].productName+': '+(open>0?'faltan ':'sobran ')+Math.abs(open)+' '+lines[0].unit+' sin explicar.'};
 }
 if(!items.some(i=>i.item.accepted.quantity>0||i.rejected))return {ok:false,error:'Indique al menos una cantidad aceptada o rechazada.'};
 const first=await store.nextSeq(),operations:StoredOperation[]=[],stored=photosOf(id,photos,deviceTime);
 for(const {item,line,rejected,reasons,difference,evidence} of items){
  const reason=reasons.map(r=>reasons.length>1?r.text+' ('+r.quantity+')':r.text).join(' · ')||undefined;
  const deliveryId=operations.length?crypto.randomUUID():id,returnId=rejected?crypto.randomUUID():null;
  const base={routeId:projection.route.id,stopId:stop.id,orderId:order.id,originLineId:line.id,productCode:line.productCode,timestamp:deviceTime,operatorId:projection.driver.id,reason:reason??null};
  operations.push({...common(store.ownerId,deviceTime),id:deliveryId,seq:first+operations.length,attentionId:id,presented:presentedOf(item.accepted,rejected),...(difference?{differenceReason:difference}:{}),photoIds:deliveryId===id?stored.map(p=>p.id):[],
   event:{...base,id:deliveryId,kind:'DELIVERY',outcome:!rejected?'ENTREGADO':item.accepted.quantity>0?'PARCIAL':'RECHAZADO',quantity:item.accepted,evidenceReference:deliveryId===id?stored[0]?.id??null:null}});
  if(!rejected||!returnId)continue;
  const taken=photosOf(returnId,evidence,deviceTime);stored.push(...taken);
  operations.push({...common(store.ownerId,deviceTime),id:returnId,seq:first+operations.length,attentionId:id,returnOrigin:'RECHAZO',reasons,photoIds:taken.map(p=>p.id),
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
 const route=await store.route();
 if(route.finish)return {ok:false,error:'La ruta tiene una finalización registrada; reanúdela para registrar algo más.'};
 const marked=(stopId?:string)=>route.unattended.some(u=>u.stopId===stopId&&u.state!=='rejected');
 if(input.kind==='DELIVERY'&&marked(input.stopId)||input.kind==='RELOCATION'&&marked(input.receiverCustomerId))return {ok:false,error:'Esa parada está registrada como no atendida.'};
 const id=opts.id??crypto.randomUUID(),deviceTime=(opts.now?.()??new Date()).toISOString();
 if(input.kind==='DELIVERY')return registerAttention(store,projection,input,photos,id,deviceTime);
 const history=await store.list(),events=activeEvents(history);
 const line=projection.orders.flatMap(o=>o.lines).find(l=>l.id===input.lineId),stop=projection.route.stops.find(s=>s.id===input.stopId);
 if(!line||!stop)return {ok:false,error:'La parada o el producto no pertenecen a la ruta.'};
 const reason=input.reason?.trim()||undefined;
 if(input.kind==='RETURN'&&!photos.length)return {ok:false,error:'La devolución requiere al menos una fotografía.'};
 if(!reason)return {ok:false,error:'Indique el motivo de la '+(input.kind==='RETURN'?'devolución':'recolocación')+'.'};
 let sourceReturnId:string|null=null;
 if(input.kind==='RELOCATION'&&projection.connected){
  if(input.source===FROM_LOAD)return {ok:false,error:'Solo se recoloca producto de una devolución; lo no presentado conserva su asignación.'};
  if(!input.receiverOrderId)return {ok:false,error:'Elija un pedido de la ruta como receptor.'};
  const receiving=projection.orders.find(o=>o.id===input.receiverOrderId);
  if(receiving?.lines.every(l=>l.productCode!==line.productCode))return {ok:false,error:'El pedido receptor no tiene ese producto.'};
  if(receiving?.lines.some(l=>l.id===line.id))return {ok:false,error:'La recolocación va a otro pedido.'};
 }
 if(input.kind==='RELOCATION'&&input.source!==FROM_LOAD){
  const from=returnSources(history,line.id).find(s=>s.operation.id===input.source);
  if(!from)return {ok:false,error:'La procedencia no es una devolución con saldo de este producto.'};
  if(input.quantity.quantity>from.remaining)return {ok:false,error:'La recolocación excede lo que queda de esa devolución ('+from.remaining+' '+line.unit+').'};
  sourceReturnId=from.operation.id;
 }else if(input.kind==='RELOCATION'){
  if(!input.source)return {ok:false,error:'Indique la procedencia del producto.'};
  // Lo devuelto solo sale declarando su devolución: así el historial y los saldos no se descuadran.
  const free=sum([driverRepartoT2QaBalance(projection,events,line.id).available,-returnsBalance(history,line.id)]);
  if(input.quantity.quantity>free)return {ok:false,error:'La recolocación desde la carga excede el saldo sin devoluciones ('+Math.max(0,free)+' '+line.unit+'). Lo devuelto se recoloca desde su devolución.'};
 }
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

export const returnsBalance=(ops:readonly StoredOperation[],lineId:string)=>sum(returnSources(ops,lineId).map(s=>s.remaining));

/**
 * Cantidades y saldos de un producto, calculados desde las operaciones (no hay tabla de saldos).
 * No presentado = cargado − presentado, y conserva su asignación al pedido.
 */
export function lineSummary(projection:DriverRepartoT2QaProjection,ops:readonly StoredOperation[],lineId:string){
 const order=projection.orders.find(o=>o.lines.some(l=>l.id===lineId))!,line=order.lines.find(l=>l.id===lineId)!;
 const live=ops.filter(o=>o.state!=='rejected'),balance=lineBalance(projection,ops,lineId);
 const attended=live.some(o=>o.event.kind==='DELIVERY'&&o.event.orderId===order.id);
 const rejected=rejectedQuantity(ops,lineId),presented=sum([balance.delivered,rejected]);
 const fromLoad=sum(live.filter(o=>o.event.kind==='RELOCATION'&&o.event.originLineId===lineId&&!o.sourceReturnId).map(o=>o.event.quantity.quantity));
 const returns=returnsBalance(ops,lineId),assigned=Math.max(0,sum([balance.loaded,-presented,-fromLoad]));
 return {line,attended,programmed:line.programmedQuantity,loaded:balance.loaded,presented,accepted:balance.delivered,rejected,
  notPresented:Math.max(0,sum([balance.loaded,-presented])),returnedLater:sum([balance.returnedByCustomer]),relocated:balance.relocated,
  onTruck:balance.available,assigned,returns,unassigned:Math.max(0,sum([balance.available,-assigned,-returns]))};
}

/** Historial de cada devolución de un producto: lo devuelto, lo recolocado desde ella y lo que queda. */
export function returnHistory(ops:readonly StoredOperation[],lineId:string){
 const live=ops.filter(o=>o.state!=='rejected');
 return live.filter(o=>o.event.kind==='RETURN'&&o.event.originLineId===lineId).map(o=>{
  const moves=live.filter(r=>r.sourceReturnId===o.id);
  return {operation:o,moves,remaining:sum([o.event.quantity.quantity,...moves.map(r=>-r.event.quantity.quantity)])};
 });
}

/** Una atención sincronizada no se edita ni se borra: solo se anota la solicitud. No anula nada mientras falten permisos y contrato. */
export async function requestCorrection(store:MobileStore,id:string,text:string,now:()=>Date=()=>new Date()):Promise<{ok:true}|{ok:false;error:string}>{
 const op=await store.get(id),reason=text.trim();
 if(!op||op.state!=='synced')return {ok:false,error:'Solo se solicita corrección de una operación sincronizada.'};
 if(!reason)return {ok:false,error:'Explique qué hay que corregir.'};
 const key=op.attentionId??op.id,group=(await store.list()).filter(o=>(o.attentionId??o.id)===key);
 if(group.some(o=>o.correction))return {ok:false,error:'Esta operación ya tiene una solicitud de corrección.'};
 const correction={text:reason,requestedAt:now().toISOString()};
 for(const o of group)await store.update(o.id,{correction});
 return {ok:true};
}
