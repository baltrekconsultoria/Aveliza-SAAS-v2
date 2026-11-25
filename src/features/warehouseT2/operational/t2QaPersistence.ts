/** PERSIST-01: synthetic-only inventory reservation boundary; not a live transport.
 * No UI, credentials, storage, network, or actor assertion. The injected port must
 * bind to one authenticated identity for its lifetime. Server remains authoritative.
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const id=(v:unknown):v is string=>typeof v==="string"&&UUID.test(v);
const nat=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
const unit=(v:unknown)=>v==="UND"||v==="JABAS"||v==="KG_MILLI";
const row=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const fail=(code:string):never=>{throw Error(code);};
type Bucket={id:string;zone:"TEMPORAL"|"STOCK";product_ref:string;unit:string;physical_qty:number;reserved_qty:number;version:number};
type Demand={id:string;product_ref:string;unit:string;pending_qty:number;version:number};
type Reservation={id:string;status:"RESERVED"|"RELEASED"|"AUTHORIZED"|"DEPARTED";version:number};
export type ReservationSnapshot={buckets:Bucket[];demands:Demand[];reservations:Reservation[]};
type Selection={demandId:string;bucketId:string;quantity:number};
export type ReservationIntent={kind:"RESERVE";reservationId:string;lines:readonly Selection[]}|{kind:"UNDO";reservationId:string;reason:string};
export type QaEnvelope={operation:"READ"|"RESERVE"|"UNDO";request_key:string;payload:Record<string,unknown>};
export type QaPersistencePort={send:(body:string)=>Promise<{status:number;body:unknown}>};
type Phase="unloaded"|"ready"|"reading"|"sending"|"unconfirmed"|"confirmed_stale";
function decode(raw:unknown):ReservationSnapshot|null{
 if(!row(raw)||!["buckets","demands","reservations","arrivals","returns","audit"].every(k=>Array.isArray(raw[k])))return null;
 const b=raw.buckets as unknown[],d=raw.demands as unknown[],r=raw.reservations as unknown[];
 if(!b.every(x=>row(x)&&id(x.id)&&(x.zone==="TEMPORAL"||x.zone==="STOCK")&&typeof x.product_ref==="string"&&!!x.product_ref&&unit(x.unit)&&nat(x.physical_qty)&&nat(x.reserved_qty)&&x.reserved_qty<=x.physical_qty&&nat(x.version))
 ||!d.every(x=>row(x)&&id(x.id)&&typeof x.product_ref==="string"&&!!x.product_ref&&unit(x.unit)&&nat(x.pending_qty)&&nat(x.version))
 ||!r.every(x=>row(x)&&id(x.id)&&["RESERVED","RELEASED","AUTHORIZED","DEPARTED"].includes(String(x.status))&&nat(x.version)))return null;
 for(const list of [b,d,r])if(new Set(list.map(x=>String((x as Record<string,unknown>).id).toLowerCase())).size!==list.length)return null;
 // Explicit projection; never forward arbitrary response fields.
 return {buckets:(b as Bucket[]).map(x=>({id:x.id,zone:x.zone,product_ref:x.product_ref,unit:x.unit,physical_qty:x.physical_qty,reserved_qty:x.reserved_qty,version:x.version})),
 demands:(d as Demand[]).map(x=>({id:x.id,product_ref:x.product_ref,unit:x.unit,pending_qty:x.pending_qty,version:x.version})),
 reservations:(r as Reservation[]).map(x=>({id:x.id,status:x.status,version:x.version}))};
}
export function prepareReservation(snapshot:ReservationSnapshot,intent:ReservationIntent,requestKey:string):QaEnvelope{
 if(!id(requestKey)||!id(intent.reservationId))return fail("INVALID_ID");
 if(intent.kind==="UNDO"){
  const r=snapshot.reservations.find(x=>x.id===intent.reservationId);
  const reason=typeof intent.reason==="string"?intent.reason.trim():"";
  if(!r||r.status!=="RESERVED"||!reason||reason.length>500)return fail("INVALID_UNDO");
  return {operation:"UNDO",request_key:requestKey,payload:{reservation_id:r.id,expected_version:r.version,reason}};
 }
 if(intent.kind!=="RESERVE"||!Array.isArray(intent.lines)||!intent.lines.length||intent.lines.length>100||snapshot.reservations.some(x=>x.id.toLowerCase()===intent.reservationId.toLowerCase()))return fail("INVALID_RESERVE");
 const pairs=new Set<string>(),bt=new Map<string,number>(),dt=new Map<string,number>();
 const lines=intent.lines.map(l=>{
  const b=snapshot.buckets.find(x=>x.id===l.bucketId),d=snapshot.demands.find(x=>x.id===l.demandId);
  if(!b||!d||!nat(l.quantity)||!l.quantity||l.quantity>100000||b.zone!=="STOCK"||b.product_ref!==d.product_ref||b.unit!==d.unit)return fail("INVALID_LINE");
  const pair=d.id+":"+b.id;if(pairs.has(pair))return fail("DUPLICATE_LINE");pairs.add(pair);
  const bq=(bt.get(b.id)??0)+l.quantity,dq=(dt.get(d.id)??0)+l.quantity;
  if(bq>b.physical_qty-b.reserved_qty||dq>d.pending_qty)return fail("INSUFFICIENT_AVAILABLE_OR_DEMAND");
  bt.set(b.id,bq);dt.set(d.id,dq);
  return {demand_id:d.id,bucket_id:b.id,quantity:l.quantity,expected_demand_version:d.version,expected_bucket_version:b.version};
 });
 // Projection lacks variant/size/sex/condition: SQL must recheck full identity.
 return {operation:"RESERVE",request_key:requestKey,payload:{reservation_id:intent.reservationId,lines}};
}
export function createQaPersistenceSession(port:QaPersistencePort,newId:()=>string){
 let phase:Phase="unloaded",snapshot:ReservationSnapshot|null=null,pending:string|null=null,lastConfirmedKey:string|null=null;
 let busy=false;
 const state=()=>structuredClone({phase,snapshot,pendingKey:pending?JSON.parse(pending).request_key as string:null,lastConfirmedKey,busy});
 async function readInternal(){
  phase="reading";snapshot=null;
  try{
   const key=newId();if(!id(key))return fail("INVALID_ID");
   const result=await port.send(JSON.stringify({operation:"READ",request_key:key,payload:{}}));
   const b=result.body;
   if(result.status===200&&row(b)&&b.ok===true&&b.code==="SYNTHETIC_READ_OK"&&id(b.request_id)){
    snapshot=decode(b.snapshot);if(snapshot){phase="ready";return;}
   }
  }catch{}
  phase=lastConfirmedKey?"confirmed_stale":"unloaded";
 }
 async function transmit(){
  if(!pending)return fail("NO_PENDING");
  const exact=pending;phase="sending";snapshot=null;
  try{
   const result=await port.send(exact),b=result.body;
   if(result.status===200&&row(b)&&b.ok===true&&b.code==="SYNTHETIC_COMMAND_OK"&&id(b.request_id)){
    lastConfirmedKey=JSON.parse(exact).request_key;pending=null;await readInternal();return;
   }
  }catch{}
  // Even a denial is conservatively unresolved here; A3 has no receipt lookup.
  // No auto retry, no optimistic commit, no new request key, no local discard.
  phase="unconfirmed";
 }
 async function exclusive(action:()=>Promise<void>){if(busy)return fail("BUSY");busy=true;try{await action();}finally{busy=false;}}
 return {state,refresh:()=>exclusive(async()=>{if(pending)return fail("UNCONFIRMED_PENDING");await readInternal();}),
 submit:(intent:ReservationIntent)=>exclusive(async()=>{if(pending||phase!=="ready"||!snapshot)return fail("NOT_READY");pending=JSON.stringify(prepareReservation(snapshot,intent,newId()));await transmit();}),
 retry:()=>exclusive(async()=>{if(!pending)return fail("NO_PENDING");await transmit();})};
}
// Pending envelope lives only in memory. Reload or identity change requires
// external receipt reconciliation; this module is NOT approval for live writes.
