/**
 * Evaluation records for reception, stock, shrinkage, load closing and returns.
 * Source: Almacenes/Despacho T2 guide of 27/10 (P16, P19, P20-P21, P34, P37, P43, P52).
 * Stock is never stored: it is always the sum of the records. Nothing is edited or deleted.
 * These records do not move productive inventory and do not write to T1.
 */
export type Destination='temporal'|'fijo';
export type Reception={id:string;rowId:string;routeId:string;route:string;supplier:string;product:string;destination:Destination;crates:number;crateType:string;birds:number;tarePerCrate:number;gross:number;net:number;deadBirds:number;deadKg:number;at:string;purchase?:string};
export type ReceptionClosure={routeId:string;route:string;guideKg:number;receivedKg:number;at:string};
export type StockCount={id:string;destination:Destination;supplier:string;product:string;kg:number;birds:number;crates:number;at:string};
export type LoadAssociation={version:number;driverId:string;driverName:string;vehicleId:string;plate:string;siteId:string;siteCode:string;actorId:string;associatedAt:string};
export type ClosureLine={assignmentId:string;orderId:string;lineId:string;assigned:number;loaded:number;difference:number;pending:number;reason:string|null;
 /** AVZ-FUN-04C: objetivo operativo vigente al cerrar; `assigned` sigue siendo la planificación original. */
 operationalTarget?:number;targetDifference?:number};
export type LoadClosure={code:string;trailer:string;captureIds:string[];at:string;association?:LoadAssociation;lines?:ClosureLine[]};
export type IssuedTicket={ticketId:string;identifier:string;correlative?:string;listCode:string;captureIds:string[];trailer:string;moduleCode:string;siteId:string;siteCode:string;actorId:string;at:string};
export type ExitAuthorization={closureCode:string;trailer:string;siteId:string;actorId:string;at:string};
export type ReturnRecord={id:string;captureId:string;customer:string;supplier:string;product:string;crates:number;crateType:string;birds:number;tarePerCrate:number;gross:number;net:number;reason:string;at:string};
/** Plant arrival. Destination and gross weight are present from the 16/12/2026 definitions on. */
export type ReturnArrival={returnId:string;at:string;destination?:Destination;gross?:number;net?:number;crates?:number;birds?:number};
/** Quick re-placement order delivered from the truck balance; it never replaces the original customer. */
export type Relocation={id:string;returnId:string;customer:string;crates:number;birds:number;gross:number;net:number;at:string};
/** Temporary to fixed warehouse transfer. A temporary balance closes when it reaches zero. */
export type Transfer={id:string;supplier:string;product:string;crates:number;birds:number;kg:number;at:string};
export type Voided={captureId:string;reason:string;at:string};
export type OperationRecords={receptions:Reception[];receptionAnnulments:Voided[];receptionClosures:ReceptionClosure[];stockCounts:StockCount[];loadClosures:LoadClosure[];issuedTickets:IssuedTicket[];exitAuthorizations:ExitAuthorization[];returns:ReturnRecord[];returnArrivals:ReturnArrival[];relocations:Relocation[];transfers:Transfer[]};
export const emptyOperations=():OperationRecords=>({receptions:[],receptionAnnulments:[],receptionClosures:[],stockCounts:[],loadClosures:[],issuedTickets:[],exitAuthorizations:[],returns:[],returnArrivals:[],relocations:[],transfers:[]});

const text=(v:unknown,max=200):v is string=>typeof v==='string'&&v.length>0&&v.length<=max;
const uint=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const count=(v:unknown):v is number=>uint(v)&&v>0;
const kg=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const destination=(v:unknown)=>v==='temporal'||v==='fijo';
const optional=(check:(v:unknown)=>boolean)=>(v:unknown)=>v===undefined||check(v);
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const captures=(v:unknown)=>Array.isArray(v)&&v.length>0&&v.every(x=>text(x))&&new Set(v).size===v.length;
const association=(v:unknown)=>obj(v)&&v.version===1&&['driverId','driverName','vehicleId','plate','siteId','siteCode','actorId','associatedAt'].every(k=>text(v[k]))&&typeof v.vehicleId==='string'&&v.vehicleId.startsWith('t2:');
const lines=(v:unknown)=>Array.isArray(v)&&v.length>0&&v.every(x=>obj(x)&&text(x.assignmentId)&&text(x.orderId)&&text(x.lineId)&&uint(x.assigned)&&uint(x.loaded)&&typeof x.difference==='number'&&Number.isSafeInteger(x.difference)&&x.difference===x.loaded-x.assigned&&uint(x.pending)&&x.pending===Math.max(0,-x.difference)
 &&(x.operationalTarget===undefined?x.targetDifference===undefined:uint(x.operationalTarget)&&x.targetDifference===x.loaded-x.operationalTarget)
 // El motivo existe cuando lo cargado difiere del plan o del objetivo.
 &&(x.difference===0&&(x.operationalTarget===undefined||x.targetDifference===0)?x.reason===null:text(x.reason,500)));

type Check=Record<string,(v:unknown)=>boolean>;
const shapes:Record<keyof OperationRecords,Check>={
 receptions:{id:text,rowId:text,routeId:text,route:text,supplier:text,product:text,destination,crates:count,crateType:text,birds:count,tarePerCrate:kg,gross:kg,net:kg,deadBirds:uint,deadKg:kg,at:text,purchase:optional(text)},
 receptionAnnulments:{captureId:text,reason:text,at:text},
 receptionClosures:{routeId:text,route:text,guideKg:kg,receivedKg:kg,at:text},
 stockCounts:{id:text,destination,supplier:text,product:text,kg,birds:uint,crates:uint,at:text},
 loadClosures:{code:text,trailer:text,captureIds:captures,at:text,association:optional(association),lines:optional(lines)},
 issuedTickets:{ticketId:text,identifier:text,correlative:optional(text),listCode:text,captureIds:captures,trailer:text,moduleCode:text,siteId:text,siteCode:text,actorId:text,at:text},
 exitAuthorizations:{closureCode:text,trailer:text,siteId:text,actorId:text,at:text},
 returns:{id:text,captureId:text,customer:text,supplier:text,product:text,crates:count,crateType:text,birds:count,tarePerCrate:kg,gross:kg,net:kg,reason:text,at:text},
 returnArrivals:{returnId:text,at:text,destination:optional(destination),gross:optional(kg),net:optional(kg),crates:optional(count),birds:optional(uint)},
 relocations:{id:text,returnId:text,customer:text,crates:count,birds:uint,gross:kg,net:kg,at:text},
 transfers:{id:text,supplier:text,product:text,crates:uint,birds:uint,kg,at:text},
};
/** Strict parse of the persisted keys. Unknown shape fails closed. Absent keys are empty. */
export function parseOperations(payload:Record<string,unknown>):OperationRecords|null{
 const out=emptyOperations() as unknown as Record<string,unknown[]>;
 for(const [key,shape] of Object.entries(shapes)){
  const raw=payload[key];if(raw===undefined)continue;
  if(!Array.isArray(raw)||raw.length>2000)return null;
  for(const item of raw){
   if(!item||typeof item!=='object'||Array.isArray(item))return null;const x=item as Record<string,unknown>;
   if(Object.entries(shape).some(([field,valid])=>!valid(x[field])))return null;
   out[key].push(Object.fromEntries(Object.keys(shape).filter(field=>x[field]!==undefined).map(field=>[field,x[field]])));
  }
 }
 return out as unknown as OperationRecords;
}
/** Only non-empty collections travel in the saved payload, so earlier sessions stay identical. */
export const operationPayload=(ops:OperationRecords)=>Object.fromEntries(Object.entries(ops).filter(([,v])=>v.length)) as Partial<OperationRecords>;
export const hasOperations=(ops:OperationRecords)=>Object.values(ops).some(v=>v.length);
export const activeReceptions=(ops:OperationRecords)=>ops.receptions.filter(r=>!ops.receptionAnnulments.some(a=>a.captureId===r.id));

/** A dispatch weighing taken straight from a T1 route is cross-dock: the same weighing is also its reception. */
export type CrossDock={routeId:string;rowId:string;product?:string;crates:number;net:number};
export function receivedByLine(ops:OperationRecords,cross:readonly CrossDock[],rowId:string,product?:string){
 const match=(x:{rowId:string;product?:string})=>x.rowId===rowId&&(product===undefined||x.product===undefined||x.product===product);
 const own=activeReceptions(ops).filter(match),direct=cross.filter(match);
 const sum=<T,>(items:readonly T[],f:(x:T)=>number)=>items.reduce((n,x)=>n+f(x),0);
 return {crates:sum(own,r=>r.crates)+sum(direct,c=>c.crates),birds:sum(own,r=>r.birds),deadBirds:sum(own,r=>r.deadBirds),kg:sum(own,r=>r.net)+sum(direct,c=>c.net)};
}
export const receivedKgByRoute=(ops:OperationRecords,cross:readonly CrossDock[],routeId:string)=>
 activeReceptions(ops).filter(r=>r.routeId===routeId).reduce((n,r)=>n+r.net,0)+cross.filter(c=>c.routeId===routeId).reduce((n,c)=>n+c.net,0);
/** Shrinkage is final minus initial, signed, with its percentage over the initial weight (RF-31). */
export const shrinkage=(initial:number,final:number)=>({kg:final-initial,percent:initial>0?(final-initial)/initial*100:null});

export type StockLine={destination:Destination;supplier:string;product:string;crates:number;birds:number;kg:number;shrinkKg:number|null};
/** Balance per warehouse, supplier and product. A closing count fixes the balance and reveals the warehouse shrinkage. */
export function stockLines(ops:OperationRecords):StockLine[]{
 type Event={at:string;destination:Destination;supplier:string;product:string;crates:number;birds:number;kg:number;count:boolean};
 const arrivals:Event[]=ops.returnArrivals.flatMap(a=>{const r=ops.returns.find(x=>x.id===a.returnId);return r?[{at:a.at,destination:a.destination??'fijo' as const,supplier:r.supplier,product:r.product,crates:a.crates??r.crates,birds:a.birds??r.birds,kg:a.net??r.net,count:false}]:[];});
 const moved:Event[]=ops.transfers.flatMap(t=>[{at:t.at,destination:'temporal' as const,supplier:t.supplier,product:t.product,crates:-t.crates,birds:-t.birds,kg:-t.kg,count:false},{at:t.at,destination:'fijo' as const,supplier:t.supplier,product:t.product,crates:t.crates,birds:t.birds,kg:t.kg,count:false}]);
 const events:Event[]=[...activeReceptions(ops).map(r=>({at:r.at,destination:r.destination,supplier:r.supplier,product:r.product,crates:r.crates,birds:r.birds,kg:r.net,count:false})),...arrivals,...moved,...ops.stockCounts.map(c=>({...c,count:true}))].sort((a,b)=>a.at.localeCompare(b.at));
 const lines=new Map<string,StockLine>();
 for(const e of events){
  const key=e.destination+'|'+e.supplier+'|'+e.product,initial=!lines.has(key),line=lines.get(key)??{destination:e.destination,supplier:e.supplier,product:e.product,crates:0,birds:0,kg:0,shrinkKg:null};
  if(e.count){if(!initial)line.shrinkKg=(line.shrinkKg??0)+(e.kg-line.kg);line.crates=e.crates;line.birds=e.birds;line.kg=e.kg;}
  else{line.crates+=e.crates;line.birds+=e.birds;line.kg+=e.kg;}
  lines.set(key,line);
 }
 return [...lines.values()];
}
/** What is still on the truck from one return: nothing once it reached the plant. */
export function mobileBalance(ops:OperationRecords,r:ReturnRecord){
 if(ops.returnArrivals.some(a=>a.returnId===r.id))return {crates:0,birds:0,net:0};
 const out=ops.relocations.filter(x=>x.returnId===r.id);
 return {crates:r.crates-out.reduce((n,x)=>n+x.crates,0),birds:r.birds-out.reduce((n,x)=>n+x.birds,0),net:Number((r.net-out.reduce((n,x)=>n+x.net,0)).toFixed(3))};
}
/** Crates of a delivered weighing that have not been returned yet. */
export const returnableCrates=(ops:OperationRecords,captureId:string,crates:number)=>crates-ops.returns.filter(r=>r.captureId===captureId).reduce((n,r)=>n+r.crates,0);
