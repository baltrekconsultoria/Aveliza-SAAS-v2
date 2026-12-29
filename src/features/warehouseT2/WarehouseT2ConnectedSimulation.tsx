import {useEffect,useState} from 'react';
import type {ScaleReading} from './types';
import {evaluationWeighingProgress,type EvaluationProjection} from './evaluationWeighingProgress';

export type EvaluationAssignment={id:string;orderId:string;lineId:string;label:string;customer?:string;trailer:string;crates:number;crate:string};
export type EvaluationCapture={id:string;assignmentId:string;orderId:string;lineId:string;assignmentLabel:string;customer?:string;trailer:string;crate:string;crates:number;tarePerCrate:number;gross:number;net:number;scaleId:string;capturedAt:string;source:'simulator'|'hardware'|'manual';/** PES-F2: motivo del peso digitado, autor, torre opcional y corrección de densidad. */manual?:{reason:string};capturedBy?:string;tower?:number;birdSuggested?:string;birdReason?:string;physical?:{stability:'not_verified';operatorConfirmed:true;readingAt:string;samples:number;spreadKg:number};incidence?:boolean;originId?:string;originLabel?:string};
export type ConnectedSimulation={assignments:readonly EvaluationAssignment[];captures:readonly EvaluationCapture[];readings:readonly ScaleReading[];capture:(assignmentId:string,reading:ScaleReading,crates:number,tare:number)=>string|null;allowDiscrepancy?:boolean;selectedAssignmentId?:string|null;onSelectAssignment?:(id:string|null)=>void;progress?:EvaluationProjection};
const sourceNames={hardware:'físicos',simulator:'simulados',manual:'manuales'} as const;
export const kgSourceLabel=(items:readonly Pick<EvaluationCapture,'source'>[])=>{
 const found=(['hardware','simulator','manual'] as const).filter(s=>items.some(c=>c.source===s));
 if(found.length<2)return found[0]==='hardware'?'kg físicos (evaluación)':found[0]==='manual'?'kg manuales (digitados)':'kg simulados';
 const names=found.map(s=>sourceNames[s]);return 'kg MIXTOS: '+names.slice(0,-1).join(', ')+' y '+names.at(-1);
};
/** Uses the original HMI ticket band layout without introducing QA destinations. */
export function WarehouseT2ConnectedTickets({model}:{model:ConnectedSimulation}){
 const [page,setPage]=useState(0);
 const ids=[...new Set([...model.assignments.map(a=>a.id),...model.captures.map(c=>c.assignmentId)])];
 const maxPage=Math.max(0,Math.ceil(ids.length/7)-1),visiblePage=Math.min(page,maxPage);
 const selectedIndex=ids.indexOf(model.selectedAssignmentId??'');
 const projection=model.progress??evaluationWeighingProgress(model.assignments,model.captures);
 useEffect(()=>{if(selectedIndex>=0)setPage(Math.floor(selectedIndex/7));},[model.selectedAssignmentId]);
 return <section aria-label="Tickets simulados de evaluación" className="hmi-connected-tickets hmi-ticket-band flex shrink-0 flex-col gap-2">
  {ids.length>7&&<div className="flex items-center gap-2 text-xs text-zinc-900"><button type="button" className="rounded border px-2 py-1" disabled={visiblePage===0} onClick={()=>setPage(visiblePage-1)}>Listas anteriores</button><span>Página {visiblePage+1} de {maxPage+1}</span><button type="button" className="rounded border px-2 py-1" disabled={visiblePage===maxPage} onClick={()=>setPage(visiblePage+1)}>Listas siguientes</button></div>}
  <div className="hmi-ticket-positions min-w-0 overflow-x-auto pb-1"><div className="hmi-ticket-grid grid min-w-[1100px] grid-cols-7 gap-1.5 xl:min-w-0">
   {Array.from({length:7},(_,i)=>{const id=ids[visiblePage*7+i],assignment=model.assignments.find(a=>a.id===id),items=model.captures.filter(c=>c.assignmentId===id),first=items[0],total=items.reduce((n,c)=>n+c.crates,0),progress=assignment?projection.byAssignment.get(assignment.id):undefined,needsReview=items.length>0&&(!assignment||progress?.status==='Revisión necesaria');return <article key={id??'empty-'+i} className="hmi-ticket-card flex min-h-[236px] flex-col rounded-sm border border-slate-600 bg-slate-900">
    <header className="border-b border-slate-600 bg-slate-800 px-1.5 py-1.5"><p className="text-[10px] font-extrabold uppercase text-slate-200">Lista {visiblePage*7+i+1} · evaluación</p></header>
    <div className="hmi-ticket-body flex flex-1 flex-col p-1.5 text-xs text-slate-100">{assignment||first?<>{assignment&&model.onSelectAssignment&&<button type="button" className="min-h-11 rounded border border-cyan-700 bg-white px-1 text-left font-bold text-cyan-950" aria-pressed={model.selectedAssignmentId===id} onClick={()=>model.onSelectAssignment?.(id??null)}>Seleccionar {assignment.customer??'cliente no informado'}</button>}{!assignment&&<span>Cliente: {first?.customer??'no informado'}</span>}<b>{assignment?.label??first?.assignmentLabel}</b>{!assignment&&<strong>Asignación ya no disponible; se conserva la lectura.</strong>}<span>Tráiler: {assignment?.trailer??first?.trailer} · ingresado</span>{assignment&&<span>Programadas: {assignment.crates} jabas</span>}{items.length>0?<><span>Jabas registradas: {assignment?(progress?.weighed??"no disponible"):(Number.isSafeInteger(total)?total:"no disponible")}</span><span>Neto: {items.reduce((n,c)=>n+c.net,0).toFixed(2)} {kgSourceLabel(items)}</span></>:<span>Sin capturas simuladas</span>}{assignment&&progress&&<><span>Estado: {progress.status}</span><span>Pendiente de pesar: {progress.pending??"revisión necesaria"} jabas</span><details><summary>Referencias de evaluación</summary><span>Asignación: {assignment.id}</span>{items.map(item=><p key={item.id}>Captura: {item.id} · {item.capturedAt}</p>)}</details></>}{((assignment&&progress?.status==='Revisión necesaria')||(!assignment&&items.length>0))&&<strong role="status">Incidencia de evaluación; requiere revisión. Las lecturas originales se conservan; conciliación pendiente.</strong>}{items.length>0&&<><span>Pesadas simuladas: {items.filter(c=>c.source==='simulator').length}</span>{items.some(c=>c.source==='manual')&&<strong>PESADAS MANUALES: {items.filter(c=>c.source==='manual').length}</strong>}{items.some(c=>c.source==='hardware')&&<strong>PESADAS FÍSICAS: {items.filter(c=>c.source==='hardware').length}</strong>}<span>Bruto: {items.reduce((n,c)=>n+c.gross,0).toFixed(2)} {kgSourceLabel(items)}</span><span>Tara: {items.reduce((n,c)=>n+c.tarePerCrate*c.crates,0).toFixed(2)} {kgSourceLabel(items)}</span></>}</>:<span>Sin capturas simuladas</span>}</div>
    {needsReview&&<p className="px-1.5 pb-1 text-xs text-amber-200">Totales de lecturas originales, no conciliados.</p>}
   </article>})}
  </div></div>
 </section>;
}
