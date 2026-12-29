import type {SalesOrder} from '../../f2Live/SalesRead';
import type {ReactNode} from 'react';
import {commercialQuantities,commercialComponentLabel,type CommercialComponent} from '../../f2Live/commercialQuantities';
type SessionCrates={orderId:string;lineId:string;crates:number};
type Group={supplier:string;bird:string;product:string;unit:string|null;quantity:CommercialComponent;male:CommercialComponent;female:CommercialComponent;assigned:number|null;weighed:number|null;origins:Set<string>};
export function WarehouseT2ConnectedBalance({orders,assignments=[],weighings=[],supply}:{orders:readonly SalesOrder[];assignments?:readonly SessionCrates[];weighings?:readonly SessionCrates[];supply?:ReactNode}){
 const groups=new Map<string,Group>();
 const sum=(values:readonly SessionCrates[],orderId:string,lineId:string)=>{const n=values.filter(x=>x.orderId===orderId&&x.lineId===lineId).reduce((v,x)=>v+x.crates,0);return Number.isSafeInteger(n)&&n>=0?n:null};
 const add=(a:number|null,b:number|null)=>a!==null&&b!==null&&Number.isSafeInteger(a+b)?a+b:null;
 const addComponent=(a:CommercialComponent,b:CommercialComponent):CommercialComponent=>{if(a.state!=='reported')return a;if(b.state!=='reported')return b;const n=a.value!+b.value!;return Number.isFinite(n)?{state:'reported',value:n}:{state:'invalid',value:null}};
 for(const order of orders)for(const line of order.lines){
  const supplier=line.supplier_name?.trim()||'Proveedor no informado',bird=line.bird_type?.trim()||'Tipo de ave no informado',product=line.product_name?.trim()||'Producto no informado',unit=line.unit?.trim()||null;
  const complete=!!line.supplier_name?.trim()&&!!line.bird_type?.trim()&&!!line.product_name?.trim()&&!!unit;
  const key=JSON.stringify(complete?[supplier,bird,product,unit]:[order.id,line.id]),origin=order.verified_at?'sharepoint_verified':'authorized_replica';
  const q=commercialQuantities(line,origin),assigned=sum(assignments,order.id,line.id),weighed=sum(weighings,order.id,line.id);let row=groups.get(key);
  if(!row){groups.set(key,{supplier,bird,product,unit,quantity:q.quantity,male:q.male,female:q.female,assigned,weighed,origins:new Set([origin])});continue;}
  row.quantity=addComponent(row.quantity,q.quantity);row.male=addComponent(row.male,q.male);row.female=addComponent(row.female,q.female);row.assigned=add(row.assigned,assigned);row.weighed=add(row.weighed,weighed);row.origins.add(origin);
 }
 const rows=[...groups.values()];
 return <section aria-label="Balance de pedidos incorporados" className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-100">
  <h3 className="text-sm font-bold">Balance de pedidos incorporados - consulta parcial</h3>
  <p className="text-xs text-slate-300">Componentes comerciales independientes; no acreditan existencia ni disponibilidad.</p>
  {supply}
  {rows.length===0?<p className="text-xs">Sin lineas verificadas disponibles.</p>:<div data-commercial-cards className="mt-1 flex gap-2 overflow-x-auto">{rows.map((r,i)=><article key={i} className="min-w-56 rounded border border-slate-600 bg-slate-950 px-2 py-1 text-xs">
   <b>{r.supplier} - {r.bird} - {r.product}</b>
   <p>Cantidad: {commercialComponentLabel(r.quantity,r.unit)} · Macho: {commercialComponentLabel(r.male,r.unit)} · Hembra: {commercialComponentLabel(r.female,r.unit)}</p>
   <p>Origen: {[...r.origins].map(x=>x==='sharepoint_verified'?'SharePoint verificada':'replica autorizada').join(' / ')}</p>
   <p>{r.unit?.toUpperCase()==='JABAS'?'Componentes expresados en JABAS':'Equivalencia en jabas pendiente de acreditacion'}</p>
   <p>Jabas asignadas en evaluacion: {r.assigned??'No disponible'} · Jabas pesadas simuladas: {r.weighed??'No disponible'}</p>
   <p>Compra prevista / recibida / diferencia: No disponible</p>
  </article>)}</div>}
 </section>;
}
