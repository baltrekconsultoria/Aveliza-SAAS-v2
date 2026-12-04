import type {SalesOrder} from '../../f2Live/SalesRead';
import type {ReactNode} from 'react';

/** Totals describe only the individually verified orders in this session. */
type SessionCrates={orderId:string;lineId:string;crates:number};
export function WarehouseT2ConnectedBalance({orders,assignments=[],weighings=[],supply}:{orders:readonly SalesOrder[];assignments?:readonly SessionCrates[];weighings?:readonly SessionCrates[];supply?:ReactNode}){
 const groups=new Map<string,{supplier:string;bird:string;product:string;unit:string|null;confirmed:number|null;assigned:number|null;weighed:number|null;lines:number}>();
 const sum=(values:readonly SessionCrates[],orderId:string,lineId:string)=>{const n=values.filter(x=>x.orderId===orderId&&x.lineId===lineId).reduce((v,x)=>v+x.crates,0);return Number.isSafeInteger(n)&&n>=0?n:null};
 const add=(a:number|null,b:number|null)=>a!==null&&b!==null&&Number.isSafeInteger(a+b)?a+b:null;
 for(const order of orders)for(const line of order.lines){
  const supplier=line.supplier_name?.trim()||'Proveedor no informado',bird=line.bird_type?.trim()||'Tipo de ave no informado',product=line.product_name?.trim()||'Producto no informado',unit=line.unit?.trim()||null;
  const completeGrouping=!!line.supplier_name?.trim()&&!!line.bird_type?.trim()&&!!line.product_name?.trim()&&!!unit;
  const key=JSON.stringify(completeGrouping?[supplier,bird,product,unit]:[order.id,line.id]);let row=groups.get(key);
  const assigned=sum(assignments,order.id,line.id),weighed=sum(weighings,order.id,line.id);
  if(!row){row={supplier,bird,product,unit,confirmed:unit&&line.quantity!==null?line.quantity:null,assigned,weighed,lines:1};groups.set(key,row);continue;}
  row.lines++;
  row.confirmed=row.confirmed!==null&&line.quantity!==null&&Number.isFinite(row.confirmed+line.quantity)?row.confirmed+line.quantity:null;
  row.assigned=add(row.assigned,assigned);row.weighed=add(row.weighed,weighed);
 }
 const rows=[...groups.values()];
 const value=(n:number|null,unit:string|null)=>n===null?'No informado / incompleto':`${n} ${unit}`;
 return <section aria-label="Balance de pedidos incorporados" className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-100">
  <h3 className="text-sm font-bold">Balance de pedidos incorporados · consulta parcial</h3>
  <p className="text-xs text-slate-300">Por proveedor, ave, producto y unidad; verificación individual. No acredita existencia ni disponibilidad.</p>
  {supply}
  {rows.length===0?<p className="text-xs">Sin líneas verificadas disponibles.</p>:<div data-commercial-cards className="mt-1 flex gap-2 overflow-x-auto">{rows.map((r,i)=><article key={i} className="min-w-56 rounded border border-slate-600 bg-slate-950 px-2 py-1 text-xs"><b>{r.supplier} · {r.bird} · {r.product}</b><p>Venta confirmada: {value(r.confirmed,r.unit)} · Equivalente en jabas: {r.unit?.toUpperCase()==='JABAS'&&r.confirmed!==null&&r.confirmed>=0?r.confirmed:'No acreditado'}</p><p>Jabas asignadas: {r.assigned??'No disponible'} · Jabas pesadas simuladas: {r.weighed??'No disponible'}</p><p>Compra prevista / recibida / diferencia de planificación: No disponible</p></article>)}</div>}
 </section>;
}
