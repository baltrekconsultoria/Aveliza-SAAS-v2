import {evaluate,addAssignment,changeDistribution} from './evaluation-model.mjs';
/** Session-only adapter around Data's shared synthetic evaluator; never imported by the live app. */
type Supply={id:string;day:string;unit:'JABAS';purchaseItemId:string;routeLineId:string;guideProduct:string;product:string;crateType:string|null;supplier:string;trailer:string;guide:number;adjusted:number;received:null};
type Demand={id:string;day:string;unit:'JABAS';component:'quantity';sourceLineId:string;sourceRevision:string;orderId:string;product:string;supplier:string;original:number};
type Distribution={id:string;day:string;unit:'JABAS';component:'quantity';demandId:string;sourceRevision:string;product:string;supplier:string;quantity:number};
type Assignment={id:string;day:string;unit:'JABAS';component:'quantity';distributionId:string;truck:string;quantity:number};
type Weighing={id:string;day:string;unit:'JABAS';component:'quantity';assignmentId:string;quantity:number;grossKg:number;tareKg:number;source:'simulated';scale:string};
export type DemoState={simulation:true;day:string;version:number;supplies:Supply[];demands:Demand[];distributions:Distribution[];assignments:Assignment[];weighings:Weighing[]};
export type Result={ok:true;state:DemoState}|{ok:false;message:string};
const valid=(v:number)=>Number.isSafeInteger(v)&&v>=0;
const fail=(message:string):Result=>({ok:false,message});
function accept(s:DemoState):Result{try{evaluate(s);return {ok:true,state:s}}catch{return fail('El cambio contradice las cantidades o el contexto de esta demostración.')}}
export function adjustPurchase(s:DemoState,crates:number,product=s.supplies[0].product,crateType=s.supplies[0].crateType):Result{
 if(!valid(crates)||!product.trim())return fail('Ingrese un producto y jabas enteras no negativas.');
 if(s.distributions.some(d=>d.quantity>0)&&product!==s.supplies[0].product)return fail('El cambio de producto con distribución previa requiere una decisión funcional.');
 if(s.weighings.length)return fail('La corrección después de pesar está pendiente de definir.');
 return accept({...s,version:s.version+1,supplies:s.supplies.map((x,i)=>i===0?{...x,adjusted:crates,product,crateType}:x)});
}
export function distribute(s:DemoState,crates:number):Result{
 if(!valid(crates))return fail('Ingrese jabas enteras no negativas.');
 if(s.supplies[0].product!==s.demands[0].product)return fail('La sustitución de producto requiere una regla acreditada.');
 try{return {ok:true,state:changeDistribution(s,s.version,s.distributions[0].id,crates) as DemoState}}catch{return fail('La distribución supera la demanda, las asignaciones o requiere una decisión posterior a la pesada.')}
}
export function assign(s:DemoState,id:string,truck:string,crates:number):Result{
 if(!id||!truck.trim()||!valid(crates)||crates<1)return fail('Indique un camión y jabas enteras positivas.');
 const d=s.distributions[0],a={id,day:s.day,unit:d.unit,component:d.component,distributionId:d.id,truck:truck.trim(),quantity:crates};
 try{return {ok:true,state:addAssignment(s,s.version,a) as DemoState}}catch{return fail('La asignación supera la distribución pendiente o tiene una referencia duplicada.')}
}
export function capture(s:DemoState,id:string,assignmentId:string,crates:number,grossKg:number,tareKg:number,scale:string):Result{
 const a=s.assignments.find(x=>x.id===assignmentId);
 if(!a||!id||!['1','2','3'].includes(scale)||!valid(crates)||crates<1||!Number.isFinite(grossKg)||!Number.isFinite(tareKg)||tareKg<0||grossKg<=tareKg)return fail('Seleccione una asignación e indique jabas, bruto y tara válidos.');
 if(s.weighings.filter(c=>c.assignmentId===assignmentId).reduce((sum,c)=>sum+c.quantity,0)+crates>a.quantity)return fail('Las jabas pesadas superarían esa asignación de evaluación.');
 const w:Weighing={id,day:s.day,unit:a.unit,component:a.component,assignmentId,quantity:crates,grossKg,tareKg,source:'simulated',scale};
 return accept({...s,version:s.version+1,weighings:[...s.weighings,w]});
}
export function totals(s:DemoState){
 const r=evaluate(s),supply=r.supply[0],demand=r.demands[0],distribution=r.distributions[0];
 return {guide:supply.guide,adjustment:supply.adjusted-supply.guide,demand:demand.original,distributed:demand.distributed,missing:demand.unmet,assigned:distribution.assigned,unassigned:distribution.unassigned,weighed:r.assignments.reduce((sum:number,a:{weighed:number})=>sum+a.weighed,0)};
}