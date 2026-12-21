import {useState} from 'react';
import './dispatchWorkspace.css';
import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';
import type {LoadClosure} from './operationRecords';
import type {DispatchList} from './DispatchLists';
import type {VehicleInfo} from './dispatchDocs';
import {departureQuestions,stageLabels,truckDeparture,type AssignedLoad} from './departureModel';

/**
 * AVZ-DES-01 · vista de evaluación del estado de despacho por camión y propuesta de la acción «Autorizar salida».
 * La acción real queda deshabilitada: no hay regla funcional ni registro definidos. La simulación solo vive en pantalla.
 */
const REAL_ACTION_REASON='Deshabilitada: la regla funcional y su registro están por definir con Roberto. No se guarda nada.';
export function DepartureStatusPanel({day,trailers,captures,lists,loads,pending,assignments=[],vehicle,detail}:{detail?:(c:EvaluationCapture)=>{plate?:string|null;driver?:string|null};assignments?:readonly AssignedLoad[];vehicle?:(trailer:string)=>VehicleInfo;day:string;trailers:readonly string[];captures:readonly EvaluationCapture[];lists:readonly DispatchList[];loads:readonly LoadClosure[];pending:(trailer:string)=>number}){
 const [preview,setPreview]=useState<ReadonlySet<string>>(new Set());
 const rows=trailers.map(t=>truckDeparture(t,captures,lists,loads,pending(t),assignments,vehicle?.(t),detail)).filter(r=>r.weighings>0||r.pendingCrates>0);
 if(!rows.length)return null;
 const toggle=(t:string)=>setPreview(cur=>{const next=new Set(cur);if(next.has(t))next.delete(t);else next.add(t);return next;});
 return <details data-f2-departure aria-label="Estado de despacho por camión" className="f2-departure rounded border border-zinc-300 bg-white p-2 text-sm text-zinc-950">
  <summary className="cursor-pointer font-semibold">Estado de despacho por camión · {rows.length} camión(es) · {rows.filter(r=>r.ready).length} en condiciones propuestas de pedir autorización</summary>
  <p data-f2-departure-notice className="mt-1 rounded border border-amber-400 bg-amber-50 p-1 text-xs">Propuesta para revisión funcional · jornada {day}. La autorización de salida está deshabilitada y no modifica pesadas, camiones, inventario ni SharePoint.</p>
  <ol className="f2-departure-steps mt-1 text-xs">
   <li><b>1 · Cierre de lista por cliente</b> → emite el ticket del cliente (ya existe).</li>
   <li><b>2 · Cierre de carga por camión</b> → bloquea las pesadas y emite la hoja de carga (ya existe).</li>
   <li><b>3 · Autorización de salida</b> → la da el pesador sobre una carga cerrada (propuesta; por definir).</li>
  </ol>
  {rows.map(r=><article key={r.trailer} data-f2-departure-truck={r.trailer} className="mt-2 rounded border border-zinc-400 p-2">
   <p className="flex flex-wrap items-center gap-2"><b>{r.trailer}</b><span data-f2-stage={r.stage} className="rounded bg-zinc-200 px-1 text-xs font-bold">{stageLabels[r.stage]}</span><span className="text-xs">{r.weighings} pesada(s) · {r.crates} jabas pesadas · {r.pendingCrates} por pesar · {r.tickets.length} ticket(s) · {r.load?'carga '+r.load:'carga abierta'}</span></p>
   <p data-f2-vehicle className="mt-1 text-xs">Camión: <b>{r.plate??'placa pendiente'}</b> · Chofer: <b>{r.driver??'pendiente'}</b></p>
   <table className="f2-departure-table mt-1 w-full text-left text-xs"><thead><tr><th>Cliente</th><th>Tickets emitidos</th><th>Pesadas sin ticket</th></tr></thead>
    <tbody>{r.customers.map(c=><tr key={c.customer}><td>{c.customer}</td><td>{c.tickets.join(', ')||'—'}</td><td>{c.openWeighings?c.openWeighings+' · '+c.openCrates+' jabas':'—'}</td></tr>)}</tbody></table>
   {r.reconciliation.length>0&&<table data-f2-reconciliation className="f2-departure-table mt-2 w-full text-left text-xs"><caption className="text-left font-semibold">Pedidos y asignaciones de la carga · asignado frente a cargado (jabas)</caption><thead><tr><th>Pedido</th><th>Cliente</th><th>Asignadas</th><th>Cargadas</th><th>Diferencia</th><th>Conciliación</th></tr></thead>
    <tbody>{r.reconciliation.map(x=><tr key={x.id}><td>{x.order}</td><td>{x.customer}</td><td>{x.assigned}</td><td>{x.loaded}</td><td>{x.diff>0?'+':''}{x.diff}</td><td>{x.state==='conciliado'?'Conciliado':x.state==='faltan'?'Faltan '+(-x.diff):x.state==='excede'?'Excede en '+x.diff:'Cargado sin asignación'}</td></tr>)}</tbody></table>}
   <p data-f2-unreconciled className="mt-1 text-xs"><b>Pendientes de conciliación: {r.unreconciled}</b> · se muestran para revisión; todavía no bloquean la autorización.</p>
   {r.blockers.length>0&&<><p className="mt-1 text-xs font-semibold">Condiciones de bloqueo propuestas (por confirmar):</p><ul data-f2-blockers className="list-disc pl-5 text-xs">{r.blockers.map(b=><li key={b}>{b}</li>)}</ul></>}
   <div className="mt-1 flex flex-wrap items-center gap-2">
    <button type="button" disabled aria-disabled="true" title={REAL_ACTION_REASON} className="min-h-9 rounded border border-zinc-400 bg-zinc-100 px-2 text-sm font-semibold text-zinc-500">Autorizar salida</button>
    <button type="button" disabled={!r.ready} onClick={()=>toggle(r.trailer)} className="min-h-9 rounded border border-cyan-800 bg-white px-2 text-sm font-semibold text-cyan-950 disabled:border-zinc-300 disabled:text-zinc-400">{preview.has(r.trailer)?'Ocultar simulación':'Ver simulación'}</button>
    <span className="text-xs">{REAL_ACTION_REASON}</span>
   </div>
   {preview.has(r.trailer)&&r.ready&&<p data-f2-departure-preview role="status" className="mt-1 rounded border-2 border-dashed border-cyan-800 bg-cyan-50 p-1 text-xs"><b>SIMULACIÓN · no se guarda.</b> Así se vería: «Salida de {r.trailer} autorizada por el Pesador sobre la carga {r.load}», con fecha y hora, y el camión pasaría a «En reparto» para el chofer T2. Sin efecto en el camión, el inventario ni las entregas.</p>}
  </article>)}
  <details data-f2-departure-questions className="mt-2 text-xs"><summary className="cursor-pointer font-semibold">Condiciones por confirmar con Roberto antes de habilitar la operación ({departureQuestions.length})</summary>
   <ol className="pl-5" style={{listStyle:"decimal"}}>{departureQuestions.map(q=><li key={q}>{q}</li>)}</ol>
   <p className="mt-1">Función propuesta: Pesador (<code>T2_PESADOR</code>), que ya existe en el control de acceso T2; no se crean roles nuevos. El chofer de reparto usaría la función <code>CHOFER</code>, ya admitida por el control de acceso. Falta confirmar el permiso exacto y su registro.</p>
  </details>
 </details>;
}
