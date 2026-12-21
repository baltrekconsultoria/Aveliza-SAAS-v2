/**
 * Contrato mínimo de sincronización (borrador) y receptor SIMULADO en memoria para pruebas y demostración.
 * No es un backend: no persiste, no autentica, no conoce datos reales. Sirve para verificar idempotencia, rechazos e interrupciones.
 */
export interface SyncPhoto{id:string;mime:string;size:number;takenAt:string;bytes:ArrayBuffer}
export interface SyncEnvelope{
 protocol:1;
 /** UUID del dispositivo. El servidor lo usa como clave de idempotencia (por usuario autenticado). */
 operationId:string;
 seq:number;
 deviceTime:string;
 kind:'DELIVERY'|'RETURN'|'RELOCATION';
 routeId:string;stopId:string;orderId:string;originLineId:string;productCode:string;
 quantity:{quantity:number;unit:string;kg:number|null;birds:number|null;crates:number|null};
 outcome?:'ENTREGADO'|'PARCIAL'|'RECHAZADO';
 reason:string|null;
 sourceOperationId?:string;
 receiverCustomerId?:string;receiverOrderId?:string;receiverOrderReference?:string;quickOrder?:boolean;
 photos:SyncPhoto[];
}
export type SyncReply={status:'accepted'|'duplicate'|'rejected';receiptId:string|null;reason?:string};
export interface SyncTransport{send(envelope:SyncEnvelope):Promise<SyncReply>}
export class NetworkUnavailable extends Error{constructor(message='Sin conexión con el servidor.'){super(message);this.name='NetworkUnavailable';}}

const hashOf=(e:SyncEnvelope)=>JSON.stringify({...e,photos:e.photos.map(p=>[p.id,p.mime,p.size,p.takenAt,new Uint8Array(p.bytes).reduce((n,b)=>(n*31+b)>>>0,7)])});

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
   const problem=this.check(e);
   if(problem)reply={status:'rejected',receiptId:null,reason:problem};
   else{const receiptId='rcpt-'+(this.received.size+1).toString().padStart(4,'0');this.received.set(key,{hash,receiptId,envelope:e});reply={status:'accepted',receiptId};}
  }
  if(this.loseResponses>0){this.loseResponses--;throw new NetworkUnavailable('Se perdió la respuesta del servidor.');}
  return reply;
 }
 private check(e:SyncEnvelope):string|null{
  if(e.routeId!==this.knownRouteId)return 'La ruta no existe.';
  if(!e.operationId||!Number.isFinite(Date.parse(e.deviceTime)))return 'Operación o hora no válidas.';
  if(!(e.quantity.quantity>=0))return 'Cantidad no válida.';
  if((e.kind==='RETURN'||e.outcome==='RECHAZADO')&&!e.photos.length)return 'Falta la fotografía obligatoria.';
  if((e.kind!=='DELIVERY'||e.outcome!=='ENTREGADO')&&!e.reason)return 'Falta el motivo.';
  return this.rejectIf?.(e)??null;
 }
}
