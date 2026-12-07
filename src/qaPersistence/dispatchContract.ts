// C.1 isolated browser/server DTO. No token, DB or UI fixture imports.
export const isId=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
export const isRecord=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const n=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
const s=(v:unknown):v is string=>typeof v==="string"&&v.trim().length>0&&v.length<=240;
export type Offer={bucket_id:string;demand_id:string;product_ref:string;order_ref:string;line_ref:string;source_revision:string;available:number;pending:number;bucket_version:number;demand_version:number};
export type Assignment={assignment_id:string;reservation_id:string;jabas:number;assignment_version:number;reservation_version:number;reservation_status:"RESERVED"|"AUTHORIZED"|"DEPARTED"|"RELEASED"};
export type Snapshot={load_id:string;version:number;capacity_revision:string;capacity:number;used:number;state:"PLANNING"|"LOCKED";can_assign:boolean;can_cancel:boolean;offers:Offer[];assignments:Assignment[]};
export type Receipt={ok:true;request_key:string;operation:"ASSIGN"|"CANCEL";assignment_id:string;reservation_id:string;replayed:boolean};
export function parseSnapshot(raw:unknown,load:string,key:string):Snapshot|null{
 if(!isRecord(raw)||raw.ok!==true||raw.operation!=="SNAPSHOT"||raw.request_key!==key||raw.load_id!==load||!isId(load)||!n(raw.version)||!s(raw.capacity_revision)||!n(raw.capacity)||raw.capacity===0||!n(raw.used)||raw.used>raw.capacity||!(raw.state==="PLANNING"||raw.state==="LOCKED")||typeof raw.can_assign!=="boolean"||typeof raw.can_cancel!=="boolean"||!Array.isArray(raw.offers)||!Array.isArray(raw.assignments)||raw.offers.length>1000||raw.assignments.length>1000)return null;
 const offers:Offer[]=[],assignments:Assignment[]=[];
 for(const x of raw.offers){if(!isRecord(x)||!isId(x.bucket_id)||!isId(x.demand_id)||!s(x.product_ref)||!s(x.order_ref)||!s(x.line_ref)||!s(x.source_revision)||!n(x.available)||!n(x.pending)||!n(x.bucket_version)||!n(x.demand_version))return null;
 offers.push({bucket_id:x.bucket_id,demand_id:x.demand_id,product_ref:x.product_ref,order_ref:x.order_ref,line_ref:x.line_ref,source_revision:x.source_revision,available:x.available,pending:x.pending,bucket_version:x.bucket_version,demand_version:x.demand_version});}
 for(const x of raw.assignments){if(!isRecord(x)||!isId(x.assignment_id)||!isId(x.reservation_id)||!n(x.jabas)||!x.jabas||!n(x.assignment_version)||!n(x.reservation_version)||!["RESERVED","AUTHORIZED","DEPARTED","RELEASED"].includes(String(x.reservation_status)))return null;
 assignments.push({assignment_id:x.assignment_id,reservation_id:x.reservation_id,jabas:x.jabas,assignment_version:x.assignment_version,reservation_version:x.reservation_version,reservation_status:x.reservation_status as Assignment["reservation_status"]});}
 if(new Set(offers.map(x=>x.bucket_id+":"+x.demand_id)).size!==offers.length||new Set(assignments.map(x=>x.assignment_id)).size!==assignments.length||assignments.reduce((sum,x)=>sum+x.jabas,0)!==raw.used)return null;
 return {load_id:load,version:raw.version,capacity_revision:raw.capacity_revision,capacity:raw.capacity,used:raw.used,state:raw.state,can_assign:raw.can_assign,can_cancel:raw.can_cancel,offers,assignments};
}
export function parseReceipt(raw:unknown,key:string,operation:"ASSIGN"|"CANCEL",assignment:string,reservation:string):Receipt|null{
 if(!isRecord(raw)||raw.ok!==true||raw.request_key!==key||raw.operation!==operation||raw.assignment_id!==assignment||raw.reservation_id!==reservation||!isId(key)||!isId(assignment)||!isId(reservation)||typeof raw.replayed!=="boolean")return null;
 return {ok:true,request_key:key,operation,assignment_id:assignment,reservation_id:reservation,replayed:raw.replayed};
}
