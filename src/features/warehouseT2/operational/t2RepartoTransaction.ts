/**
 * PERSIST-05: isolated synthetic reference ledger. No real authorization,
 * persistence, file upload, inventory write or operational UI integration.
 * Starting quantities come from DEPARTED reservations, never planned orders.
 */
import type {DispatchState} from "./t2DispatchTransaction";
import type {T2InventoryUnit,T2InventoryIdentity} from "./t2InventoryContract";
type Stop={id:string;customerId:string;orderId:string;sequence:number};
type Line={id:string;stopId:string;assignmentId:string;reservationId:string;demandId:string;bucketId:string;lotId:string;identity:T2InventoryIdentity;loaded:number;version:number};
type Evidence={id:string;scope:"SYNTHETIC_QA";routeId:string;kind:"DELIVERY_EXCEPTION"|"CUSTOMER_RETURN";verifiedFixture:true};
type ReceiverDemand={id:string;stopId:string;orderId:string;identity:T2InventoryIdentity;remaining:number;version:number;sourceRevision:string;scope:"SYNTHETIC_QA"};
type Arrival={stopId:string;actualSequence:number;observedAt:string;source:"AUTO"|"MANUAL";reason:string|null};
type Base={requestKey:string;expectedRouteVersion:number;stopId:string};
type Quantity=Base&{lineId:string;expectedLineVersion:number;quantity:number;unit:T2InventoryUnit};
type Kind="STOP_ARRIVAL"|"DELIVERY"|"CUSTOMER_RETURN"|"RELOCATION"|"WAREHOUSE_HANDOFF";
export type RepartoCommand=
 |(Base&{kind:"STOP_ARRIVAL";observedAt:string;source:"AUTO"|"MANUAL";reason?:string})
 |(Quantity&{kind:"DELIVERY";outcome:"ENTREGADO"|"PARCIAL"|"RECHAZADO";reason?:string;evidenceId?:string})
 |(Quantity&{kind:"CUSTOMER_RETURN";deliveryKey:string;reason:string;evidenceId:string})
 |(Quantity&{kind:"RELOCATION";receiverStopId:string;receiverOrderId:string;receiverDemandId:string;expectedReceiverVersion:number;receiverSourceRevision:string;reason:string})
 |(Quantity&{kind:"WAREHOUSE_HANDOFF";reason:string});
type Entry={key:string;kind:Kind;lineId:string|null;stopId:string;quantity:number;unit:T2InventoryUnit|null;actorId:string;recordedAt:string;deliveryKey:string|null;receiverDemandId:string|null;reason:string|null;evidenceId:string|null};
type Receipt={fingerprint:string;ref:string};
export type RepartoState={scope:"SYNTHETIC_QA";routeId:string;loadId:string;driverId:string;version:number;status:"IN_PROGRESS";stops:readonly Stop[];lines:ReadonlyMap<string,Line>;arrivals:readonly Arrival[];events:readonly Entry[];receipts:ReadonlyMap<string,Receipt>;evidence:ReadonlyMap<string,Evidence>;receiverDemands:ReadonlyMap<string,ReceiverDemand>};
export type RepartoFixtureContext={scope:"SYNTHETIC_QA";actorId:string;recordedAt:string;allowed:ReadonlySet<Kind>;routeId:string};
type Result={state:RepartoState;outcome:{ok:true;ref:string}|{ok:false;code:string};replayed:boolean};
type Binding={lineId:string;stopId:string;assignmentId:string;demandId:string;bucketId:string};
const filled=(x:unknown,max=240):x is string=>typeof x==="string"&&x.trim().length>0&&x.length<=max;
const nat=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0;
const inc=(x:number)=>nat(x)&&x<Number.MAX_SAFE_INTEGER;
const unique=(xs:readonly string[])=>new Set(xs).size===xs.length;
const fail=(s:RepartoState,code:string):Result=>({state:s,outcome:{ok:false,code},replayed:false});
function canonical(v:unknown):string{
 if(Array.isArray(v))return "["+v.map(canonical).join(",")+"]";
 if(v&&typeof v==="object"){const o=v as Record<string,unknown>;return "{"+Object.keys(o).sort().filter(k=>o[k]!==undefined).map(k=>JSON.stringify(k)+":"+canonical(o[k])).join(",")+"}";}
 return JSON.stringify(v);
}
const identityMatch=(a:T2InventoryIdentity,b:T2InventoryIdentity)=>a.productId===b.productId&&a.variantId===b.variantId&&a.sizeId===b.sizeId&&a.sex===b.sex&&a.conditionId===b.conditionId&&a.unit===b.unit;
export function createRepartoFixture(dispatch:DispatchState,route:{id:string;loadId:string;driverId:string;stops:readonly Stop[]},bindings:readonly Binding[],evidence:readonly Evidence[],receiverDemands:readonly ReceiverDemand[]=[]):RepartoState{
 const load=dispatch.loads.get(route.loadId);
 if(dispatch.scope!=="SYNTHETIC_QA"||!load||load.state!=="LOCKED"||![route.id,route.loadId,route.driverId].every(x=>filled(x))||!route.stops.length||!unique(route.stops.map(x=>x.id))||!unique(route.stops.map(x=>x.orderId))||!unique(bindings.map(x=>x.lineId))||!unique(evidence.map(x=>x.id))||!unique(receiverDemands.map(x=>x.id)))throw Error("REPARTO_INVALID_FIXTURE");
 const stops=[...route.stops].sort((a,b)=>a.sequence-b.sequence);
 if(stops.some((x,i)=>![x.id,x.customerId,x.orderId].every(v=>filled(v))||x.sequence!==i+1))throw Error("REPARTO_INVALID_STOPS");
 const expected=new Set<string>();
 const active=[...dispatch.assignments.values()].filter(a=>a.loadId===load.id&&a.state==="ACTIVE");
 if(!active.length||!unique(active.map(a=>a.reservationId)))throw Error("REPARTO_INVALID_ASSIGNMENTS");
 for(const a of active){
  const r=dispatch.inventory.reservations.get(a.reservationId);
  if(!r||r.status!=="DEPARTED")throw Error("REPARTO_NOT_DEPARTED");
  for(const l of r.lines)expected.add(JSON.stringify([a.id,l.demandId,l.bucketId]));
 }
 const lines=new Map<string,Line>();
 for(const b of bindings){
  const k=JSON.stringify([b.assignmentId,b.demandId,b.bucketId]),a=dispatch.assignments.get(b.assignmentId),stop=stops.find(x=>x.id===b.stopId);
  const r=a&&dispatch.inventory.reservations.get(a.reservationId),part=r?.lines.find(x=>x.demandId===b.demandId&&x.bucketId===b.bucketId),d=dispatch.inventory.demands.get(b.demandId),bucket=dispatch.inventory.buckets.get(b.bucketId);
  if(!expected.delete(k)||!filled(b.lineId)||!a||!r||!stop||!part||!d||!bucket||bucket.scope!==dispatch.scope||d.externalOrderId!==stop.orderId||!identityMatch(d.identity,bucket.identity)||!nat(part.quantity)||part.quantity===0)throw Error("REPARTO_INVALID_BINDING");
  lines.set(b.lineId,{id:b.lineId,stopId:stop.id,assignmentId:a.id,reservationId:r.id,demandId:d.id,bucketId:bucket.id,lotId:bucket.lotId,identity:{...bucket.identity},loaded:part.quantity,version:0});
 }
 if(expected.size||!lines.size||evidence.some(e=>!filled(e.id)||e.scope!==dispatch.scope||e.routeId!==route.id||e.verifiedFixture!==true||!["DELIVERY_EXCEPTION","CUSTOMER_RETURN"].includes(e.kind)))throw Error("REPARTO_INCOMPLETE_BINDING_OR_EVIDENCE");
 if(receiverDemands.some(d=>!filled(d.id)||d.scope!==dispatch.scope||!filled(d.sourceRevision)||!nat(d.remaining)||!inc(d.version)||!stops.some(s=>s.id===d.stopId&&s.orderId===d.orderId)||dispatch.inventory.demands.has(d.id)))throw Error("REPARTO_INVALID_RECEIVER_DEMAND");
 return {scope:"SYNTHETIC_QA",routeId:route.id,loadId:route.loadId,driverId:route.driverId,version:0,status:"IN_PROGRESS",stops:structuredClone(stops),lines,arrivals:[],events:[],receipts:new Map(),evidence:new Map(evidence.map(e=>[e.id,{...e}])),receiverDemands:new Map(receiverDemands.map(d=>[d.id,structuredClone(d)]))};
}
export function readRepartoBalance(s:RepartoState,id:string){
 const l=s.lines.get(id);if(!l)return null;
 const sum=(kind:Kind)=>s.events.filter(e=>e.lineId===id&&e.kind===kind).reduce((n,e)=>n+e.quantity,0);
 const delivered=sum("DELIVERY"),returned=sum("CUSTOMER_RETURN"),relocated=sum("RELOCATION"),handoff=sum("WAREHOUSE_HANDOFF");
 // Relocation is a direct delivery to the other client, not a second stock load.
 return {loaded:l.loaded,delivered,returned,relocated,handoff,available:l.loaded-delivered+returned-relocated-handoff};
}
export function executeRepartoFixture(s:RepartoState,c:RepartoCommand,ctx:RepartoFixtureContext):Result{
 if(s.scope!=="SYNTHETIC_QA"||ctx.scope!==s.scope||ctx.routeId!==s.routeId||ctx.actorId!==s.driverId||!filled(ctx.actorId)||!Number.isFinite(Date.parse(ctx.recordedAt))||!filled(c.requestKey)||!ctx.allowed.has(c.kind))return fail(s,"REPARTO_PERMISSION_DENIED");
 const fingerprint=canonical({actor:ctx.actorId,command:c}),prior=s.receipts.get(c.requestKey);
 if(prior)return prior.fingerprint===fingerprint?{state:s,outcome:{ok:true,ref:prior.ref},replayed:true}:fail(s,"REPARTO_IDEMPOTENCY_CONFLICT");
 if(s.status!=="IN_PROGRESS"||!inc(s.version)||s.version!==c.expectedRouteVersion)return fail(s,"REPARTO_VERSION_CONFLICT");
 const stop=s.stops.find(x=>x.id===c.stopId);if(!stop)return fail(s,"REPARTO_STOP_NOT_FOUND");
 let arrivals=s.arrivals;const lines=new Map(s.lines),receiverDemands=new Map(s.receiverDemands);
 let lineId:string|null=null,quantity=0,unit:T2InventoryUnit|null=null,deliveryKey:string|null=null,receiverDemandId:string|null=null,evidenceId:string|null=null,reason:string|null=null;
 const arrived=(id:string)=>s.arrivals.some(a=>a.stopId===id);
 const evidenceOK=(id:string|undefined,kind:Evidence["kind"])=>!!id&&s.evidence.get(id)?.kind===kind&&!s.events.some(e=>e.evidenceId===id);
 if(c.kind==="STOP_ARRIVAL"){
  if(arrived(stop.id)||!["AUTO","MANUAL"].includes(c.source)||!Number.isFinite(Date.parse(c.observedAt)))return fail(s,"REPARTO_INVALID_ARRIVAL");
  const expected=s.stops.find(x=>!arrived(x.id));
  if((expected?.id!==stop.id||c.source==="MANUAL")&&!filled(c.reason,500))return fail(s,"REPARTO_ARRIVAL_REASON_REQUIRED");
  reason=filled(c.reason,500)?c.reason.trim():null;
  arrivals=[...s.arrivals,{stopId:stop.id,actualSequence:s.arrivals.length+1,observedAt:c.observedAt,source:c.source,reason}];
 }else{
  const l=s.lines.get(c.lineId),balance=readRepartoBalance(s,c.lineId);
  if(!l||!balance||l.stopId!==stop.id||!arrived(stop.id)||!inc(l.version)||l.version!==c.expectedLineVersion||c.unit!==l.identity.unit||!nat(c.quantity)||!nat(balance.available))return fail(s,"REPARTO_LINE_CHANGED_OR_INVALID");
  lineId=l.id;quantity=c.quantity;unit=c.unit;
  reason=filled(c.reason,500)?c.reason.trim():null;
  if(c.kind==="DELIVERY"){
   if(s.events.some(e=>e.kind==="DELIVERY"&&e.lineId===l.id)||!["ENTREGADO","PARCIAL","RECHAZADO"].includes(c.outcome)||quantity>balance.available)return fail(s,"REPARTO_INVALID_DELIVERY");
   // Proposed conservative rule: complete = full remaining original line;
   // partial = positive less than remaining; rejected = zero.
   if(c.outcome==="ENTREGADO"&&(quantity===0||quantity!==balance.available)||c.outcome==="PARCIAL"&&(quantity===0||quantity>=balance.available)||c.outcome==="RECHAZADO"&&quantity!==0)return fail(s,"REPARTO_OUTCOME_QUANTITY");
   if(c.outcome!=="ENTREGADO"&&(!reason||!evidenceOK(c.evidenceId,"DELIVERY_EXCEPTION")))return fail(s,"REPARTO_EVIDENCE_REQUIRED");
   if(c.evidenceId&&!evidenceOK(c.evidenceId,"DELIVERY_EXCEPTION"))return fail(s,"REPARTO_EVIDENCE_REQUIRED");
   evidenceId=c.evidenceId??null;
  }else if(c.kind==="CUSTOMER_RETURN"){
   const source=s.events.find(e=>e.key===c.deliveryKey&&e.kind==="DELIVERY"&&e.lineId===l.id&&e.stopId===stop.id);
   const previous=s.events.filter(e=>e.kind==="CUSTOMER_RETURN"&&e.deliveryKey===c.deliveryKey).reduce((n,e)=>n+e.quantity,0);
   if(!source||quantity===0||!nat(previous+quantity)||previous+quantity>source.quantity)return fail(s,"REPARTO_RETURN_EXCEEDS_DELIVERY");
   if(!reason||!evidenceOK(c.evidenceId,"CUSTOMER_RETURN"))return fail(s,"REPARTO_EVIDENCE_REQUIRED");
   deliveryKey=c.deliveryKey;evidenceId=c.evidenceId;
  }else if(c.kind==="RELOCATION"){
   const target=receiverDemands.get(c.receiverDemandId),receiver=s.stops.find(x=>x.id===c.receiverStopId);
   if(!target||!receiver||receiver.id===stop.id||receiver.customerId===stop.customerId||target.stopId!==receiver.id||receiver.orderId!==c.receiverOrderId||target.orderId!==receiver.orderId||target.scope!==s.scope||!arrived(receiver.id)||!inc(target.version)||target.version!==c.expectedReceiverVersion||target.sourceRevision!==c.receiverSourceRevision||!identityMatch(l.identity,target.identity)||!reason||quantity===0||quantity>balance.available||quantity>target.remaining)return fail(s,"REPARTO_INVALID_RELOCATION");
   // Explicit independent recipient demand fixture, not inferred from its
   // original load. No new quick order; decrement this witness only.
   receiverDemands.set(target.id,{...target,remaining:target.remaining-quantity,version:target.version+1});
   receiverDemandId=target.id;
  }else if(c.kind==="WAREHOUSE_HANDOFF"){
   if(!reason||quantity===0||quantity>balance.available)return fail(s,"REPARTO_INVALID_HANDOFF");
   // Hold in route ledger only. No increase in warehouse stock. Acceptance
   // belongs to the existing INT04 RETURN_REQUEST/RETURN_ACCEPT flow.
  }else{return fail(s,"REPARTO_INVALID_COMMAND");}
  lines.set(l.id,{...l,version:l.version+1});
 }
 const event:Entry={key:c.requestKey,kind:c.kind,lineId,stopId:stop.id,quantity,unit,actorId:ctx.actorId,recordedAt:ctx.recordedAt,deliveryKey,receiverDemandId,reason,evidenceId};
 const receipts=new Map(s.receipts);receipts.set(c.requestKey,{fingerprint,ref:c.requestKey});
 return {state:{...s,version:s.version+1,lines,receiverDemands,arrivals,events:[...s.events,event],receipts},outcome:{ok:true,ref:c.requestKey},replayed:false};
}
