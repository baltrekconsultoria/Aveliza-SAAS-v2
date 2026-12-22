/**
 * Contrato mínimo de sincronización (borrador) y receptor SIMULADO en memoria para pruebas y demostración.
 * No es un backend: no persiste, no autentica, no conoce datos reales. Sirve para verificar idempotencia, rechazos e interrupciones.
 */
export interface SyncPhoto{id:string;mime:string;size:number;takenAt:string;bytes:ArrayBuffer}
export interface SyncQuantity{quantity:number;unit:string;kg:number|null;birds:number|null;crates:number|null}
/** Varios motivos por producto, cada uno con su cantidad: suman exactamente lo rechazado. */
export interface SyncReason{text:string;quantity:number|null}
/** Un producto dentro de la atención. La devolución de lo rechazado va dentro, para guardarse en la misma transacción. */
export interface SyncAttentionLine{
 orderId:string;originLineId:string;productCode:string;
 presented:SyncQuantity|null;accepted:SyncQuantity;differenceReason?:string;
 rejection:{returnOperationId:string;quantity:SyncQuantity;reasons:SyncReason[];photos:SyncPhoto[]}|null;
}
export interface SyncEnvelope{
 protocol:2;
 /** UUID del dispositivo. El servidor lo usa como clave de idempotencia (por usuario autenticado). */
 operationId:string;
 seq:number;
 deviceTime:string;
 kind:'DELIVERY'|'RETURN'|'RELOCATION';
 routeId:string;
 /** La atención es única por ruta y cliente; `stopId` identifica al cliente dentro de la ruta. */
 stopId:string;
 /** Solo DELIVERY. */
 lines?:SyncAttentionLine[];
 /** Solo RETURN y RELOCATION. */
 orderId?:string;originLineId?:string;productCode?:string;quantity?:SyncQuantity;
 reasons?:SyncReason[];sourceOperationId?:string;
 reason?:string|null;source?:{type:'LOAD'}|{type:'RETURN';returnOperationId:string};
 receiverCustomerId?:string;receiverOrderId?:string;receiverOrderReference?:string;quickOrder?:boolean;
 photos:SyncPhoto[];
}
export type SyncReply={status:'accepted'|'duplicate'|'rejected';receiptId:string|null;reason?:string};
export interface SyncTransport{send(envelope:SyncEnvelope):Promise<SyncReply>}
/** El servidor no puede resolverla todavía (dependencia pendiente): la operación sigue en la cola. */
export class RetainedByServer extends Error{constructor(message:string){super(message);this.name='RetainedByServer';}}
export class NetworkUnavailable extends Error{constructor(message='Sin conexión con el servidor.'){super(message);this.name='NetworkUnavailable';}}

const hashOf=(e:SyncEnvelope)=>JSON.stringify(e,(_,v)=>v instanceof ArrayBuffer?new Uint8Array(v).reduce((n,x)=>(n*31+x)>>>0,7):v);

export type ReceiverMode='online'|'offline';
export class SimulatedDeliveryReceiver{
 mode:ReceiverMode='online';
 /** Cuántas respuestas perder tras guardar (simula cortarse la red a mitad de la sincronización). */
 loseResponses=0;
 /** Regla de rechazo opcional para pruebas: devuelve el motivo o null. */
 rejectIf:((e:SyncEnvelope)=>string|null)|null=null;
 readonly received=new Map<string,{hash:string;receiptId:string;envelope:SyncEnvelope}>();
 attempts=0;
 constructor(private readonly knownRouteId='qa-route-t2-001'){}
 transportFor(actorId:string):SyncTransport{return {send:e=>this.receive(actorId,e)};}
 receivedFor(actorId:string){return [...this.received].filter(([k])=>k.startsWith(actorId+'|')).map(([,v])=>v);}
 private async receive(actor:string,e:SyncEnvelope):Promise<SyncReply>{
  this.attempts++;
  if(this.mode==='offline')throw new NetworkUnavailable();
  const key=actor+'|'+e.operationId,hash=hashOf(e),prior=this.received.get(key);
  let reply:SyncReply;
  if(prior)reply=prior.hash===hash?{status:'duplicate',receiptId:prior.receiptId}:{status:'rejected',receiptId:null,reason:'El identificador ya se recibió con otro contenido.'};
  else{
   const problem=this.check(actor,e);
   if(problem)reply={status:'rejected',receiptId:null,reason:problem};
   else{const receiptId='rcpt-'+(this.received.size+1).toString().padStart(4,'0');this.received.set(key,{hash,receiptId,envelope:e});reply={status:'accepted',receiptId};}
  }
  if(this.loseResponses>0){this.loseResponses--;throw new NetworkUnavailable('Se perdió la respuesta del servidor.');}
  return reply;
 }
 private check(actor:string,e:SyncEnvelope):string|null{
  if(e.protocol!==2)return 'Versión de protocolo no admitida.';
  if(e.routeId!==this.knownRouteId)return 'La ruta no existe.';
  if(!e.operationId||!Number.isFinite(Date.parse(e.deviceTime)))return 'Operación o hora no válidas.';
  const mine=this.receivedFor(actor).map(r=>r.envelope);
  if(e.kind==='DELIVERY'){
   if(!e.lines?.length||new Set(e.lines.map(l=>l.originLineId)).size!==e.lines.length)return 'Productos de la atención no válidos.';
   if(mine.some(o=>o.kind==='DELIVERY'&&o.routeId===e.routeId&&o.stopId===e.stopId))return 'El cliente ya tiene una atención registrada.';
   for(const l of e.lines){
    if(!(l.accepted.quantity>=0))return 'Cantidad no válida.';
    if(l.rejection){
     if(!(l.rejection.quantity.quantity>0))return 'Cantidad rechazada no válida.';
     if(!l.rejection.reasons.length||l.rejection.reasons.some(r=>!r.text.trim()))return 'Falta el motivo.';
     if(Math.round(l.rejection.reasons.reduce((n,r)=>n+(r.quantity??0),0)*1000)!==Math.round(l.rejection.quantity.quantity*1000))return 'Los motivos no suman lo rechazado.';
     if(!l.rejection.photos.length)return 'Falta la fotografía obligatoria.';
    }
    if(l.presented&&Math.round(l.presented.quantity*1000)!==Math.round((l.accepted.quantity+(l.rejection?.quantity.quantity??0))*1000))return 'Lo presentado no es aceptado más rechazado.';
   }
  }else{
   if(!(e.quantity&&e.quantity.quantity>0))return 'Cantidad no válida.';
   if(e.kind==='RETURN'){
    if(!e.photos.length)return 'Falta la fotografía obligatoria.';
    if(!e.reasons?.some(r=>r.text.trim()))return 'Falta el motivo.';
    if(!mine.some(o=>o.operationId===e.sourceOperationId&&o.lines?.some(l=>l.originLineId===e.originLineId)))return 'La entrega de origen no fue recibida.';
   }else{
    if(!e.reason)return 'Falta el motivo.';
    if(!e.source)return 'Falta la procedencia.';
    const from=e.source.type==='RETURN'?e.source.returnOperationId:null;
    if(from&&!mine.some(o=>o.kind==='RETURN'&&o.operationId===from||o.lines?.some(l=>l.rejection?.returnOperationId===from)))return 'La devolución de origen no fue recibida.';
   }
  }
  return this.rejectIf?.(e)??null;
 }
}
