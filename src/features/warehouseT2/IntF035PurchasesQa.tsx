import { R7PurchaseHeading } from './WarehouseT2R7Presentation';
import { groupKey, subtotal, syntheticRows } from './intF035Synthetic';

export function IntF035PurchasesQa() {
 const groups = new Map<string, typeof syntheticRows[number][]>();
 for (const row of syntheticRows) { const key = groupKey(row) ?? `pending:${row.id}`; groups.set(key,[...(groups.get(key) ?? []),row]); }
 return <section aria-label="Compras por viaje QA" className="space-y-3 rounded-xl border border-zinc-300 bg-white p-4 text-zinc-900">
  <R7PurchaseHeading title="COMPRAS PROGRAMADAS — ENSAYO QA" description="Datos sintéticos. Programación no es inventario recibido." />
  {[...groups].map(([key,rows]) => { const first=rows[0]; const id=groupKey(first); const sum=subtotal(syntheticRows,id); return <div key={key} className="overflow-x-auto rounded border border-zinc-300 p-2">
   <h3 className="font-semibold">Unidad {first.unitId ?? 'pendiente'} · Viaje {first.tripId ?? 'no acreditado'} · Placa {first.plate ?? 'no disponible'} · Tráiler {first.trailer ?? 'no disponible'}</h3>
   <p>Subtotal programado: {sum === null ? 'No acreditado' : `${sum} jabas`}</p>
   <table className="w-full text-left text-sm"><thead><tr>{['Compra','Ruta / línea','Proveedor','Producto','Jabas','Densidad programada','Densidad observada','Cobertura'].map(x=><th key={x} className="p-2">{x}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.id} className="border-t"><td className="p-2">{row.order}</td><td className="p-2">{row.route} / {row.id}</td><td className="p-2">{row.supplier}</td><td className="p-2">{row.product}</td><td className="p-2">{row.crates ?? 'Pendiente'}</td><td className="p-2">{row.density ?? 'No acreditada'}</td><td className="p-2">Pendiente</td><td className="p-2">{row.coverage === 'complete' ? 'Completa' : 'Incompleta'}</td></tr>)}</tbody></table>
  </div>})}
 </section>;
}
