/** Modelo puro de la asignación de pedidos a camiones T2. Las cantidades se llevan en la unidad de origen del pedido. */
import type {SalesLine} from './SalesRead';
import {lineDemand,type LimitedPlan,type SourceUnits} from './lineLimits';
import {loadCrates} from './crateEquivalence';

export type TruckPlan=LimitedPlan&{trailer:string};
export type Demand={load:SourceUnits;divisor:number};
export type LoadChange={trailer:string;orderId:string;line:SalesLine;load:SourceUnits};
export const PARTS=['m','h','s'] as const;
export const noLoad=():SourceUnits=>({m:0,h:0,s:0});
export const loadTotal=(u:SourceUnits)=>u.m+u.h+u.s;
export const cratesOf=loadCrates;
/** Jabas de más que ocupa una línea por repartirse entre camiones, frente a redondear una sola vez lo asignado.
 *  Criterio técnico pendiente de conformidad funcional. */
export function splitExtra(plans:readonly TruckPlan[],orderId:string,lineId:string,demand:Demand):number{
 const own=plans.filter(p=>p.orderId===orderId&&p.lineId===lineId);
 return own.reduce((n,p)=>n+p.crates,0)-cratesOf(assignedLoad(own,orderId,lineId,demand),demand.divisor);
}
export function demandOf(line:SalesLine):Demand|null{const d=lineDemand(line);return d&&'load' in d?d:null;}
/** Lo que un plan lleva, en unidades de origen; los planes sin ese detalle se leen desde sus jabas.
 *  En una línea pedida sin macho/hembra, un desglose M/H anotado en la hoja no cambia lo que se descuenta. */
export function planLoad(p:LimitedPlan,demand:Demand):SourceUnits{
 const {divisor}=demand,m=(p.male??0)*divisor,h=(p.female??0)*divisor;
 const load=p.units??{m,h,s:Math.max(0,p.crates*divisor-m-h)};
 return demand.load.m+demand.load.h>0?load:{m:0,h:0,s:loadTotal(load)};
}
export const sumLoads=(items:readonly SourceUnits[])=>items.reduce((a,b)=>({m:a.m+b.m,h:a.h+b.h,s:a.s+b.s}),noLoad());
export function assignedLoad(plans:readonly TruckPlan[],orderId:string,lineId:string,demand:Demand,trailer?:string){
 return sumLoads(plans.filter(p=>p.orderId===orderId&&p.lineId===lineId&&(!trailer||p.trailer===trailer)).map(p=>planLoad(p,demand)));
}
export function balanceOf(demand:Demand,plans:readonly TruckPlan[],orderId:string,lineId:string):SourceUnits{
 const used=assignedLoad(plans,orderId,lineId,demand),out=noLoad();
 let left=Math.max(0,loadTotal(demand.load)-loadTotal(used));
 for(const k of PARTS){out[k]=Math.min(left,Math.max(0,demand.load[k]-used[k]));left-=out[k];}
 return out;
}
/** Campos del plan para una carga: las jabas son la ocupación física de ese camión. */
export function planFields(demand:Demand,load:SourceUnits){
 const {divisor}=demand,sexed=demand.load.m+demand.load.h>0;
 return {crates:cratesOf(load,divisor),male:sexed?Math.ceil(load.m/divisor):null,female:sexed?Math.ceil(load.h/divisor):null,...(divisor>1?{units:{...load}}:{})};
}
const EXCEEDS='La asignación supera la cantidad pedida.';
/** Reparte las unidades de una línea sin macho/hembra según las jabas M/H anotadas en la hoja; null si no calzan. */
function annotated(total:number,male:number,female:number,crates:number,divisor:number):SourceUnits|null{
 const m=Math.min(male*divisor,total),h=Math.min(female*divisor,total-m),load={m,h,s:total-m-h};
 return Math.ceil(m/divisor)===male&&Math.ceil(h/divisor)===female&&cratesOf(load,divisor)===crates?load:null;
}
/** Nuevas jabas de una asignación existente, con sus unidades de origen al día. Devuelve el motivo si no se puede. */
export function editCrates<P extends TruckPlan>(plans:readonly P[],plan:P,demand:Demand|null,crates:number):P|string{
 if(!demand||demand.divisor===1)return plan.units?'Sin equivalencia disponible para esta línea; no puede ajustarse.':{...plan,crates};
 const {divisor}=demand,now=planLoad(plan,demand),free=balanceOf(demand,plans.filter(p=>p.id!==plan.id),plan.orderId,plan.lineId);
 if(demand.load.m+demand.load.h===0){
  const total=Math.min(crates*divisor,free.s);
  if(Math.ceil(total/divisor)!==crates)return EXCEEDS;
  const units=annotated(total,plan.male??0,plan.female??0,crates,divisor);
  return units?{...plan,crates,units}:'El desglose M/H no es compatible con la nueva cantidad.';
 }
 const m=Math.min(now.m,free.m),h=Math.min(now.h,free.h),male=Math.ceil(m/divisor),female=Math.ceil(h/divisor),rest=crates-male-female;
 if(rest<0)return 'El desglose M/H no es compatible con la nueva cantidad.';
 const s=Math.min(rest*divisor,free.s);
 return Math.ceil(s/divisor)===rest?{...plan,crates,male,female,units:{m,h,s}}:EXCEEDS;
}
/** Nuevas jabas macho o hembra de una asignación. En una línea pedida por sexo cambian las unidades y las jabas; en
 *  una línea sin macho/hembra es solo una anotación: se conservan las unidades y las jabas. */
export function editSex<P extends TruckPlan>(plans:readonly P[],plan:P,demand:Demand|null,sex:'M'|'H',value:number):P|string{
 const next={...plan,...(sex==='M'?{male:value}:{female:value})};
 if(!demand||demand.divisor===1)return plan.units?'Sin equivalencia disponible para esta línea; no puede ajustarse.':next;
 if(!Number.isSafeInteger(value)||value<0)return 'Indique una cantidad entera de jabas.';
 const {divisor}=demand,now=planLoad(plan,demand);
 if(demand.load.m+demand.load.h===0){
  const units=annotated(loadTotal(now),next.male??0,next.female??0,plan.crates,divisor);
  return units?{...next,units}:'El desglose M/H no corresponde a las unidades asignadas.';
 }
 const key=sex==='M'?'m' as const:'h' as const,free=balanceOf(demand,plans.filter(p=>p.id!==plan.id),plan.orderId,plan.lineId);
 const amount=value===Math.ceil(now[key]/divisor)?Math.min(now[key],free[key]):Math.min(value*divisor,free[key]);
 if(Math.ceil(amount/divisor)!==value)return EXCEEDS;
 const units={...now,[key]:amount},crates=cratesOf(units,divisor);
 if(crates<1)return 'Para dejar la asignación sin jabas use Retirar.';
 return {...plan,crates,male:Math.ceil(units.m/divisor),female:Math.ceil(units.h/divisor),units};
}
export type Applied<P>={plans:P[];entries:{before:P|null;after:P|null}[]};
/** Fija la carga de cada pedido/línea en un camión (0 la retira). Devuelve el motivo si no se puede. */
export function applyLoads<P extends TruckPlan>(plans:readonly P[],changes:readonly LoadChange[],create:(change:LoadChange,fields:ReturnType<typeof planFields>)=>P,locked:(planId:string)=>boolean):Applied<P>|string{
 let next=[...plans];const entries:Applied<P>['entries']=[];
 for(const change of changes){
  const {trailer,orderId,line,load}=change,demand=demandOf(line);
  if(!demand)return 'La línea no tiene una equivalencia en jabas.';
  if(PARTS.some(k=>!Number.isSafeInteger(load[k])||load[k]<0))return 'Indique cantidades enteras positivas.';
  const own=next.filter(p=>p.trailer===trailer&&p.orderId===orderId&&p.lineId===line.id);
  if(own.some(p=>locked(p.id)))return 'La asignación tiene pesadas registradas y no puede modificarse.';
  const others=assignedLoad(next.filter(p=>!own.includes(p)),orderId,line.id,demand);
  const before=assignedLoad(own,orderId,line.id,demand);
  if(PARTS.some(k=>load[k]>before[k]&&others[k]+load[k]>demand.load[k])||loadTotal(load)>loadTotal(before)&&loadTotal(others)+loadTotal(load)>loadTotal(demand.load))return 'La asignación supera la cantidad pedida.';
  if(PARTS.every(k=>load[k]===before[k]))continue;
  if(!loadTotal(load)){own.forEach(p=>entries.push({before:p,after:null}));next=next.filter(p=>!own.includes(p));continue;}
  const fields=planFields(demand,load);
  if(!own.length){const plan=create(change,fields);next=[...next,plan];entries.push({before:null,after:plan});continue;}
  const merged={...own[0],...fields};
  next=next.flatMap(p=>p===own[0]?[merged]:own.includes(p)?[]:[p]);
  entries.push({before:own[0],after:merged});own.slice(1).forEach(p=>entries.push({before:p,after:null}));
 }
 return {plans:next,entries};
}
/** Orden de entrega de un camión: el de la primera aparición de cada pedido. */
export function deliveryOrder(plans:readonly TruckPlan[],trailer:string){return [...new Set(plans.filter(p=>p.trailer===trailer).map(p=>p.orderId))];}
export function reorderDeliveries<P extends TruckPlan>(plans:readonly P[],trailer:string,orderIds:readonly string[]):P[]{
 const own=plans.filter(p=>p.trailer===trailer).sort((a,b)=>orderIds.indexOf(a.orderId)-orderIds.indexOf(b.orderId));
 let i=0;return plans.map(p=>p.trailer===trailer?own[i++]:p);
}
export const CONFIRM_ACTION='Confirmación de camión';
/** Confirmación pedida y todavía sin respuesta verificada del servidor. */
export type ConfirmRequest={id:number;truck:string;trailers:string[];status:'sending'|'uncertain'};
export type ConfirmEntry={sequence:number;action:string;before:null;after:null;reason:string;at:string};
export type ConfirmResult={state:'confirmed';entry:ConfirmEntry;trailers:string[]}|{state:'rejected';reason:string}|{state:'uncertain'};
/** El registro queda donde el servidor lo guardó; lo anotado mientras se esperaba va después, renumerado. */
export function insertConfirmation<E extends {sequence:number}>(history:readonly E[],entry:E):E[]{
 const at=entry.sequence-1;return [...history.slice(0,at),entry,...history.slice(at).map(e=>({...e,sequence:e.sequence+1}))];
}
/** Lo que otros operadores tienen en un camión compartido de la jornada. */
export type SharedTruck={crates:number;confirmed:boolean};
type HistoryEntry={action:string;reason:string|null;at:string};
export function confirmedTrucks(history:readonly HistoryEntry[]):Map<string,string>{
 return new Map(history.filter(h=>h.action===CONFIRM_ACTION&&h.reason).map(h=>[h.reason!,h.at]));
}
/** Contrato de entrada para Pesadas: solo camiones confirmados, en orden de salida y con sus entregas en orden. */
export type ConfirmedTruck={truck:string;departure:number;confirmedAt:string;deliveries:{sequence:number;orderId:string;lines:{planId:string;lineId:string;crates:number;male:number|null;female:number|null;units?:SourceUnits}[]}[]};
export function confirmedTruckContract(trucks:readonly string[],plans:readonly TruckPlan[],history:readonly HistoryEntry[]):ConfirmedTruck[]{
 const confirmed=confirmedTrucks(history);
 return trucks.map((truck,i)=>({truck,departure:i+1})).filter(t=>confirmed.has(t.truck)).map(t=>({...t,confirmedAt:confirmed.get(t.truck)!,
  deliveries:deliveryOrder(plans,t.truck).map((orderId,i)=>({sequence:i+1,orderId,lines:plans.filter(p=>p.trailer===t.truck&&p.orderId===orderId).map(p=>({planId:p.id,lineId:p.lineId,crates:p.crates,male:p.male,female:p.female,...(p.units?{units:p.units}:{})}))}))}));
}
/** Camiones ficticios de evaluación; no son un maestro de flota. */
export const FICTITIOUS_TRUCKS:Readonly<Record<string,number>>={'Ficticio 1':160,'Ficticio 2':160,'Ficticio 3':120,'Ficticio 4':90};
