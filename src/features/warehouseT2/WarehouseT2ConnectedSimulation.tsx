import type {ScaleReading} from './types';

export type EvaluationAssignment={id:string;orderId:string;lineId:string;label:string;trailer:string;crates:number;crate:string};
export type EvaluationCapture={id:string;assignmentId:string;orderId:string;lineId:string;assignmentLabel:string;trailer:string;crate:string;crates:number;tarePerCrate:number;gross:number;net:number;scaleId:string;capturedAt:string;source:'simulator';incidence?:boolean};
export type ConnectedSimulation={assignments:readonly EvaluationAssignment[];captures:readonly EvaluationCapture[];readings:readonly ScaleReading[];capture:(assignmentId:string,reading:ScaleReading,crates:number,tare:number)=>string|null;allowDiscrepancy?:boolean;selectedAssignmentId?:string|null;onSelectAssignment?:(id:string|null)=>void};
/** Uses the original HMI ticket band layout without introducing QA destinations. */
export function WarehouseT2ConnectedTickets({model}:{model:ConnectedSimulation}){
 const ids=[...new Set(model.captures.map(c=>c.assignmentId))];
 return <section aria-label="Tickets simulados de evaluación" className="hmi-ticket-band flex shrink-0 flex-col gap-2">
  <div className="hmi-ticket-positions min-w-0 overflow-x-auto pb-1"><div className="hmi-ticket-grid grid min-w-[1100px] grid-cols-7 gap-1.5 xl:min-w-0">
   {Array.from({length:7},(_,i)=>{const id=ids[i],items=model.captures.filter(c=>c.assignmentId===id),first=items[0];return <article key={id??i} className="hmi-ticket-card flex min-h-[236px] flex-col rounded-sm border border-slate-600 bg-slate-900">
    <header className="border-b border-slate-600 bg-slate-800 px-1.5 py-1.5"><p className="text-[10px] font-extrabold uppercase text-slate-200">Ticket {i+1} · simulado</p></header>
    <div className="hmi-ticket-body flex flex-1 flex-col p-1.5 text-xs text-slate-100">{first?<><b>{first.assignmentLabel}</b><span>Tráiler: {first.trailer} · ingresado</span><span>Pesadas: {items.length}</span>{items.some(item=>item.incidence)&&<strong role="status">Incidencia de evaluación: pesada supera asignación; requiere revisión.</strong>}<span>Jabas: {items.reduce((n,c)=>n+c.crates,0)}</span><span>Bruto: {items.reduce((n,c)=>n+c.gross,0).toFixed(2)} kg simulados</span><span>Tara: {items.reduce((n,c)=>n+c.tarePerCrate*c.crates,0).toFixed(2)} kg simulados</span><span>Neto: {items.reduce((n,c)=>n+c.net,0).toFixed(2)} kg simulados</span></>:<span>Sin capturas simuladas</span>}</div>
   </article>})}
  </div></div>{ids.length>7&&<p className="text-xs text-zinc-900">Hay {ids.length-7} tickets adicionales; consulte su asignación en el panel de evaluación.</p>}
 </section>;
}
