import type {SalesOrder} from '../../f2Live/SalesRead';

/** Totals describe only the individually verified orders in this session. */
export function WarehouseT2ConnectedBalance({orders}:{orders:readonly SalesOrder[]}){
 const groups=new Map<string,{supplier:string;bird:string;product:string;unit:string|null;confirmed:number|null;presale:number|null;lines:number}>();
 for(const order of orders)for(const line of order.lines){
  const supplier=line.supplier_name?.trim()||'Proveedor no informado',bird=line.bird_type?.trim()||'Tipo de ave no informado',product=line.product_name?.trim()||'Producto no informado',unit=line.unit?.trim()||null;
  const completeGrouping=!!line.supplier_name?.trim()&&!!line.bird_type?.trim()&&!!line.product_name?.trim()&&!!unit;
  const key=JSON.stringify(completeGrouping?[supplier,bird,product,unit]:[order.id,line.id]);let row=groups.get(key);
  if(!row){row={supplier,bird,product,unit,confirmed:unit&&line.quantity!==null?line.quantity:null,presale:unit&&line.presale_quantity!==null?line.presale_quantity:null,lines:1};groups.set(key,row);continue;}
  row.lines++;
  row.confirmed=row.confirmed!==null&&line.quantity!==null&&Number.isFinite(row.confirmed+line.quantity)?row.confirmed+line.quantity:null;
  row.presale=row.presale!==null&&line.presale_quantity!==null&&Number.isFinite(row.presale+line.presale_quantity)?row.presale+line.presale_quantity:null;
 }
 const rows=[...groups.values()];
 const value=(n:number|null,unit:string|null)=>n===null?'No informado / incompleto':`${n} ${unit}`;
 return <section aria-label="Balance de pedidos incorporados" className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-100">
  <h3 className="text-sm font-bold">Balance de pedidos incorporados · consulta parcial</h3>
  <p className="text-xs text-slate-300">Por proveedor, tipo de ave, producto y unidad informados. No acredita existencia, compra ni disponibilidad; cada pedido se verificó por separado.</p>
  {rows.length===0?<p className="text-xs">Sin líneas verificadas disponibles.</p>:<div className="mt-1 flex gap-2 overflow-x-auto">{rows.map((r,i)=><article key={i} className="min-w-56 rounded border border-slate-600 bg-slate-950 px-2 py-1 text-xs"><b>{r.supplier} · {r.bird}</b><p>{r.product}</p><p>Confirmado: {value(r.confirmed,r.unit)}</p><p>Preventa: {value(r.presale,r.unit)}</p><p>{r.lines} línea(s) · {r.unit??'Unidad no informada'}</p></article>)}</div>}
 </section>;
}
