import type {DriverRepartoT2QaProjection} from '../driverRepartoT2QaModel';
import {decodes,UNREADABLE_PHOTO} from './photo';
import {lineSummary} from './operations';
import {NetworkUnavailable,RetainedByServer,type SyncEnvelope,type SyncPhoto,type SyncReply,type SyncTransport} from './receiver';
import type {MobileStore,StoredOperation} from './types';

/**
 * AVZ-INT-05 · transporte autenticado contra f2_rut_route, f2_rut_photo, f2_rut_submit y f2_rut_close_route
 * (docs/AVZ-RUT-02A-contrato-backend.md). La identidad la pone la sesión del cliente; aquí no hay credenciales.
 */
export type Rpc=(name:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error:{message?:string;code?:string}|null;status:number}>;

export interface ServerProduct{orderId:string;originLineId:string;productCode:string|null;productCodeSource:string;captures:{id:string;crates?:number;net?:number;assignmentLabel?:string}[];assignedCrates:number|null}
export interface ServerStop{stopId:string;orderId:string;customer:string|null;products:ServerProduct[];tickets:{identifier?:string}[]}
export interface ServerBalance{captureId:string;loaded:number|null;accepted:number;rejected:number;returned:number;relocated:number;physicalRemaining:number|null}
export interface ServerRoute{
 routeId:string;qaReady?:boolean;
 closure:{trailer:string;association:{driverName:string;vehicleId:string;plate:string};lines:{orderId:string;lineId:string;assigned?:number;loaded?:number;reason?:string}[]};
 stops:ServerStop[];balances:ServerBalance[];operations:{operationId:string;receiptId:string}[];
 routeClosure:{closedAt:string;pendingWarehouseReceipt:boolean;inventoryApplied:boolean}|null;
}
export interface ServerDay{day:string;ownerId:string;routes:ServerRoute[];integrationReady:boolean}

async function call(rpc:Rpc,name:string,args:Record<string,unknown>){
 let reply:Awaited<ReturnType<Rpc>>;
 try{reply=await rpc(name,args);}catch{throw new NetworkUnavailable();}
 if(!reply.error)return reply.data;
 const code=reply.error.message??reply.error.code??'ERROR';
 if(!reply.status)throw new NetworkUnavailable();
 if(reply.status===503)throw new RetainedByServer(code);
 throw Object.assign(new Error(code),{status:reply.status});
}

export async function fetchRoutes(rpc:Rpc,day:string):Promise<ServerDay>{return await call(rpc,'f2_rut_route',{p_day:day}) as ServerDay;}

/** La ruta del servidor como la usan las pantallas: parada por pedido y una línea por pesada, sin repartir cantidades. */
export function projectionFromRoute(day:string,ownerId:string,route:ServerRoute):DriverRepartoT2QaProjection{
 const a=route.closure.association;
 const orders=route.stops.map(stop=>({id:stop.orderId,reference:stop.tickets.map(t=>t.identifier).filter(Boolean).join(', ')||stop.orderId,customerId:stop.stopId,
  lines:stop.products.flatMap(p=>{
   const closed=route.closure.lines.find(l=>l.orderId===stop.orderId&&l.lineId===p.originLineId);
   const justified=closed?.reason?.trim()?Number(closed.assigned??0)-Number(closed.loaded??0):0;
   return p.captures.map((c,i)=>({id:c.id,productCode:p.productCode??p.originLineId,originLineId:p.originLineId,groupId:stop.orderId+'|'+p.originLineId,
    productName:(c.assignmentLabel??p.productCode??p.originLineId)+(p.captures.length>1?' · pesada '+(i+1):''),
    programmedQuantity:Number(p.assignedCrates??0),loadedQuantity:Number(c.crates??0),loadedKg:c.net??null,unit:'jabas',accreditedDifference:justified}));
  })}));
 return {connected:true,driver:{id:ownerId,displayName:a.driverName},vehicle:{id:a.vehicleId,code:route.closure.trailer,plate:a.plate},
  customers:route.stops.map(s=>({id:s.stopId,displayName:s.customer??'Pedido '+s.orderId,destination:'Pedido '+s.orderId})),orders,
  route:{id:route.routeId,reference:'Tráiler '+route.closure.trailer,routeDate:day,driverId:ownerId,vehicleId:a.vehicleId,status:'in_progress',
   stops:route.stops.map((s,i)=>({id:s.stopId,plannedSequence:i+1,customerId:s.stopId,salesOrderId:s.orderId,status:'pending',scheduledWindow:'—'}))}};
}

const base64=(bytes:ArrayBuffer)=>{const view=new Uint8Array(bytes);let s='';for(let i=0;i<view.length;i+=0x8000)s+=String.fromCharCode(...view.subarray(i,i+0x8000));return btoa(s);};
const meta=(p:SyncPhoto)=>({id:p.id,mime:p.mime,size:p.size,takenAt:p.takenAt});
const none=(unit:string)=>({quantity:0,unit,kg:null,birds:null,crates:null});

export function serverTransport(rpc:Rpc,day:string,projection:DriverRepartoT2QaProjection):SyncTransport{
 const lines=projection.orders.flatMap(o=>o.lines.map(l=>({...l,orderId:o.id})));
 const real=(captureId:string)=>{const l=lines.find(x=>x.id===captureId);if(!l?.originLineId)throw new Error('La línea no pertenece a la ruta.');return {originLineId:l.originLineId,captureId};};
 return {async send(e:SyncEnvelope):Promise<SyncReply>{
  const photos=[...e.photos,...(e.lines??[]).flatMap(l=>l.rejection?.photos??[])];
  try{
   // Primero las fotografías (reenviarlas es inocuo); el sobre solo lleva sus datos, nunca los bytes.
   for(const p of photos){
    if(!await decodes(p.bytes,p.mime))return {status:'rejected',receiptId:null,reason:UNREADABLE_PHOTO};
    const stored=await call(rpc,'f2_rut_photo',{p_day:day,p_route:e.routeId,p_operation:e.operationId,p_photo:meta(p),p_base64:base64(p.bytes)}) as {status?:string};
    if(stored?.status!=='stored'&&stored?.status!=='duplicate')throw new Error('fotografía sin confirmación del servidor');
   }
   let envelope:Record<string,unknown>={...e,photos:e.photos.map(meta)};
   if(e.lines){
    const given=e.lines.map(l=>({...l,...real(l.originLineId),rejection:l.rejection&&{...l.rejection,photos:l.rejection.photos.map(meta)}}));
    // El contrato exige una entrada por cada pesada del pedido, también las que quedaron en cero.
    const rest=lines.filter(l=>e.lines!.length&&l.orderId===e.lines![0].orderId&&!e.lines!.some(x=>x.originLineId===l.id))
     .map(l=>({orderId:l.orderId,productCode:l.productCode,...real(l.id),presented:none(l.unit),accepted:none(l.unit),rejection:null}));
    envelope={...envelope,lines:[...given,...rest]};
   }else envelope={...envelope,...real(e.originLineId!)};
   const reply=await call(rpc,'f2_rut_submit',{p_day:day,p_envelope:envelope}) as {status:SyncReply['status'];receiptId:string|null;code?:string;reason?:string};
   return {status:reply.status,receiptId:reply.receiptId,reason:reply.status==='rejected'?[reply.code,reply.reason].filter(Boolean).join(' · '):undefined};
  }catch(error){
   const status=(error as {status?:number}).status;
   // Datos que el servidor no admite: no se arreglan reintentando solos. Sesión y fallos del servidor siguen pendientes.
   if(status===400||status===409)return {status:'rejected',receiptId:null,reason:(error as Error).message};
   throw error;
  }
 }};
}

/** UUID estable para la misma ruta y los mismos acuses: repetir el cierre tras una respuesta perdida no crea otro. */
async function requestId(parts:readonly string[]){
 const h=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(parts.join('|'))));
 h[6]=h[6]&0x0f|0x40;h[8]=h[8]&0x3f|0x80;
 const x=[...h.slice(0,16)].map(b=>b.toString(16).padStart(2,'0')).join('');
 return [x.slice(0,8),x.slice(8,12),x.slice(12,16),x.slice(16,20),x.slice(20)].join('-');
}

/** Motivos que impiden cerrar, con lo que este dispositivo y el servidor saben. No ve operaciones de otros dispositivos sin enviar. */
export async function closeBlockers(store:MobileStore,projection:DriverRepartoT2QaProjection,route:ServerRoute):Promise<string[]>{
 const ops=await store.list(),out:string[]=[];
 const count=(f:(o:StoredOperation)=>boolean)=>new Set(ops.filter(f).map(o=>o.attentionId??o.id)).size;
 const waiting=count(o=>o.state==='pending'||o.state==='syncing'),refused=count(o=>o.state==='rejected');
 if(waiting)out.push(waiting+' operación(es) pendientes o retenidas en este dispositivo.');
 if(refused)out.push(refused+' operación(es) rechazadas sin resolver.');
 // Regla conservadora pendiente de confirmación: ninguna parada puede quedar sin atención (un rechazo total sí la atiende).
 const open=projection.route.stops.filter(s=>!ops.some(o=>o.state!=='rejected'&&o.event.kind==='DELIVERY'&&o.event.stopId===s.id)).length;
 if(open)out.push(open+' parada(s) sin atender.');
 let photos=0;for(const o of ops)photos+=(await store.photos(o.id)).length;
 if(photos)out.push(photos+' fotografía(s) sin acuse del servidor.');
 // Para el QA, un solo dispositivo por ruta: los acuses del servidor y los locales deben ser los mismos.
 const local=new Set(ops.filter(o=>o.state==='synced').map(o=>o.receiptId!)),server=new Set(route.operations.map(o=>o.receiptId));
 const foreign=[...server].filter(r=>!local.has(r)).length,unknown=[...local].filter(r=>!server.has(r)).length;
 if(foreign)out.push(foreign+' operación(es) del servidor no salieron de este dispositivo.');
 if(unknown)out.push(unknown+' acuse(s) de este dispositivo que el servidor no reconoce.');
 if(!waiting&&!refused)for(const b of route.balances){
  if(!projection.orders.some(o=>o.lines.some(l=>l.id===b.captureId)))continue;
  const s=lineSummary(projection,ops,b.captureId);
  if([s.loaded-(b.loaded??NaN),s.accepted-b.accepted,s.rejected-b.rejected,s.returnedLater-b.returned,s.relocated-b.relocated,s.onTruck-(b.physicalRemaining??NaN)].some(d=>d!==0))out.push('El saldo de '+s.line.productName+' no coincide con el del servidor.');
 }
 return out;
}

export async function closeRoute(rpc:Rpc,day:string,store:MobileStore,projection:DriverRepartoT2QaProjection):Promise<{ok:true;pendingWarehouseReceipt:boolean;replayed:boolean}|{ok:false;blockers:string[]}>{
 const route=(await fetchRoutes(rpc,day)).routes.find(r=>r.routeId===projection.route.id);
 if(!route)return {ok:false,blockers:['El servidor ya no reconoce la ruta para este usuario.']};
 const blockers=await closeBlockers(store,projection,route);
 if(blockers.length)return {ok:false,blockers};
 const receipts=route.operations.map(o=>o.receiptId).sort();
 const done=await call(rpc,'f2_rut_close_route',{p_day:day,p_route:route.routeId,p_request:await requestId([store.ownerId,day,route.routeId,...receipts]),p_expected_receipts:receipts}) as {pendingWarehouseReceipt:boolean;replayed:boolean};
 return {ok:true,pendingWarehouseReceipt:done.pendingWarehouseReceipt,replayed:done.replayed};
}
