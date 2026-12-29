import {validWeighingCrates} from '../features/warehouseT2/warehouseT2QaCrateTypes';
/** Projection only: server must independently validate quantities and authorization. */
export type Assignment={id:string;orderId:string;lineId:string;trailer:string;crates:number};
export type Capture={id:string;assignmentId:string;orderId:string;lineId:string;trailer:string;crates:number;crate?:string};
export type LoadDifference={assignmentId:string;orderId:string;lineId:string;assigned:number;loaded:number;difference:number;pending:number;reason:string|null};
export type BirdUnits={value:number|null;provenance:'registered'|'calculated'|'unknown'};
const whole=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const text=(s:unknown):s is string=>typeof s==='string'&&s.trim().length>0;

/** Retains the individual assignment and never records a shortage as a delivery. */
export function reconcileLoad(trailer:string,assignments:readonly Assignment[],captures:readonly Capture[],annulled:ReadonlySet<string>,reasons:Readonly<Record<string,string>>):LoadDifference[]{
 if(!text(trailer))throw Error('LOAD_TRUCK_REQUIRED');
 const ids=new Set<string>(),captureIds=new Set<string>();
 for(const a of assignments){if(!text(a.id)||ids.has(a.id)||!text(a.orderId)||!text(a.lineId)||!text(a.trailer)||!whole(a.crates)||a.crates<1)throw Error('LOAD_INVALID_ASSIGNMENT');ids.add(a.id);}
 for(const c of captures){if(!text(c.id)||captureIds.has(c.id)||!text(c.assignmentId)||!validWeighingCrates(c.crates,c.crate))throw Error('LOAD_INVALID_CAPTURE');captureIds.add(c.id);const p=assignments.find(a=>a.id===c.assignmentId);if(!p||p.trailer!==c.trailer||p.orderId!==c.orderId||p.lineId!==c.lineId)throw Error('LOAD_CAPTURE_IDENTITY');}
 for(const id of annulled)if(!captureIds.has(id))throw Error('LOAD_UNKNOWN_ANNULMENT');
 const own=assignments.filter(a=>a.trailer===trailer);if(!own.length)throw Error('LOAD_NO_ASSIGNMENTS');
 return own.map(a=>{const loaded=captures.filter(c=>c.assignmentId===a.id&&!annulled.has(c.id)).reduce((n,c)=>n+c.crates,0);if(!Number.isSafeInteger(loaded))throw Error('LOAD_QUANTITY_OVERFLOW');const difference=loaded-a.crates,reason=reasons[a.id]?.trim()||null;if(difference!==0&&!reason)throw Error('LOAD_DIFFERENCE_REASON_REQUIRED');return {assignmentId:a.id,orderId:a.orderId,lineId:a.lineId,assigned:a.crates,loaded,difference,pending:Math.max(0,-difference),reason:difference===0?null:reason};});
}
/** Old captures with an unmarked count have unknown provenance. */
export function birdUnits(value:unknown,source:unknown):BirdUnits{
 if(value===undefined||value===null)return {value:null,provenance:'unknown'};
 if(!whole(value))throw Error('LOAD_INVALID_BIRD_UNITS');
 return {value,provenance:source==='registered'||source==='calculated'?source:'unknown'};
}

/** Draft only: identity, availability, actor and revision must be verified by the server. */
export type DriverAssociationDraft={version:number;driverId:string;vehicleId:string;siteId:string;actorId:string;associatedAt:string};
export type LoadClosureDraft={truck:string;association:DriverAssociationDraft;lines:LoadDifference[]};
const uuid=(s:unknown):s is string=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
/** Does not attach a driver to the earlier logistics confirmation or authorize departure. */
export function prepareLoadClosure(truck:string,association:DriverAssociationDraft,assignments:readonly Assignment[],captures:readonly Capture[],annulled:ReadonlySet<string>,reasons:Readonly<Record<string,string>>):LoadClosureDraft{
 if(!association||!uuid(association.driverId)||!uuid(association.siteId)||!uuid(association.actorId)||typeof association.vehicleId!=='string'||!association.vehicleId.startsWith('t2:')||!uuid(association.vehicleId.slice(3))||!whole(association.version)||association.version<1||!text(association.associatedAt)||!Number.isFinite(Date.parse(association.associatedAt)))throw Error('LOAD_DRIVER_ASSOCIATION_REQUIRED');
 return {truck,association:{...association},lines:reconcileLoad(truck,assignments,captures,annulled,reasons)};
}
/** Reload accepts reordered, previously server-validated captures without losing their reasons. */
export function captureLimitsSatisfied(plans:readonly {id:string;crates:number}[],captures:readonly {assignmentId:string;crates:number;crate?:string;excessReason?:unknown}[]):boolean{
 const totals=new Map<string,number>(),unjustified=new Map<string,number>();
 for(const c of captures){const plan=plans.find(p=>p.id===c.assignmentId);if(!plan||!validWeighingCrates(c.crates,c.crate))return false;const n=(totals.get(c.assignmentId)??0)+c.crates;if(!Number.isSafeInteger(n))return false;totals.set(c.assignmentId,n);const reason=text(c.excessReason)&&c.excessReason.trim().length<=500;if(c.excessReason!==undefined&&!reason)return false;if(!reason){const plain=(unjustified.get(c.assignmentId)??0)+c.crates;if(!Number.isSafeInteger(plain)||plain>plan.crates)return false;unjustified.set(c.assignmentId,plain);}}
 return true;
}
