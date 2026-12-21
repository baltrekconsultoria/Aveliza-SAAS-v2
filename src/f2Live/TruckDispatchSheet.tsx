import {useState} from 'react';
import {createPortal} from 'react-dom';
import './dispatchWorkspace.css';
import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';
import type {TicketDetail} from './DispatchLists';
import type {LoadClosure,ReturnRecord} from './operationRecords';
import {INTERNAL_NOTICE,deliveryGroups,pendingData,printDocument,productOf,sumOf,tareOf,type DeliverySlot,type DocCapture,type VehicleInfo} from './dispatchDocs';

const blank='__________';
const kg=(n:number)=>n.toFixed(2);
const button='min-h-9 rounded border border-cyan-800 bg-white px-2 text-sm font-semibold text-cyan-950';
const hour=(iso:string)=>{const d=new Date(iso);return Number.isNaN(d.getTime())?'—':d.toLocaleTimeString('es-PE',{hour:'2-digit',minute:'2-digit',hour12:false});};
export type TruckSheetContext={
 /** Delivery slot of a weighing inside its truck (position and order reference), when the board knows it. */
 slot:(c:EvaluationCapture)=>DeliverySlot|null;
 /** Vehicle and driver of a truck. Today from the T1 route / fleet master; the T2 masters can replace it. */
 vehicle:(trailer:string)=>VehicleInfo;
 detail?:(c:EvaluationCapture)=>TicketDetail;
};

/** Printable load sheet of one truck, derived from its weighings, its load closure and its returns. Nothing is stored. */
export function TruckDispatchSheet({day,trailer,captures,annulled,load,returns,context}:{day:string;trailer:string;captures:readonly EvaluationCapture[];annulled:ReadonlySet<string>;load?:LoadClosure;returns:readonly ReturnRecord[];context:TruckSheetContext}){
 const own=(load?captures.filter(c=>load.captureIds.includes(c.id)):captures.filter(c=>c.trailer===trailer)) as DocCapture[],valid=own.filter(c=>!annulled.has(c.id));
 const info=(c:EvaluationCapture)=>context.detail?.(c)??{},vehicle=context.vehicle(trailer);
 const groups=deliveryGroups(valid,context.slot),pending=pendingData(valid,info,vehicle);
 const back=returns.filter(r=>valid.some(c=>c.id===r.captureId));
 const byKey=(key:(c:DocCapture)=>string)=>{const out=new Map<string,DocCapture[]>();valid.forEach(c=>out.set(key(c),[...(out.get(key(c))??[]),c]));return [...out];};
 const plate=vehicle.plate||[...new Set(valid.map(c=>info(c).plate).filter(Boolean))].join(', ')||null,driver=vehicle.driver||[...new Set(valid.map(c=>info(c).driver).filter(Boolean))].join(', ')||null;
 const times=valid.map(c=>c.capturedAt).sort();
 return <article data-f2-truck-sheet aria-label={'Hoja de despacho '+trailer} className="f2-light bg-white p-3 font-mono text-[11px] leading-tight text-black">
  <p className="text-center text-sm font-bold">AVELIZA · HOJA DE DESPACHO POR CAMIÓN</p>
  <p data-f2-internal-notice className="border border-black text-center text-[10px] font-bold uppercase">{INTERNAL_NOTICE}</p>
  <p>Jornada {day} · Camión/tráiler: <b>{trailer}</b> · Placa: {plate??blank} · Chofer: {driver??blank}</p>
  <p>{load?'Carga '+load.code+' cerrada '+hour(load.at)+' · pendiente de confirmación por el Supervisor Logístico':'Carga abierta · vista previa sin cerrar'}</p>
  <p>Pesaje: {times.length?hour(times[0])+' a '+hour(times[times.length-1]):blank} · Llegada: {blank} · Salida: {blank}</p>
  {groups.map((g,i)=>{const bruto=sumOf(g.items,c=>c.gross),tare=sumOf(g.items,tareOf),net=sumOf(g.items,c=>c.net);return <section key={g.customer} data-f2-delivery={g.position??'sin-orden'} className="mt-2 border-t border-black">
   <p className="font-bold">{g.position?g.position+'ª entrega':'Entrega sin orden'} · {g.customer}{g.orders.length>0&&' · Pedido '+g.orders.join(', ')}</p>
   <table className="w-full text-right"><thead><tr><th className="text-left">Producto</th><th>Envase</th><th>Jabas</th><th>Aves</th><th>Bruto</th><th>Tara</th><th>Neto</th></tr></thead><tbody>{g.items.map(c=><tr key={c.id}><td className="text-left">{productOf(c)}{c.bird?' · '+c.bird:''}</td><td>{c.crate}</td><td>{c.crates}</td><td>{c.units??'—'}</td><td>{kg(c.gross)}</td><td>{kg(tareOf(c))}</td><td>{kg(c.net)}</td></tr>)}</tbody>
   <tfoot><tr className="font-bold"><td className="text-left" colSpan={2}>Subtotal {i+1}</td><td>{sumOf(g.items,c=>c.crates)}</td><td>{sumOf(g.items,c=>c.units??0)||'—'}</td><td>{kg(bruto)}</td><td>{kg(tare)}</td><td>{kg(net)}</td></tr></tfoot></table>
  </section>;})}
  {!groups.length&&<p className="mt-2 border-t border-black">Sin pesadas válidas en este camión.</p>}
  <section className="mt-2 border-t border-black"><p className="font-bold">Resumen por producto</p>{byKey(productOf).map(([name,items])=><p key={name}>{name}: {sumOf(items,c=>c.crates)} jabas · neto {kg(sumOf(items,c=>c.net))} kg</p>)}</section>
  <section className="mt-1 border-t border-black"><p className="font-bold">Resumen por tipo de jaba</p>{byKey(c=>c.crate).map(([name,items])=><p key={name}>{name}: {sumOf(items,c=>c.crates)} · tara {kg(sumOf(items,tareOf))} kg</p>)}</section>
  <p className="mt-1 border-t border-black font-bold">Total camión: {groups.length} cliente(s) · {sumOf(valid,c=>c.crates)} jabas · bruto {kg(sumOf(valid,c=>c.gross))} · tara {kg(sumOf(valid,tareOf))} · neto {kg(sumOf(valid,c=>c.net))} kg · aves {sumOf(valid,c=>c.units??0)||'sin registrar'}</p>
  {own.length>valid.length&&<p>Pesadas anuladas o repesadas: {own.filter(c=>annulled.has(c.id)).map(c=>kg(c.gross)+' kg').join(', ')}</p>}
  {back.map(r=><p key={r.id}>Devolución de {r.customer}: {r.crates} jabas · neto {kg(r.net)} kg · {r.reason}</p>)}
  {pending.length>0&&<p data-f2-pending className="mt-1 border-t border-black">Datos pendientes de registrar: {pending.join(', ')}.</p>}
  <div className="mt-8 grid grid-cols-3 gap-4 text-center"><p className="border-t border-black">Despachador</p><p className="border-t border-black">Chofer</p><p className="border-t border-black">Supervisor Logístico (autorización de salida pendiente)</p></div>
 </article>;
}

/** Shows or prints the sheet of one truck. The print copy is a sibling of the body so the rest of the page is hidden while printing. */
export function TruckSheetPanel(p:{day:string;trailer:string;captures:readonly EvaluationCapture[];annulled:ReadonlySet<string>;load?:LoadClosure;returns:readonly ReturnRecord[];context:TruckSheetContext}){
 const [open,setOpen]=useState(false);
 return <span className="inline-flex flex-wrap items-center gap-2">
  <button type="button" className={button} aria-expanded={open} onClick={()=>setOpen(x=>!x)}>{open?'Ocultar hoja de despacho de ':'Ver hoja de despacho de '}{p.trailer}</button>
  {open&&<><button type="button" className={button} onClick={()=>printDocument('camion:'+p.trailer)}>Imprimir hoja de {p.trailer}</button><span className="basis-full"><TruckDispatchSheet {...p}/></span>{createPortal(<div data-f2-print={'camion:'+p.trailer} data-f2-print-wide><TruckDispatchSheet {...p}/></div>,document.body)}</>}
 </span>;
}
