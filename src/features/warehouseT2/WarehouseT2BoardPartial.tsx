import { displayEquivalentCrates, type DispatchBoardOrder } from './warehouseT2DispatchBoardModel';
import { boardInputBirds, type BoardInputUnit, type BoardLine } from './warehouseT2BoardLedger';
import type { PartialAllocation } from './warehouseT2PartialDispatchModel';

import { qaNumericTouchConfirmClass, WarehouseT2QaNumericTouchPad } from "./WarehouseT2QaNumericTouchPad";

export const boardButtonClass = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border border-zinc-500 bg-zinc-100 px-3 text-xs font-semibold text-zinc-950 outline-none hover:border-cyan-700 hover:bg-zinc-200 focus-visible:ring-2 focus-visible:ring-cyan-700 disabled:cursor-not-allowed disabled:opacity-45';
const fieldClass = 'min-h-11 rounded-md border border-zinc-500 bg-white px-2 text-sm text-zinc-950 outline-none focus-visible:ring-2 focus-visible:ring-cyan-700';
const panelClass = 'mt-3 space-y-2 rounded-lg border border-cyan-700 bg-cyan-50 p-2 text-zinc-950 sm:p-3';


export function WarehouseT2BoardPartial({ order, line, pending, limit, amount, error, unit, choices, hasDraft, onChooseLine, onUnit, onAmount, onConfirm, onCancel }: {
  order: DispatchBoardOrder;
  line: BoardLine;
  pending: number;
  limit: number;
  amount: string;
  error: string;
  unit: BoardInputUnit;
  hasDraft: boolean;
  choices?: readonly { line: BoardLine; pending: number }[];
  onChooseLine: (index: number) => void;
  onUnit: (unit: BoardInputUnit) => void;
  onAmount: (amount: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const birds = boardInputBirds(line, unit, Number(amount));
  const valid = birds !== null && birds <= limit;
  return <form aria-label="Confirmar asignación al camión" className={panelClass} noValidate
    onSubmit={event => { event.preventDefault(); onConfirm(); }}
    onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); onCancel(); } }}>
    <h5 className="text-sm font-bold text-cyan-900">Asignación parcial</h5>
    <p className="text-sm font-semibold">{order.code} · {order.customer}</p>
    <p className="text-xs font-semibold">{line.supplier} · {line.product}</p>
    <p className="text-xs text-zinc-700">Pendiente {pending} aves · Máximo para este camión {limit} aves</p>
    {choices && choices.length > 1 && <label className="flex flex-col gap-1 text-xs font-semibold">Línea a asignar
      <select aria-label="Línea a asignar" className={`${fieldClass} w-full`} value={choices.findIndex(choice => choice.line === line)} disabled={hasDraft}
        onChange={event => onChooseLine(Number(event.target.value))}>
        {choices.map((choice, index) => <option key={`${choice.line.orderId}-${choice.line.lineId}`} value={index}>
          {choice.line.supplier} · {choice.line.product} · {choice.pending} aves
        </option>)}
      </select>
    </label>}
    {limit > 0 ? <div className="flex flex-wrap items-end gap-2">
      {boardInputBirds(line, 'jabas', 1) !== null && <label className="flex max-w-full flex-col gap-1 text-xs font-semibold">Unidad
        <select aria-label="Unidad de asignación" className={fieldClass} value={unit} disabled={hasDraft} onChange={event => onUnit(event.target.value as BoardInputUnit)}>
          <option value="aves">Aves</option>
          <option value="jabas">Jabas enteras (QA)</option>
        </select>
      </label>}
      <label className="flex max-w-full flex-col gap-1 text-xs font-semibold">Cantidad de {unit}
        <input autoFocus aria-label={`Cantidad de ${unit} a confirmar`} aria-invalid={!!error} type="number" inputMode="none" min="1" max={unit === 'aves' ? limit : undefined} step="1" required
          className={`${fieldClass} w-28 max-w-full`} value={amount} onChange={event => onAmount(event.target.value)} />
      </label>
      {valid && order.birdsPerCrate && <span className="pb-3 text-xs text-zinc-700">{displayEquivalentCrates(birds / order.birdsPerCrate)} jabas eq. a cargar</span>}
    </div> : <p role="status" className="text-xs font-semibold text-amber-900">{order.birdsPerCrate ? 'Sin capacidad disponible para esta línea.' : 'Falta el dato aves/jaba de esta línea.'}</p>}
    {hasDraft && (choices || boardInputBirds(line, 'jabas', 1) !== null) && <p className="text-xs font-semibold text-zinc-700">Confirme, limpie o cancele antes de cambiar de línea o unidad.</p>}
    {error && <p role="alert" className="text-xs font-semibold text-amber-900">{error}</p>}
    {limit > 0 ? <WarehouseT2QaNumericTouchPad label={`Teclado táctil · cantidad en ${unit}`} draft={amount} onDraft={onAmount}>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={qaNumericTouchConfirmClass}>Confirmar asignación</button>
        <button type="button" className={boardButtonClass} onClick={onCancel}>Cancelar asignación</button>
      </div>
    </WarehouseT2QaNumericTouchPad> : <div className="flex flex-wrap gap-2">
      <button type="submit" className={qaNumericTouchConfirmClass} disabled>Confirmar asignación</button>
      <button autoFocus type="button" className={boardButtonClass} onClick={onCancel}>Cancelar asignación</button>
    </div>}
  </form>;
}

export function WarehouseT2BoardReduction({ allocation, order, line, pending, amount, error, onAmount, onReduce, onRemove, onCancel }: {
  allocation: PartialAllocation;
  order: DispatchBoardOrder;
  line: BoardLine;
  pending: number;
  amount: string;
  error: string;
  onAmount: (amount: string) => void;
  onReduce: () => void;
  onRemove: () => void;
  onCancel: () => void;
}) {
  return <form aria-label="Ajustar asignación parcial" data-allocation-id={allocation.id} className={panelClass} noValidate
    onSubmit={event => { event.preventDefault(); onReduce(); }}
    onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); onCancel(); } }}>
    <h5 className="text-sm font-bold text-cyan-900">Ajustar asignación parcial</h5>
    <p className="text-sm font-semibold">{order.code} · {order.customer}</p>
    <p className="text-xs font-semibold">{line.supplier} · {line.product}</p>
    <p className="text-xs text-zinc-700">En este camión {allocation.quantity} aves · Pendiente {pending} aves</p>
    <label className="flex w-fit flex-col gap-1 text-xs font-semibold">Aves que quedan en este camión
      <input autoFocus aria-label={`Reducir ${allocation.id}`} aria-invalid={!!error} type="number" inputMode="none" min="1" max={allocation.quantity - 1} step="1"
        className={`${fieldClass} w-28`} value={amount} onChange={event => onAmount(event.target.value)} />
    </label>
    {error && <p role="alert" className="text-xs font-semibold text-amber-900">{error}</p>}
    <WarehouseT2QaNumericTouchPad label="Teclado táctil · aves que quedan" draft={amount} onDraft={onAmount}>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={qaNumericTouchConfirmClass} disabled={allocation.quantity === 1}>Reducir</button>
        <button type="button" className={boardButtonClass} onClick={onCancel}>Cancelar ajuste</button>
      </div>
    </WarehouseT2QaNumericTouchPad>
    <button type="button" className={boardButtonClass} onClick={onRemove}>Retirar</button>
  </form>;
}
