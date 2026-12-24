import {useState} from 'react';
import './dispatchWorkspace.css';
import {TouchInput} from './TouchInput';
import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';
import type {LoadClosure} from './operationRecords';
import type {DispatchList} from './DispatchLists';
import type {VehicleInfo} from './dispatchDocs';
import {departureQuestions,stageLabels,truckDeparture,type AssignedLoad} from './departureModel';

/**
 * AVZ-DES-01 · vista de evaluación del estado de despacho por camión y propuesta de la acción «Autorizar salida».
 * La acción real queda deshabilitada: no hay regla funcional ni registro definidos. La simulación solo vive en pantalla.
 */
/** Autorización por `f2_eval_authorize_departure`; el servidor decide el permiso y exige la carga cerrada con chofer. */
export type ServerExit={busy:boolean;closedWithDriver:(trailer:string)=>boolean;authorizedAt:(trailer:string)=>string|null;issued:readonly {code:string;captureIds:readonly string[]}[];onAuthorize:(trailer:string)=>void};
const REAL_ACTION_REASON='Deshabilitada: la regla funcional y su registro están por definir con Roberto. No se guarda nada.';
export function DepartureStatusPanel({day,trailers,captures,lists,loads,pending,assignments=[],vehicle,driverRequired=false,server,reasons:shared,onReason}:{server?:ServerExit;reasons?:Readonly<Record<string,string>>;onReason?:(assignmentId:string,reason:string)=>void;driverRequired?:boolean;assignments?:readonly AssignedLoad[];vehicle?:(trailer:string)=>VehicleInfo;day:string;trailers:readonly string[];captures:readonly EvaluationCapture[];lists:readonly DispatchList[];loads:readonly LoadClosure[];pending:(trailer:string)=>number}){
 const [preview,setPreview]=useState<ReadonlySet<string>>(new Set()),[own,setOwn]=useState<Record<string,string>>({});
 const reasons=shared??own,setReason=onReason??((id:string,value:string)=>setOwn(cur=>({...cur,[id]:value})));
 // Con servidor, «documentada» exige ticket emitido; una lista cerrada sin emitir sigue sin ticket.
 const documents=server?server.issued.map(t=>({code:t.code,captureIds:[...t.captureIds]})) as unknown as readonly DispatchList[]:lists;
 const inList=new Set(lists.flatMap(l=>l.captureIds)),documented=new Set(documents.flatMap(l=>l.captureIds));
 const stateOf=(truck:string)=>{const own=captures.filter(c=>c.trailer===truck),count=(items:typeof own)=>({n:items.length,crates:items.reduce((n,c)=>n+c.crates,0)});return {open:count(own.filter(c=>!documented.has(c.id))),waiting:count(own.filter(c=>!documented.has(c.id)&&inList.has(c.id))),done:count(own.filter(c=>documented.has(c.id)))};};
 const rows=trailers.map(t=>truckDeparture(t,captures,documents,loads,pending(t),assignments,vehicle?.(t),{driverRequired,reasons})).filter(r=>r.weighings>0||r.pendingCrates>0);
 if(!rows.length)return null;
 const toggle=(t:string)=>setPreview(cur=>{const next=new Set(cur);if(next.has(t))next.delete(t);else next.add(t);return next;});
 return <details data-f2-departure aria-label="Estado de despacho por camión" className="f2-departure rounded border border-zinc-300 bg-white p-2 text-sm text-zinc-950">
  <summary className="cursor-pointer font-semibold">Estado de despacho por camión · {rows.length} camión(es) · {server?rows.filter(r=>server.authorizedAt(r.trailer)).length+' con salida autorizada':rows.filter(r=>r.canPrepare).length+' en condiciones propuestas de preparar la autorización'}</summary>
  <p data-f2-departure-notice className="mt-1 rounded border border-amber-400 bg-amber-50 p-1 text-xs">{server?'Evaluación con contrato candidato · jornada '+day+'. La autorización la registra el servidor y no modifica inventario ni SharePoint.':'Propuesta para revisión funcional · jornada '+day+'. La autorización de salida está deshabilitada y no modifica pesadas, camiones, inventario ni SharePoint.'}</p>
  <ol className="f2-departure-steps mt-1 text-xs">
   <li><b>1 · Cierre de lista por cliente</b> → emite el ticket del cliente (ya existe).</li>
   <li><b>2 · Cierre de carga por camión</b> → bloquea las pesadas y emite la hoja de carga (ya existe).</li>
   <li><b>3 · Autorización de salida</b> → {server?'se registra en el servidor sobre una carga cerrada con chofer; el servidor verifica la habilitación del usuario.':'la da el pesador sobre una carga cerrada (propuesta; por definir).'}</li>
  </ol>
  {rows.map(r=><article key={r.trailer} data-f2-departure-truck={r.trailer} className="mt-2 rounded border border-zinc-400 p-2">
   <p className="flex flex-wrap items-center gap-2"><b>{r.trailer}</b><span data-f2-stage={r.stage} className="rounded bg-zinc-200 px-1 text-xs font-bold">{stageLabels[r.stage]}</span><span className="text-xs">{r.weighings} pesada(s) · {r.crates} jabas pesadas · {r.pendingCrates} por pesar · {r.tickets.length} ticket(s) · {r.load?'carga '+r.load:'carga abierta'}</span></p>
   {(({open,waiting,done})=><p data-f2-load-state className="mt-1 flex flex-wrap gap-3 text-xs"><span data-f2-to-load>Pendiente de cargar: <b>{r.pendingCrates} jabas</b></span><span data-f2-unticketed>Cargado sin ticket: <b>{open.n} pesada(s) · {open.crates} jabas</b>{server&&waiting.n>0?' ('+waiting.n+' en lista, sin emitir)':''}</span><span data-f2-documented>Documentado: <b>{done.n} pesada(s) · {done.crates} jabas</b></span></p>)(stateOf(r.trailer))}
   {server&&r.openWeighings>0&&<p data-f2-unticketed-rule role="alert" className="mt-1 rounded border border-amber-400 bg-amber-50 p-1 text-xs">Regla confirmada: todo producto cargado debe estar en un ticket emitido antes de autorizar la salida. Lo pendiente de cargar, con su motivo, no la bloquea.</p>}
   <p data-f2-vehicle className="mt-1 text-xs">Camión: <b>{r.plate??'placa T2 pendiente'}</b> · Chofer: <b>{r.driver??'chofer T2 pendiente'}</b> <span className="text-zinc-600">(solo identidad T2 acreditada)</span></p>
   <table className="f2-departure-table mt-1 w-full text-left text-xs"><thead><tr><th>Cliente</th><th>Tickets emitidos</th><th>Pesadas sin ticket</th></tr></thead>
    <tbody>{r.customers.map(c=><tr key={c.customer}><td>{c.customer}</td><td>{c.tickets.join(', ')||'—'}</td><td>{c.openWeighings?c.openWeighings+' · '+c.openCrates+' jabas':'—'}</td></tr>)}</tbody></table>
   {r.reconciliation.length>0&&<table data-f2-reconciliation className="f2-departure-table mt-2 w-full text-left text-xs"><caption className="text-left font-semibold">Pedidos y asignaciones de la carga · asignado frente a cargado (jabas)</caption><thead><tr><th>Pedido</th><th>Cliente</th><th>Asignadas</th>{r.reconciliation.some(x=>x.target!==x.assigned)&&<th>Objetivo operativo</th>}<th>Cargadas</th>{r.reconciliation.some(x=>x.target!==x.assigned)?<><th>Dif. vs objetivo</th><th>Dif. vs plan original</th></>:<th>Diferencia</th>}<th>Conciliación</th><th>Saldo pendiente</th><th>Motivo</th></tr></thead>
    <tbody>{r.reconciliation.map(x=><tr key={x.id} data-f2-reconciliation-row={x.state}><td>{x.order}</td><td>{x.customer}</td><td>{x.assigned}</td>{r.reconciliation.some(y=>y.target!==y.assigned)&&<td>{x.target}</td>}<td>{x.loaded}</td>{r.reconciliation.some(y=>y.target!==y.assigned)&&<td>{x.loaded-x.target>0?'+':''}{x.loaded-x.target}</td>}<td>{x.diff>0?'+':''}{x.diff}</td><td>{x.state==='conciliado'?(x.diff===0?'Conciliado':'Conciliado con el ajuste'):x.state==='faltan'?'Faltan '+(x.target-x.loaded):x.state==='excede'?'Excede en '+(x.loaded-x.target):'Cargado sin asignación'}</td>
     <td>{x.pending>0?x.pending+' jabas por cargar · no entregadas':'—'}</td>
     <td>{x.diff===0&&x.loaded===x.target?'—':<TouchInput label={'Motivo de la diferencia de '+x.order+' en '+r.trailer} className="min-h-11 w-44 rounded border p-1" value={reasons[x.id]??''} placeholder="Motivo obligatorio" onChange={v=>setReason(x.id,v)}/>}</td></tr>)}</tbody></table>}
   <p className="mt-1 text-xs">Los saldos pendientes no se marcan como entregados y los pedidos comerciales de origen no se modifican.</p>
   <p data-f2-unreconciled className="mt-1 text-xs"><b>Pendientes de conciliación: {r.unreconciled}</b> · {r.unjustified>0?'falta el motivo de '+r.unjustified+' diferencia(s); sin motivo no se puede preparar la autorización.':r.unreconciled>0?'todas con motivo: se puede preparar la autorización con diferencias justificadas.':'sin diferencias.'}</p>
   {r.blockers.length>0&&<><p className="mt-1 text-xs font-semibold">{server?'Condiciones que impiden autorizar o cerrar:':'Condiciones de bloqueo propuestas (por confirmar):'}</p><ul data-f2-blockers className="list-disc pl-5 text-xs">{r.blockers.map(b=><li key={b}>{b}</li>)}</ul></>}
   <div className="mt-1 flex flex-wrap items-center gap-2">
    {server?(server.authorizedAt(r.trailer)?<strong data-f2-exit-authorized={r.trailer} className="rounded bg-emerald-100 px-2 py-1 text-emerald-950">Salida autorizada · {server.authorizedAt(r.trailer)}</strong>:<button type="button" disabled={server.busy||!server.closedWithDriver(r.trailer)||r.openWeighings>0} onClick={()=>server.onAuthorize(r.trailer)} className="min-h-9 rounded border border-cyan-900 bg-cyan-800 px-2 text-sm font-semibold text-white disabled:border-zinc-400 disabled:bg-zinc-100 disabled:text-zinc-500">Autorizar salida de {r.trailer}</button>):<button type="button" disabled aria-disabled="true" title={REAL_ACTION_REASON} className="min-h-9 rounded border border-zinc-400 bg-zinc-100 px-2 text-sm font-semibold text-zinc-500">Autorizar salida</button>}
    {!server&&<button type="button" disabled={!r.canPrepare} onClick={()=>toggle(r.trailer)} className="min-h-9 rounded border border-cyan-800 bg-white px-2 text-sm font-semibold text-cyan-950 disabled:border-zinc-300 disabled:text-zinc-400">{preview.has(r.trailer)?'Ocultar simulación':'Preparar autorización (simulación)'}</button>}
    <span className="text-xs">{server?(!server.closedWithDriver(r.trailer)?'Requiere la carga cerrada en el servidor con chofer T2.':r.openWeighings>0?'Falta emitir el ticket de '+r.openWeighings+' pesada(s) cargada(s).':'El servidor verifica su habilitación.'):REAL_ACTION_REASON}</span>
   </div>
   {preview.has(r.trailer)&&r.canPrepare&&<p data-f2-departure-preview role="status" className="mt-1 rounded border-2 border-dashed border-cyan-800 bg-cyan-50 p-1 text-xs"><b>SIMULACIÓN · no se guarda.</b> Así se vería: «Salida de {r.trailer} autorizada por el Pesador sobre la carga {r.load}», con fecha y hora{r.unreconciled>0?' y '+r.unreconciled+' diferencia(s) justificada(s)':''}, y el camión pasaría a «En reparto» para el chofer T2. Sin efecto en el camión, el inventario ni las entregas.</p>}
  </article>)}
  <details data-f2-departure-questions className="mt-2 text-xs"><summary className="cursor-pointer font-semibold">Condiciones por confirmar con Roberto antes de habilitar la operación ({departureQuestions.length})</summary>
   <ol className="pl-5" style={{listStyle:"decimal"}}>{departureQuestions.map(q=><li key={q}>{q}</li>)}</ol>
   <p className="mt-1">Función propuesta: Pesador (<code>T2_PESADOR</code>), que ya existe en el control de acceso T2; no se crean roles nuevos. El chofer de reparto usaría la función <code>CHOFER</code>, ya admitida por el control de acceso. Falta confirmar el permiso exacto y su registro.</p>
  </details>
 </details>;
}
