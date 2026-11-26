import { useState } from 'react';
import { syntheticRows } from './intF035Synthetic';

export function IntF035HmiContextQa() {
 const [tab,setTab]=useState<'providers'|'modules'>('providers');
 const [selected,setSelected]=useState<string | null>(null);
 const selectedRow=syntheticRows.find(row => row.id===selected);
 return <section aria-label="Contextos sintéticos de pesaje" className="rounded-md border border-zinc-300 bg-white p-3 text-zinc-900">
  <h2 className="font-bold">Proveedores · Módulos — QA</h2><p className="text-xs">Selección visual sintética, sin asociación a capturas.</p>
  <div role="tablist" aria-label="Contextos QA" className="flex gap-2 py-2"><button role="tab" type="button" aria-selected={tab==='providers'} onClick={()=>setTab('providers')} className="rounded border px-3 py-2">Proveedores</button><button role="tab" type="button" aria-selected={tab==='modules'} onClick={()=>setTab('modules')} className="rounded border px-3 py-2">Módulos</button></div>
  {tab==='providers' ? <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr>{['Cód.','T. Pedido','Jaba','Ave','Densidad','Placa','Prov.'].map(x=><th key={x} className="p-1">{x}</th>)}</tr></thead><tbody>{syntheticRows.map(row=><tr key={row.id} className={selected===row.id?'bg-cyan-100':''}><td><button type="button" aria-pressed={selected===row.id} aria-label={`Seleccionar ${row.order}, ${row.id}`} className="min-h-10 underline" onClick={()=>setSelected(row.id)}>{row.order}</button></td><td>No acreditado</td><td>No acreditado</td><td>No acreditado</td><td>{row.density ?? 'No acreditada'}</td><td>{row.plate ?? 'Sin placa'}</td><td>{row.supplier}</td></tr>)}</tbody></table></div> : <div role="tabpanel"><p>Referencias sintéticas sin disponibilidad ni selección operativa:</p><ul><li>STOCK ANTERIOR</li><li>ALMACEN</li></ul></div>}
  {tab==='providers' && selectedRow && <details className="mt-2 text-xs"><summary>Detalle de fila seleccionada</summary><p>Unidad {selectedRow.unitId ?? 'pendiente'} · Viaje {selectedRow.tripId ?? 'no acreditado'} · Ruta {selectedRow.route} · Línea {selectedRow.id}</p><p>Programado {selectedRow.crates ?? 'no acreditado'} jabas · Tráiler {selectedRow.trailer ?? 'no disponible'}</p></details>}
 </section>;
}
