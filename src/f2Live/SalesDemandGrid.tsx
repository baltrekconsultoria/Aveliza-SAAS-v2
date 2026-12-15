import {useState} from 'react';
import type {SalesOrder} from './SalesRead';
import {commercialComponentLabel,commercialQuantities} from './commercialQuantities';
import {zoneLabel,type Zones} from './zoneModel';

export type LineDistribution={crates:number;male:number|null;female:number|null;trailers:string[]};
type Props={orders:readonly SalesOrder[];date:string;distributed?:ReadonlyMap<string,LineDistribution>;zones?:Zones};
/** Filter only the already loaded orders, without changing their identity or values. */
export function filterLoadedOrders(orders:readonly SalesOrder[],query:string){
 const term=query.trim().toLocaleLowerCase('es');
 return term?orders.filter(order=>[order.customer_name,order.display_label,order.sales_status].some(value=>value?.toLocaleLowerCase('es').includes(term))):orders;
}
/** Read-only commercial demand. Distribution is not enabled without an accredited contract. */
export function SalesDemandGrid({orders,date,distributed,zones}:Props){
 const [query,setQuery]=useState('');
 const rows=[...filterLoadedOrders(orders,query)].sort((a,b)=>zoneLabel(zones,a.id).localeCompare(zoneLabel(zones,b.id),'es')).flatMap(order=>order.lines.map(line=>({order,line})));
 const columns=[...new Map(rows.map(({line})=>{
  const supplier=line.supplier_name?.trim()||'Proveedor no informado',product=line.product_name?.trim()||'Producto no informado';
  return [JSON.stringify([supplier,product]),{supplier,product}] as const;
 })).entries()];
 return <section aria-label="Grilla de ventas" className="f2-sales-demand-grid space-y-3 rounded-xl border border-slate-300 bg-white p-3 text-slate-950">
  <header><h2 className="text-lg font-bold">Grilla de Ventas</h2>
   <p className="text-sm">Jornada {date} · demanda comercial verificada; cobertura parcial. La columna Distribución refleja las asignaciones de evaluación; se editan en Gestión de pedidos.</p>
   <p className="text-xs">Pedidos agrupados por zona de entrega del cliente. Hora comprometida: no acreditada. Categoría de precio: no acreditada. Columnas agrupadas por rótulos visibles, sin acreditar equivalencia de identidades. Las cantidades originales no se modifican.</p><p className="text-xs">La procedencia de cada pedido se indica por separado; equivalencias y balance comercial están pendientes de entradas acreditadas.</p></header>
  <label className="block text-sm">Filtrar pedidos cargados por cliente, referencia o estado <input type="search" value={query} onChange={event=>setQuery(event.target.value)} className="ml-2 rounded border border-slate-400 px-2 py-1" /></label>
  {rows.length===0?<p>{orders.some(order=>order.lines.length>0)?'Ninguna línea de los pedidos cargados coincide con el filtro.':'No hay líneas verificadas de esta jornada. La ausencia no acredita que no existan pedidos.'}</p>:
   <div className="max-w-full overflow-x-auto"><table className="min-w-[920px] w-full border-collapse text-left text-xs">
    <thead><tr className="bg-slate-100">{['Zona','Hora','Cliente / pedido','Tipo de pedido','Estado','Unidad'].map(x=><th key={x} className="border p-2">{x}</th>)}{columns.map(([key,col])=><th key={key} className="border p-2">{col.supplier}<br/>{col.product}</th>)}<th className="border p-2">Distribución</th></tr></thead>
    <tbody>{rows.map(({order,line})=>{const values=commercialQuantities(line,order.verified_at?'sharepoint_verified':'authorized_replica');
      const key=JSON.stringify([line.supplier_name?.trim()||'Proveedor no informado',line.product_name?.trim()||'Producto no informado']);
      return <tr key={JSON.stringify([order.id,line.id])}><td className="border p-2 font-semibold">{zoneLabel(zones,order.id)}</td><td className="border p-2">No informada</td><td className="border p-2">{order.customer_name||'Cliente no informado'}<br/>{order.display_label||'Pedido no informado'}<br/><span>{order.verified_at?'Lectura individual verificada':'Réplica autorizada'}</span></td><td className="border p-2">No informado</td><td className="border p-2">{order.sales_status||'No informado'}</td><td className="border p-2">{line.unit||'No informada'}</td>{columns.map(([column])=><td key={column} className="border p-2">{column===key?<><span>Tipo de ave: {line.bird_type?.trim()||'No informado'}</span><br/><span>Cantidad: {commercialComponentLabel(values.quantity,values.unit)}</span><br/><span>M: {commercialComponentLabel(values.male,values.unit)}</span><br/><span>H: {commercialComponentLabel(values.female,values.unit)}</span></>:<span aria-label="No corresponde">—</span>}</td>)}<td className="border p-2">{(()=>{const d=distributed?.get(order.id+'|'+line.id);if(!d)return 'Sin distribuir';const ordered=(line.quantity??0)>0?line.quantity as number:(line.male_quantity??0)+(line.female_quantity??0),pending=/^jabas?$/i.test(line.unit?.trim()??'')&&ordered>0?ordered-d.crates:null;return <><strong>{d.crates} jabas</strong> · {d.trailers.join(', ')}{d.male!==null&&<><br/>M {d.male} · H {d.female}</>}<br/>{pending===null?'Diferencia sin calcular: unidad distinta de jabas':pending===0?'Sin diferencia':'Pendiente: '+pending+' jabas'}</>;})()}</td></tr>;
    })}</tbody></table></div>}
  <p className="text-xs">La diferencia se calcula solo para pedidos en jabas. No se suman unidades diferentes ni se infiere stock.</p>
 </section>;
}
