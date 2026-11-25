/**
 * PERSIST-04 reference reducer, SYNTHETIC_QA only. In-memory all-or-none model.
 * NOT an API, database transaction, real authorization, or production capacity
 * rule. Never import into the operational UI or send to the A3 endpoint.
 */
import {executeT2InventoryCommand,projectT2CrateEquivalent,type T2InventoryState,type T2InventoryCommand,type T2DensityEvidence} from "./t2InventoryContract";

type ReserveLine=Extract<T2InventoryCommand,{kind:"RESERVE"}>["lines"][number];
type Load={id:string;fleetUnitId:string;version:number;state:"PLANNING"|"LOCKED";capacityCrates:number;capacityRevision:string;sequence:readonly string[]};
type Assignment={id:string;loadId:string;reservationId:string;version:number;state:"ACTIVE"|"CANCELLED";capacityCrates:number;densityRevisions:readonly string[]};
type Kind="ASSIGN"|"CANCEL"|"REASSIGN"|"REORDER";
type Base={requestKey:string;loadId:string;expectedLoadVersion:number;capacityRevision:string};
type Bound=Base&{assignmentId:string;expectedAssignmentVersion:number;expectedReservationVersion:number;reason:string};
export type DispatchCommand=
 |(Base&{kind:"ASSIGN";assignmentId:string;reservationId:string;lines:readonly ReserveLine[]})
 |(Bound&{kind:"CANCEL"})
 |(Bound&{kind:"REASSIGN";targetLoadId:string;expectedTargetVersion:number;targetCapacityRevision:string})
 |(Base&{kind:"REORDER";sequence:readonly string[];reason:string});
export type DispatchFixtureContext={scope:"SYNTHETIC_QA";actorId:string;recordedAt:string;allowed:ReadonlyMap<Kind,ReadonlySet<string>>};
type Event={requestKey:string;kind:Kind;actorId:string;recordedAt:string;loadId:string;targetLoadId:string|null;assignmentId:string|null;reason:string|null};
type Outcome={ok:true;kind:Kind;ref:string}|{ok:false;code:string};
type Receipt={fingerprint:string;outcome:Extract<Outcome,{ok:true}>};
export type DispatchState={scope:"SYNTHETIC_QA";inventory:T2InventoryState;loads:ReadonlyMap<string,Load>;assignments:ReadonlyMap<string,Assignment>;densities:ReadonlyMap<string,T2DensityEvidence>;receipts:ReadonlyMap<string,Receipt>;events:readonly Event[]};
export type DispatchResult={state:DispatchState;outcome:Outcome;replayed:boolean};
const filled=(x:unknown):x is string=>typeof x==="string"&&x.trim().length>0&&x.length<=240;
const nat=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0;
const inc=(x:number)=>nat(x)&&x<Number.MAX_SAFE_INTEGER;
const reasonOk=(x:unknown):x is string=>typeof x==="string"&&x.trim().length>0&&x.length<=500;
const unique=(xs:readonly string[])=>new Set(xs).size===xs.length;
const fail=(s:DispatchState,code:string):DispatchResult=>({state:s,outcome:{ok:false,code},replayed:false});
function canonical(v:unknown):string{
 if(Array.isArray(v))return "["+v.map(canonical).join(",")+"]";
 if(v&&typeof v==="object"){const o=v as Record<string,unknown>;return "{"+Object.keys(o).sort().map(k=>JSON.stringify(k)+":"+canonical(o[k])).join(",")+"}";}
 return JSON.stringify(v);
}
export function createDispatchFixture(inventory:T2InventoryState,loads:readonly Omit<Load,"sequence">[],densities:ReadonlyMap<string,T2DensityEvidence>):DispatchState{
 if([...inventory.buckets.values()].some(b=>b.scope!=="SYNTHETIC_QA")||inventory.reservations.size!==0||!unique(loads.map(l=>l.id))||!unique(loads.map(l=>l.fleetUnitId))||loads.some(l=>!filled(l.id)||!filled(l.fleetUnitId)||!filled(l.capacityRevision)||!inc(l.version)||!nat(l.capacityCrates)||l.capacityCrates<1||l.state!=="PLANNING"))throw Error("INVALID_DISPATCH_FIXTURE");
 return {scope:"SYNTHETIC_QA",inventory:structuredClone(inventory),loads:new Map(loads.map(l=>[l.id,{...l,sequence:[]}])),assignments:new Map(),densities:structuredClone(densities),receipts:new Map(),events:[]};
}
function editable(s:DispatchState,id:string,version:number,revision:string){
 const l=s.loads.get(id);return l&&l.state==="PLANNING"&&inc(l.version)&&l.version===version&&filled(revision)&&l.capacityRevision===revision?l:null;
}
function usedCapacity(s:DispatchState,l:Load):number|null{
 const active=[...s.assignments.values()].filter(a=>a.loadId===l.id&&a.state==="ACTIVE");
 if(!unique(l.sequence)||l.sequence.length!==active.length||active.some(a=>!l.sequence.includes(a.id)))return null;
 let sum=0;for(const a of active){if(!nat(a.capacityCrates)||a.capacityCrates===0)return null;sum+=a.capacityCrates;if(!nat(sum))return null;}
 return sum;
}
function measure(s:DispatchState,lines:readonly ReserveLine[]):{crates:number;revisions:string[]}|null{
 let crates=0;const revisions:string[]=[];
 for(const l of lines){
  const b=s.inventory.buckets.get(l.bucketId),d=s.inventory.demands.get(l.demandId);
  if(!b||!d||b.scope!==s.scope||!nat(l.quantity)||l.quantity<1||l.quantity>100000)return null;
  const density=s.densities.get(d.id)??null;
  if(b.identity.unit==="UND"&&(!density||density.scopeId!==s.scope||!["PROGRAMMED","ACTUAL_LOAD","ACCREDITED_ADJUSTMENT"].includes(density.source)))return null;
  // Conservative QA rule inherited from INT03: ceil per reservation line.
  // Capacity only; native inventory quantity is never converted.
  const q=projectT2CrateEquivalent(l.quantity,b.identity.unit,density);
  if(!q.ok||!nat(q.crates)||q.crates<1)return null;
  crates+=q.crates;if(!nat(crates))return null;
  if(q.densityRevisionId)revisions.push(q.densityRevisionId);
 }
 return {crates,revisions:[...new Set(revisions)].sort()};
}
export function executeDispatchFixture(s:DispatchState,c:DispatchCommand,ctx:DispatchFixtureContext):DispatchResult{
 if(s.scope!=="SYNTHETIC_QA"||ctx.scope!==s.scope||!filled(ctx.actorId)||!Number.isFinite(Date.parse(ctx.recordedAt))||!filled(c.requestKey)||!filled(c.loadId)||!["ASSIGN","CANCEL","REASSIGN","REORDER"].includes(c.kind))return fail(s,"INVALID_REQUEST");
 const permitted=ctx.allowed.get(c.kind);
 if(!permitted?.has(c.loadId)||(c.kind==="REASSIGN"&&!permitted.has(c.targetLoadId)))return fail(s,"FIXTURE_PERMISSION_DENIED");
 const fingerprint=canonical({actor:ctx.actorId,command:c});
 const prior=s.receipts.get(c.requestKey);
 if(prior)return prior.fingerprint===fingerprint?{state:s,outcome:prior.outcome,replayed:true}:fail(s,"IDEMPOTENCY_CONFLICT");
 if(s.inventory.receipts.has(c.requestKey))return fail(s,"REQUEST_KEY_ALREADY_USED");
 const l=editable(s,c.loadId,c.expectedLoadVersion,c.capacityRevision);
 if(!l)return fail(s,"LOAD_CHANGED_OR_LOCKED");
 const used=usedCapacity(s,l);if(used===null)return fail(s,"INCONSISTENT_SEQUENCE");
 const loads=new Map(s.loads),assignments=new Map(s.assignments);let inventory=s.inventory;
 const update=(load:Load,sequence:readonly string[])=>loads.set(load.id,{...load,sequence:[...sequence],version:load.version+1});
 const base={requestKey:c.requestKey,actorId:ctx.actorId,recordedAt:ctx.recordedAt};
 let ref=l.id;
 if(c.kind==="ASSIGN"){
  if(!filled(c.assignmentId)||!filled(c.reservationId)||assignments.has(c.assignmentId)||inventory.reservations.has(c.reservationId)||!Array.isArray(c.lines)||c.lines.length<1||c.lines.length>100)return fail(s,"INVALID_ASSIGNMENT");
  const m=measure(s,c.lines);if(!m)return fail(s,"CAPACITY_EVIDENCE_REQUIRED");
  if(!nat(used+m.crates)||used+m.crates>l.capacityCrates)return fail(s,"CAPACITY_EXCEEDED");
  const result=executeT2InventoryCommand(inventory,{...base,kind:"RESERVE",reservationId:c.reservationId,lines:c.lines});
  if(!result.outcome.ok)return fail(s,"INVENTORY_"+("code" in result.outcome?result.outcome.code:"INVALID"));
  if(result.replayed)return fail(s,"INVENTORY_RECEIPT_UNEXPECTED");
  inventory=result.state;
  assignments.set(c.assignmentId,{id:c.assignmentId,loadId:l.id,reservationId:c.reservationId,version:1,state:"ACTIVE",capacityCrates:m.crates,densityRevisions:m.revisions});
  update(l,[...l.sequence,c.assignmentId]);ref=c.assignmentId;
 }else if(c.kind==="REORDER"){
  if(!reasonOk(c.reason)||!Array.isArray(c.sequence)||!unique(c.sequence)||c.sequence.length!==l.sequence.length||c.sequence.some(x=>!l.sequence.includes(x)))return fail(s,"INVALID_SEQUENCE");
  if(l.sequence.every((x,i)=>x===c.sequence[i]))return fail(s,"NO_CHANGE");
  if(l.sequence.some(id=>inventory.reservations.get(assignments.get(id)!.reservationId)?.status!=="RESERVED"))return fail(s,"RESERVATION_LOCKED");
  update(l,c.sequence);
 }else{
  const a=assignments.get(c.assignmentId),r=a&&inventory.reservations.get(a.reservationId);
  if(!a||a.loadId!==l.id||a.state!=="ACTIVE"||!inc(a.version)||a.version!==c.expectedAssignmentVersion||!r||r.status!=="RESERVED"||!inc(r.version)||r.version!==c.expectedReservationVersion||!reasonOk(c.reason))return fail(s,"ASSIGNMENT_CHANGED_OR_LOCKED");
  if(c.kind==="CANCEL"){
   const result=executeT2InventoryCommand(inventory,{...base,kind:"UNDO",reservationId:a.reservationId,expectedVersion:r.version,reason:c.reason});
   if(!result.outcome.ok)return fail(s,"INVENTORY_"+("code" in result.outcome?result.outcome.code:"INVALID"));
   if(result.replayed)return fail(s,"INVENTORY_RECEIPT_UNEXPECTED");
   inventory=result.state;assignments.set(a.id,{...a,state:"CANCELLED",version:a.version+1});
  }else{
   const target=editable(s,c.targetLoadId,c.expectedTargetVersion,c.targetCapacityRevision);
   if(!target||target.id===l.id||target.fleetUnitId===l.fleetUnitId)return fail(s,"TARGET_CHANGED_OR_LOCKED");
   const targetUsed=usedCapacity(s,target);
   if(targetUsed===null||!nat(targetUsed+a.capacityCrates)||targetUsed+a.capacityCrates>target.capacityCrates)return fail(s,"TARGET_CAPACITY_EXCEEDED_OR_UNKNOWN");
   // Full move of existing assignment, not UNDO + new RESERVE.
   // Keep native reservation, its version, physical stock and pending demand.
   assignments.set(a.id,{...a,loadId:target.id,version:a.version+1});
   update(target,[...target.sequence,a.id]);
  }
  update(l,l.sequence.filter(x=>x!==a.id));ref=a.id;
 }
 const outcome={ok:true as const,kind:c.kind,ref},receipts=new Map(s.receipts);
 receipts.set(c.requestKey,{fingerprint,outcome});
 const event:Event={requestKey:c.requestKey,kind:c.kind,actorId:ctx.actorId,recordedAt:ctx.recordedAt,loadId:l.id,targetLoadId:c.kind==="REASSIGN"?c.targetLoadId:null,assignmentId:c.kind==="REORDER"?null:c.assignmentId,reason:c.kind==="ASSIGN"?null:c.reason.trim()};
 return {state:{...s,inventory,loads,assignments,receipts,events:[...s.events,event]},outcome,replayed:false};
}
