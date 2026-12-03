import {useEffect,useState} from 'react';
import type {ScaleReading} from './types';

export type EvaluationAssignment={id:string;orderId:string;lineId:string;label:string;trailer:string;crates:number;crate:string};
export type EvaluationCapture={id:string;assignmentId:string;orderId:string;lineId:string;assignmentLabel:string;trailer:string;crate:string;crates:number;tarePerCrate:number;gross:number;net:number;scaleId:string;capturedAt:string;source:'simulator'};
export type ConnectedSimulation={assignments:readonly EvaluationAssignment[];captures:readonly EvaluationCapture[];readings:readonly ScaleReading[];capture:(assignmentId:string,reading:ScaleReading,crates:number,tare:number)=>string|null;selectedAssignmentId?:string|null;onSelectAssignment?:(id:string|null)=>void};
const control='min-h-9 rounded border border-cyan-800 bg-white px-2 text-sm text-zinc-950';

/** Separate evaluation adapter: commercial identities are real; only scale readings are simulated. */
export function WarehouseT2ConnectedSimulation({model}:{model:ConnectedSimulation}){
 const [localAssignmentId,setLocalAssignmentId]=useState(''),[crateDraft,setCrateDraft]=useState(''),[tareDraft,setTareDraft]=useState(''),[notice,setNotice]=useState('');
 const assignmentId=model.onSelectAssignment?(model.selectedAssignmentId??''):localAssignmentId;
 useEffect(()=>{setCrateDraft('');setTareDraft('');setNotice('');},[assignmentId]);
 const assignment=model.assignments.find(item=>item.id===assignmentId);
 const captures=model.captures.filter(item=>item.assignmentId===assignmentId);
 const net=captures.reduce((sum,item)=>sum+item.net,0),crates=captures.reduce((sum,item)=>sum+item.crates,0);
 function select(id:string){if(model.onSelectAssignment)model.onSelectAssignment(id||null);else setLocalAssignmentId(id);setCrateDraft('');setTareDraft('');setNotice('');}
 function submit(reading:ScaleReading){
  if(!/^\d+$/.test(crateDraft)||!/^\d+(?:[.,]\d+)?$/.test(tareDraft)){setNotice('Ingrese jabas enteras y tara simulada en kg.');return;}
  const reason=model.capture(assignmentId,reading,Number(crateDraft),Number(tareDraft.replace(',','.')));
  setNotice(reason??'Captura simulada agregada al ticket de evaluación en memoria.');
 }
 return <section aria-label="Pesaje simulado de evaluación" className="rounded border border-cyan-700 bg-white p-2 text-xs text-zinc-950">
  <h3 className="font-bold">Ticket de evaluación · balanza simulada</h3>
  <p>Solo sesión; no registra pesadas, movimientos ni stock reales. Ingrese la tara para esta simulación.</p>
  <label className="block">Asignación<select aria-label="Asignación para pesaje simulado" className={control+' block w-full'} value={assignmentId} onChange={e=>select(e.target.value)}><option value="">Seleccione asignación</option>{model.assignments.map(a=><option key={a.id} value={a.id}>{a.label} · {a.trailer} · {a.crates} jabas</option>)}</select></label>
  {assignment&&<><p>Jaba referencial {assignment.crate} · asignación {assignment.crates} jabas</p><div className="flex flex-wrap gap-2"><label>Jabas a pesar<input aria-label="Jabas para pesaje simulado" className={control+' block w-24'} inputMode="numeric" value={crateDraft} onChange={e=>setCrateDraft(e.target.value)}/></label><label>Tara simulada kg/jaba<input aria-label="Tara simulada por jaba" className={control+' block w-24'} inputMode="decimal" value={tareDraft} onChange={e=>setTareDraft(e.target.value)}/></label></div>
   <div className="mt-1 flex flex-wrap gap-1">{model.readings.filter(r=>r.source==='simulator').map(r=><button key={r.scaleId} type="button" className={control} disabled={!r.online||!r.stable} onClick={()=>submit(r)}>Capturar {r.scaleId} · {r.weightKg.toFixed(1)} kg simulados</button>)}</div>
   {model.readings.length===0&&<p>Active las lecturas simuladas para capturar.</p>}
   <p className="mt-1 font-bold">Ticket en memoria: {captures.length} pesada(s) · {crates} jabas · {net.toFixed(2)} kg netos simulados</p>
   {captures.map(c=><p key={c.id}>{c.scaleId} · bruto {c.gross.toFixed(2)} kg · tara {(c.tarePerCrate*c.crates).toFixed(2)} kg · neto {c.net.toFixed(2)} kg · {c.crates} jabas</p>)}
  </>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}

/** Uses the original HMI ticket band layout without introducing QA destinations. */
export function WarehouseT2ConnectedTickets({model}:{model:ConnectedSimulation}){
 const ids=[...new Set(model.captures.map(c=>c.assignmentId))];
 return <section aria-label="Tickets simulados de evaluación" className="hmi-ticket-band flex shrink-0 flex-col gap-2">
  <div className="hmi-ticket-positions min-w-0 overflow-x-auto pb-1"><div className="hmi-ticket-grid grid min-w-[1100px] grid-cols-7 gap-1.5 xl:min-w-0">
   {Array.from({length:7},(_,i)=>{const id=ids[i],items=model.captures.filter(c=>c.assignmentId===id),first=items[0];return <article key={id??i} className="hmi-ticket-card flex min-h-[236px] flex-col rounded-sm border border-slate-600 bg-slate-900">
    <header className="border-b border-slate-600 bg-slate-800 px-1.5 py-1.5"><p className="text-[10px] font-extrabold uppercase text-slate-200">Ticket {i+1} · simulado</p></header>
    <div className="hmi-ticket-body flex flex-1 flex-col p-1.5 text-xs text-slate-100">{first?<><b>{first.assignmentLabel}</b><span>Tráiler: {first.trailer} · ingresado</span><span>Pesadas: {items.length}</span><span>Jabas: {items.reduce((n,c)=>n+c.crates,0)}</span><span>Neto: {items.reduce((n,c)=>n+c.net,0).toFixed(2)} kg simulados</span></>:<span>Sin capturas simuladas</span>}</div>
   </article>})}
  </div></div>{ids.length>7&&<p className="text-xs text-zinc-900">Hay {ids.length-7} tickets adicionales; consulte su asignación en el panel de evaluación.</p>}
 </section>;
}
