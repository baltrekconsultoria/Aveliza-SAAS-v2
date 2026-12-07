import type {DispatchBoardOrder} from './warehouseT2DispatchBoardModel';
import type {BoardLine} from './warehouseT2BoardLedger';
import type {PartialAllocation} from './warehouseT2PartialDispatchModel';
import {qaNumericTouchConfirmClass,WarehouseT2QaNumericTouchPad} from './WarehouseT2QaNumericTouchPad';

const boardButtonClass='inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border border-zinc-500 bg-zinc-100 px-3 text-xs font-semibold text-zinc-950 outline-none hover:border-cyan-700 hover:bg-zinc-200 focus-visible:ring-2 focus-visible:ring-cyan-700 disabled:cursor-not-allowed disabled:opacity-45';
const fieldClass='min-h-11 rounded-md border border-zinc-500 bg-white px-2 text-sm text-zinc-950 outline-none focus-visible:ring-2 focus-visible:ring-cyan-700';
const panelClass='mt-3 space-y-2 rounded-lg border border-cyan-700 bg-cyan-50 p-2 text-zinc-950 sm:p-3';

/** Original NET-08 reduction editor, with an explicit session-only adjustment mode. */
export function WarehouseT2BoardReduction({allocation,order,truckCode,line,pending,amount,error,onAmount,onReduce,onRemove,onCancel,sessionEvaluation=false,reason='',onReason}:{
 allocation:Pick<PartialAllocation,'id'|'quantity'>;order:Pick<DispatchBoardOrder,'code'|'customer'>;truckCode:string;line:Pick<BoardLine,'supplier'|'product'|'unit'>;pending:number|null;amount:string;error:string;onAmount:(amount:string)=>void;onReduce:()=>void;onRemove:()=>void;onCancel:()=>void;sessionEvaluation?:boolean;reason?:string;onReason?:(value:string)=>void;
}){
 return <form aria-label={sessionEvaluation?'Ajustar asignación de sesión':'Ajustar asignación parcial'} data-allocation-id={allocation.id} className={panelClass} noValidate onSubmit={event=>{event.preventDefault();onReduce();}} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();onCancel();}}}>
  <h5 className="text-sm font-bold text-cyan-900">Ajustar asignación parcial · {truckCode}</h5>
  {sessionEvaluation&&<p className="text-xs">Cambio de evaluación en memoria; no modifica pedidos ni acredita disponibilidad.</p>}
  <p className="text-sm font-semibold">{order.code} · {order.customer}</p><p className="text-xs font-semibold">{line.supplier} · {line.product}</p>
  <p className="text-xs text-zinc-700">En este camión {allocation.quantity} {line.unit} · Pendiente {pending===null?'no disponible':`${pending} ${line.unit}`}</p>
  <label className="flex w-fit flex-col gap-1 text-xs font-semibold">{line.unit==='aves'?'Aves':'Jabas'} que quedan en este camión<input autoFocus aria-label={sessionEvaluation?'Nueva cantidad de jabas':`Reducir ${allocation.id}`} aria-invalid={!!error} type="number" inputMode="none" min="1" max={sessionEvaluation?undefined:allocation.quantity-1} step="1" className={`${fieldClass} w-28`} value={amount} onChange={event=>onAmount(event.target.value)}/></label>
  {sessionEvaluation&&<label className="block text-xs font-semibold">Motivo del ajuste o retiro<input aria-label="Motivo de ajuste o retiro" className={`${fieldClass} block w-full`} maxLength={200} value={reason} onChange={event=>onReason?.(event.target.value)}/></label>}
  {error&&<p role="alert" className="text-xs font-semibold text-amber-900">{error}</p>}
  <WarehouseT2QaNumericTouchPad resetKey={allocation.id} label={sessionEvaluation?'Teclado para ajustar jabas':'Teclado táctil · '+line.unit+' que quedan'} draft={amount} onDraft={onAmount}><div className="flex flex-wrap gap-2"><button type="submit" className={qaNumericTouchConfirmClass} disabled={!sessionEvaluation&&allocation.quantity===1}>{sessionEvaluation?'Confirmar ajuste':'Reducir'}</button><button type="button" className={boardButtonClass} onClick={onCancel}>Cancelar ajuste</button></div></WarehouseT2QaNumericTouchPad>
  <button type="button" className={boardButtonClass} onClick={onRemove}>Retirar</button>
 </form>;
}
