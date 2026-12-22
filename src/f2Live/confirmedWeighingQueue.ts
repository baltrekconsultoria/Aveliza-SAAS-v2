import {confirmedTruckContract, type TruckPlan} from './t2Assignment';

type History = {action:string;reason:string|null;at:string};
export type QueuePlan = TruckPlan & {crate:string};
export type ConfirmedWeighingLine = {truck:string;departure:number;delivery:number;confirmedAt:string;orderId:string;lineId:string;planId:string;crates:number;male:number|null;female:number|null;units?:TruckPlan['units']};

/** Only pass a snapshot restored or acknowledged by evaluation persistence. */
export function confirmedWeighingQueue(saved:unknown, current:readonly QueuePlan[], pendingTruck?:string):ConfirmedWeighingLine[]{
 if(!saved||typeof saved!=='object'||Array.isArray(saved))return [];
 const x=saved as {plans?:unknown;history?:unknown;trailers?:unknown};
 if(!Array.isArray(x.plans)||!Array.isArray(x.history)||!Array.isArray(x.trailers)||!x.trailers.every(t=>typeof t==='string'))return [];
 const plans=x.plans as QueuePlan[],history=x.history as History[];
 if(!plans.every(p=>p&&typeof p.id==='string'&&typeof p.orderId==='string'&&typeof p.lineId==='string'&&typeof p.trailer==='string'&&typeof p.crate==='string'&&Number.isSafeInteger(p.crates)&&p.crates>0&&(p.male===null||Number.isSafeInteger(p.male))&&(p.female===null||Number.isSafeInteger(p.female)))||!history.every(h=>h&&typeof h.action==='string'&&(h.reason===null||typeof h.reason==='string')&&typeof h.at==='string'))return [];
 const same=(a:QueuePlan,b:QueuePlan)=>a.id===b.id&&a.orderId===b.orderId&&a.lineId===b.lineId&&a.trailer===b.trailer&&a.crate===b.crate&&a.crates===b.crates&&a.male===b.male&&a.female===b.female&&(['m','h','s'] as const).every(k=>a.units?.[k]===b.units?.[k]);
 return confirmedTruckContract(x.trailers,plans,history).filter(t=>t.truck!==pendingTruck).flatMap(t=>t.deliveries.flatMap(d=>d.lines.flatMap(line=>{
  const original=plans.find(p=>p.id===line.planId),live=current.find(p=>p.id===line.planId);
  return original&&live&&same(original,live)?[{truck:t.truck,departure:t.departure,delivery:d.sequence,confirmedAt:t.confirmedAt,orderId:d.orderId,...line}]:[];
 })));
}
