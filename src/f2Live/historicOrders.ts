/** Stored logistics stays visible after the commercial order changes, is cancelled or is no longer returned.
 *  A stand-in never carries commercial values and never admits a new assignment. */
import type {SalesLine,SalesOrder} from './SalesRead';

const emptyLine=(id:string):SalesLine=>({id,product_name:null,unit:'JABAS',quantity:null,presale_quantity:null,supplier_name:null,bird_type:null});

export function historicOrder(orderId:string,lineId:string,day:string,customer:string|null):SalesOrder{
 return {id:orderId,display_label:`Pedido ${orderId} · referencia histórica`,customer_name:customer,sales_status:null,delivery_date:day,delivery_date_status:'available',historic:true,lines:[emptyLine(lineId)]};
}
export function withLine(order:SalesOrder,lineId:string):SalesOrder{
 return order.lines.some(l=>l.id===lineId)?order:{...order,lines:[...order.lines,emptyLine(lineId)]};
}
export const isAdditionalOrder=(orderId:string)=>orderId.startsWith('ADC-');
/** Order created from Pesadas (FUN-06): it has no commercial record; its lines are its weighings. */
export function additionalStandIn(orderId:string,day:string,customer:string|null,lines:readonly {id:string;product:string|null}[]):SalesOrder{
 return {id:orderId,display_label:'Pedido adicional de Pesadas',customer_name:customer,sales_status:null,delivery_date:day,delivery_date_status:'available',historic:true,lines:lines.map(l=>({...emptyLine(l.id),product_name:l.product}))};
}
/** Replaces stand-ins with the order once it has been read. Returns the same list when nothing changes. */
export function resolveHistoric<T extends {order:SalesOrder;lineId:string}>(plans:readonly T[],orders:readonly SalesOrder[],day:string):readonly T[]{
 let changed=false;
 const next=plans.map(plan=>{
  if(!plan.order.historic)return plan;
  const found=orders.find(o=>o.id===plan.order.id&&o.delivery_date===day);
  if(!found)return plan;
  changed=true;return {...plan,order:withLine(found,plan.lineId)};
 });
 return changed?next:plans;
}

type Snapshot={customer?:string|null;label?:string|null;status?:string|null;lines?:{id:string;quantity:number|null;male:number|null;female:number|null;unit:string|null;product:string|null}[]};
export type CommercialChange={assignmentId:string;orderId:string;lineId:string;state:'changed'|'unchanged'|'verification_unavailable'|'baseline_unavailable';original:Snapshot|null;current:Snapshot|null};
const states=['changed','unchanged','verification_unavailable','baseline_unavailable'];
export function parseCommercialChanges(value:unknown):CommercialChange[]|null{
 const changes=(value as {changes?:unknown}|null)?.changes;
 if(!Array.isArray(changes))return null;
 return changes.every(c=>c&&typeof c.assignmentId==='string'&&typeof c.orderId==='string'&&typeof c.lineId==='string'&&states.includes(c.state))?changes as CommercialChange[]:null;
}
/** What differs between the reference of the confirmation and the order as verified now. */
export function describeChange(change:CommercialChange):string[]{
 const a=change.original,b=change.current;if(!a||!b)return [];
 const out:string[]=[],shown=(v:unknown)=>v===null||v===undefined||v===''?'sin informar':String(v);
 if((a.status??null)!==(b.status??null))out.push(`Estado: ${shown(a.status)} → ${shown(b.status)}`);
 if((a.customer??null)!==(b.customer??null))out.push(`Cliente: ${shown(a.customer)} → ${shown(b.customer)}`);
 const before=a.lines??[],after=b.lines??[];
 for(const line of before){
  const now=after.find(x=>x.id===line.id);
  if(!now){out.push(`Línea ${line.id} (${shown(line.product)}) ya no figura en el pedido`);continue;}
  for(const [key,name] of [['quantity','cantidad'],['male','macho'],['female','hembra'],['unit','unidad'],['product','producto']] as const)
   if(line[key]!==now[key])out.push(`Línea ${line.id}: ${name} ${shown(line[key])} → ${shown(now[key])}`);
 }
 for(const line of after)if(!before.some(x=>x.id===line.id))out.push(`Línea nueva ${line.id} (${shown(line.product)})`);
 return out;
}
