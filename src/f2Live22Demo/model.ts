import {evaluate,addAssignment,changeDistribution,releaseAssignment,versionedDistributionDTO,moveAssignment,replaceSequences,recordWeighing} from './evaluation-model.mjs';
/** Synthetic-only adapter around the shared Data evaluator and DTO. */
type Supply={id:string;day:string;unit:'JABAS';purchaseItemId:string;routeLineId:string;guideProduct:string;product:string;crateType:string|null;supplier:string;trailer:string;guide:number;adjusted:number;received:null};
type Demand={id:string;day:string;unit:'JABAS';component:'quantity';sourceLineId:string;sourceRevision:string;orderId:string;product:string;supplier:string;original:number};
type Distribution={id:string;day:string;unit:'JABAS';component:'quantity';demandId:string;sourceRevision:string;product:string;supplier:string;quantity:number};
type Assignment={id:string;day:string;unit:'JABAS';component:'quantity';distributionId:string;truck:string;quantity:number;state?:'active'|'cancelled'};
type Weighing={id:string;day:string;unit:'JABAS';component:'quantity';assignmentId:string;quantity:number;grossKg:number;tareKg:number;source:'simulated';scale:string;incidence:boolean;origin:string;capturedAt:string};
type Sequences={zones:{zoneId:string;position:number}[];trucks:{truckId:string;position:number}[];orders:{truckId:string;orderId:string;position:number}[]};
export type DemoState={simulation:true;day:string;version:number;supplies:Supply[];demands:Demand[];distributions:Distribution[];assignments:Assignment[];weighings:Weighing[];sequences:Sequences};
export type Result={ok:true;state:DemoState}|{ok:false;message:string};
const valid=(v:number)=>Number.isSafeInteger(v)&&v>=0;
const fail=(message:string):Result=>({ok:false,message});
const versionOk=(s:DemoState,v:number)=>s.version===v;
function accept(s:DemoState):Result{try{evaluate(s);return {ok:true,state:s}}catch{return fail('El cambio contradice cantidades o contexto de la demostración.')}}
export const distributionDTO=(s:DemoState)=>versionedDistributionDTO(s);
export function adjustPurchase(s:DemoState,crates:number,product=s.supplies[0].product,crateType=s.supplies[0].crateType,version=s.version):Result{
 if(!versionOk(s,version))return fail('Revisión obsoleta; actualice antes de continuar.');
 if(!valid(crates)||!product.trim())return fail('Ingrese un producto y jabas enteras no negativas.');
 if(s.distributions.some(d=>d.quantity>0)&&product!==s.supplies[0].product)return fail('El cambio de producto con distribución previa requiere una decisión funcional.');
 if(s.weighings.length)return fail('La corrección después de pesar está pendiente de definir.');
 return accept({...s,version:s.version+1,supplies:s.supplies.map((x,i)=>i===0?{...x,adjusted:crates,product,crateType}:x)});
}
export function distribute(s:DemoState,crates:number,version=s.version):Result{
 if(!versionOk(s,version))return fail('Revisión obsoleta; actualice antes de continuar.');
 if(!valid(crates))return fail('Ingrese jabas enteras no negativas.');
 if(s.supplies[0].product!==s.demands[0].product)return fail('La sustitución de producto requiere una regla acreditada.');
 try{return {ok:true,state:changeDistribution(s,version,s.distributions[0].id,crates) as DemoState}}catch{return fail('La distribución supera la demanda, las asignaciones o requiere una decisión posterior a la pesada.')}
}
export function assign(s:DemoState,id:string,truck:string,crates:number,version=s.version):Result{
 if(!versionOk(s,version))return fail('Revisión obsoleta; actualice antes de continuar.');
 if(s.weighings.length)return fail('Cambios después de pesar pendientes de regla funcional.');
 if(!id||!truck.trim()||!valid(crates)||crates<1)return fail('Indique un camión y jabas enteras positivas.');
 const d=s.distributions[0],name=truck.trim(),a={id,day:s.day,unit:d.unit,component:d.component,distributionId:d.id,truck:name,quantity:crates};
 try{
  const next=addAssignment(s,version,a) as DemoState;
  const trucks=s.sequences.trucks.some(x=>x.truckId===name)?s.sequences.trucks:[...s.sequences.trucks,{truckId:name,position:s.sequences.trucks.length+1}];
  const orderId=s.demands[0].orderId,rows=s.sequences.orders.filter(x=>x.truckId===name);
  const orders=rows.some(x=>x.orderId===orderId)?s.sequences.orders:[...s.sequences.orders,{truckId:name,orderId,position:rows.length+1}];
  return accept({...next,sequences:{...s.sequences,trucks,orders}});
 }catch{return fail('La asignación supera la distribución pendiente o tiene una referencia duplicada.')}
}
export function transfer(s:DemoState,id:string,truck:string,version=s.version):Result{
 if(!versionOk(s,version))return fail('Revisión obsoleta; actualice antes de continuar.');
 if(s.weighings.length)return fail('Traslado después de pesar pendiente de regla funcional.');
 const old=s.assignments.find(a=>a.id===id&&a.state!=='cancelled'),target=truck.trim();if(!old||!target)return fail('Seleccione asignación y camión.');
 if(old.truck===target)return fail('La asignación ya está en ese camión.');
 const trucks=s.sequences.trucks.some(x=>x.truckId===target)?s.sequences.trucks:[...s.sequences.trucks,{truckId:target,position:s.sequences.trucks.length+1}];
 const orderId=s.demands[0].orderId,still=s.assignments.some(a=>a.id!==id&&a.state!=='cancelled'&&a.truck===old.truck);
 let orders=still?s.sequences.orders:s.sequences.orders.filter(x=>!(x.truckId===old.truck&&x.orderId===orderId));
 if(!orders.some(x=>x.truckId===target&&x.orderId===orderId))orders=[...orders,{truckId:target,orderId,position:orders.filter(x=>x.truckId===target).length+1}];
 try{const moved=moveAssignment(s,version,id,target) as DemoState;return accept({...moved,sequences:{...moved.sequences,trucks,orders}})}catch{return fail('No se pudo trasladar la asignación en esta revisión.');}
}
export function release(s:DemoState,id:string,quantity:number,version=s.version):Result{
 if(!versionOk(s,version))return fail('Revisión obsoleta; actualice antes de continuar.');
 if(s.weighings.length)return fail('Liberación después de pesar pendiente de regla funcional.');
 const a=s.assignments.find(x=>x.id===id&&x.state!=='cancelled');
 if(!a||!valid(quantity)||quantity<1||quantity>a.quantity)return fail('Indique una cantidad válida para liberar.');
 try{const next=releaseAssignment(s,version,id,a.quantity-quantity) as DemoState;const still=next.assignments.some(x=>x.truck===a.truck&&x.state!=='cancelled');const orders=still?next.sequences.orders:next.sequences.orders.filter(x=>x.truckId!==a.truck);return accept({...next,sequences:{...next.sequences,orders}})}catch{return fail('No se pudo liberar la asignación en esta revisión.')}
}
export function reorder(s:DemoState,kind:'zones'|'trucks'|'orders',id:string,delta:-1|1,truck='',version=s.version):Result{
 if(!versionOk(s,version))return fail('Revisión obsoleta; actualice antes de continuar.');
 if(s.weighings.length)return fail('Cambios de orden después de pesar pendientes de regla funcional.');
 const raw=s.sequences[kind],rows=raw.filter(x=>kind!=='orders'||('truckId' in x&&x.truckId===truck)).slice().sort((a,b)=>a.position-b.position);
 const key=(x:(typeof raw)[number])=>'zoneId' in x?x.zoneId:kind==='trucks'&&'truckId' in x?x.truckId:'orderId' in x?x.orderId:'';
 const i=rows.findIndex(x=>key(x)===id),j=i+delta;if(i<0||j<0||j>=rows.length)return fail('No hay otra posición en esa dirección.');
 const first=rows[i],second=rows[j];
 const updated=raw.map(x=>x===first?{...x,position:second.position}:x===second?{...x,position:first.position}:x);
 try{return {ok:true,state:replaceSequences(s,version,{...s.sequences,[kind]:updated}) as DemoState}}catch{return fail('No se pudo cambiar el orden en esta revisión.')}
}
export function capture(s:DemoState,id:string,assignmentId:string,crates:number,grossKg:number,tareKg:number,scale:string,version=s.version,origin='proveedor de ejemplo',capturedAt=new Date().toISOString()):Result{
 if(!versionOk(s,version))return fail('Revisión obsoleta; actualice antes de continuar.');
 const a=s.assignments.find(x=>x.id===assignmentId&&x.state!=='cancelled');
 if(!a||!id||!['1','2','3','BAL-01','BAL-02','BAL-03'].includes(scale)||!valid(crates)||crates<1||!Number.isFinite(grossKg)||!Number.isFinite(tareKg)||tareKg<0||grossKg<=tareKg)return fail('Seleccione una asignación e indique jabas, bruto y tara válidos.');
 const cumulative=s.weighings.filter(c=>c.assignmentId===assignmentId).reduce((sum,c)=>sum+c.quantity,0)+crates;
 const w:Weighing={id,day:s.day,unit:a.unit,component:a.component,assignmentId,quantity:crates,grossKg,tareKg,source:'simulated',scale,incidence:cumulative>a.quantity,origin,capturedAt};
 try{return {ok:true,state:recordWeighing(s,version,w) as DemoState}}catch{return fail('No se pudo conservar la lectura de evaluación.')}
}
export function totals(s:DemoState){
 const r=evaluate(s),supply=r.supply[0],demand=r.demands[0],distribution=r.distributions[0];
 return {guide:supply.guide,adjustment:supply.adjusted-supply.guide,demand:demand.original,distributed:demand.distributed,missing:demand.unmet,assigned:distribution.assigned,unassigned:distribution.unassigned,weighed:r.assignments.reduce((sum:number,a:{weighed:number})=>sum+a.weighed,0)};
}