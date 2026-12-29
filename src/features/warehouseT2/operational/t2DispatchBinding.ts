/**
 * PERSIST-02 proposal ONLY. A prospective read model, not today's A3 snapshot.
 * This module cannot authorize or execute a write. Never send its proposal to
 * the existing RESERVE/UNDO endpoint: assignment and stock must commit together.
 */
import {prepareReservation,type ReservationSnapshot} from "./t2QaPersistence";

const uuid=(s:unknown):s is string=>typeof s==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s);
const nat=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const filled=(s:unknown):s is string=>typeof s==="string"&&s.trim().length>0&&s.length<=240;
const fail=(code:string):never=>{throw Error(code);};

export type DispatchBindingSnapshot={
 readonly scope:"SYNTHETIC_QA";
 readonly load:{readonly id:string;readonly fleetUnitId:string;readonly version:number;readonly state:"PLANNING"|"LOCKED";readonly capacityRevision:string|null};
 readonly inventory:ReservationSnapshot;
 // Explicit source bindings, not matches by product label or display order.
 readonly demandSources:readonly {demandId:string;externalOrderId:string;externalLineId:string;sourceRevision:string;scope:"SYNTHETIC_QA"}[];
 readonly bucketSources:readonly {bucketId:string;lotId:string;sourceRevision:string;scope:"SYNTHETIC_QA"}[];
 readonly activeBindings:readonly {assignmentId:string;reservationId:string}[];
};
export type DispatchAllocationLine={
 readonly externalOrderId:string;readonly externalLineId:string;readonly sourceRevision:string;
 readonly demandId:string;readonly bucketId:string;readonly lotId:string;readonly lotRevision:string;readonly quantity:number;
};
export type DispatchAssignmentIntent={
 readonly assignmentId:string;readonly reservationId:string;readonly loadId:string;readonly fleetUnitId:string;
 readonly expectedLoadVersion:number;readonly capacityRevision:string;readonly lines:readonly DispatchAllocationLine[];
};
export type DispatchProposal={
 readonly status:"PENDING_SERVER_ATTESTATION";
 readonly operation:"PROPOSE_ASSIGN_AND_RESERVE";
 readonly request_key:string;
 readonly payload:{
  scope:"SYNTHETIC_QA";assignment_id:string;reservation_id:string;load_id:string;fleet_unit_id:string;
  expected_load_version:number;capacity_revision:string;
  lines:readonly {demand_id:string;bucket_id:string;quantity:number;expected_demand_version:number;expected_bucket_version:number;external_order_id:string;external_line_id:string;source_revision:string;lot_id:string;lot_revision:string}[];
 };
};
export function prepareDispatchAssignment(s:DispatchBindingSnapshot,i:DispatchAssignmentIntent,key:string):DispatchProposal{
 if(s.scope!=="SYNTHETIC_QA"||![key,i.assignmentId,i.reservationId,i.loadId,i.fleetUnitId].every(uuid))return fail("INVALID_SCOPE_OR_ID");
 if(!uuid(s.load.id)||!uuid(s.load.fleetUnitId)||s.load.state!=="PLANNING"||i.loadId!==s.load.id||i.fleetUnitId!==s.load.fleetUnitId||!nat(s.load.version)||i.expectedLoadVersion!==s.load.version)return fail("LOAD_CHANGED_OR_LOCKED");
 if(!filled(i.capacityRevision)||i.capacityRevision!==s.load.capacityRevision)return fail("CAPACITY_REVISION_REQUIRED");
 if(!Array.isArray(i.lines)||i.lines.length===0||i.lines.length>100)return fail("INVALID_LINES");
 if(s.activeBindings.some(b=>b.assignmentId===i.assignmentId||b.reservationId===i.reservationId))return fail("ALREADY_BOUND");
 // No ambiguity, even when duplicate projections carry the same identifiers.
 const unique=(ids:readonly string[])=>ids.every(uuid)&&new Set(ids).size===ids.length;
 if(!unique(s.inventory.buckets.map(x=>x.id))||!unique(s.inventory.demands.map(x=>x.id))||!unique(s.inventory.reservations.map(x=>x.id))
 ||!unique(s.demandSources.map(x=>x.demandId))||!unique(s.bucketSources.map(x=>x.bucketId))
 ||!unique(s.activeBindings.map(x=>x.assignmentId))||!unique(s.activeBindings.map(x=>x.reservationId)))return fail("AMBIGUOUS_PROJECTION");
 for(const l of i.lines){
  if(![l.demandId,l.bucketId,l.lotId].every(uuid)||![l.externalOrderId,l.externalLineId,l.sourceRevision,l.lotRevision].every(filled))return fail("SOURCE_REQUIRED");
  const d=s.demandSources.find(x=>x.demandId===l.demandId),b=s.bucketSources.find(x=>x.bucketId===l.bucketId);
  if(!d||!b||d.scope!==s.scope||b.scope!==s.scope||d.externalOrderId!==l.externalOrderId||d.externalLineId!==l.externalLineId||d.sourceRevision!==l.sourceRevision||b.lotId!==l.lotId||b.sourceRevision!==l.lotRevision)return fail("SOURCE_CHANGED_OR_UNVERIFIED");
 }
 const reservation=prepareReservation(s.inventory,{kind:"RESERVE",reservationId:i.reservationId,lines:i.lines.map(x=>({demandId:x.demandId,bucketId:x.bucketId,quantity:x.quantity}))},key);
 const native=reservation.payload.lines as {demand_id:string;bucket_id:string;quantity:number;expected_demand_version:number;expected_bucket_version:number}[];
 return {status:"PENDING_SERVER_ATTESTATION",operation:"PROPOSE_ASSIGN_AND_RESERVE",request_key:key,payload:{
  scope:s.scope,assignment_id:i.assignmentId,reservation_id:i.reservationId,load_id:i.loadId,fleet_unit_id:i.fleetUnitId,expected_load_version:i.expectedLoadVersion,capacity_revision:i.capacityRevision,
  lines:native.map((x,n)=>({...x,external_order_id:i.lines[n].externalOrderId,external_line_id:i.lines[n].externalLineId,source_revision:i.lines[n].sourceRevision,lot_id:i.lines[n].lotId,lot_revision:i.lines[n].lotRevision}))
 }};
}
// No client capacity conversion, override, approval, or execution.
// Backend must revalidate scope/identity/versions/capacity/permission and commit
// load binding, reservation, receipt and audit atomically; otherwise roll back.
