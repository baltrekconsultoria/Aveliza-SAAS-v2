import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import type { Dispatch, SetStateAction, KeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { ArrowDown, ArrowUp, ClipboardPenLine, GripVertical, Info, RotateCcw } from "lucide-react";
import { INITIAL_DISPATCH_SHEET_LINES, INITIAL_DISPATCH_SHEET_SUPPLIERS, INITIAL_DISPATCH_SHEET_ZONES, cloneDispatchSheetLines, dispatchSheetAccumulatedDelta, dispatchSheetDelta, dispatchSheetSupplierTotal, dispatchSheetTotal, dispatchSheetZoneTotal, hasDispatchSheetWarning, initialDispatchQaRowOrder, initialDispatchQaZoneOrder, isDispatchSheetInteger, moveDispatchQaItem, moveDispatchQaItemToDropPosition, moveDispatchQaRowToDropPosition, orderDispatchSheetLinesByRowsForQa, updateDispatchSheetDistribution, type DispatchQaDropPosition, type DispatchSheetLine, type DispatchSheetSubcolumn } from "./warehouseT2DispatchSheetModel";

import { qaNumericTouchConfirmClass, WarehouseT2QaNumericTouchPad } from "./WarehouseT2QaNumericTouchPad";

export type DispatchSheetSession = {
  lines: DispatchSheetLine[]; setLines: Dispatch<SetStateAction<DispatchSheetLine[]>>;
  zoneOrder: string[]; setZoneOrder: Dispatch<SetStateAction<string[]>>;
  rowOrder: Record<string, string[]>; setRowOrder: Dispatch<SetStateAction<Record<string, string[]>>>;
};
type ActiveCell = { lineId: string; supplierId: string; subcolumn: DispatchSheetSubcolumn };
type DragState = { kind: "zone"; id: string; targetId?: string; position?: DispatchQaDropPosition; pointerId: number } | { kind: "row"; id: string; zoneId: string; targetId?: string; position?: DispatchQaDropPosition; pointerId: number };
const zoneColors = (id: string) => {
  if (id === "zone-center") return { header: "bg-emerald-200", row: "bg-emerald-50" };
  if (id === "zone-north") return { header: "bg-blue-200", row: "bg-blue-50" };
  const palette = [{ header: "bg-violet-200", row: "bg-violet-50" }, { header: "bg-rose-200", row: "bg-rose-50" }, { header: "bg-teal-200", row: "bg-teal-50" }];
  return palette[Array.from(id).reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0) % palette.length];
};
const formatDelta = (value: number) => value > 0 ? `+${value}` : String(value);
const controlClass = "inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded border border-slate-400 bg-white px-2 text-[11px] font-extrabold text-slate-800 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-cyan-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-500 disabled:opacity-100";
const dragHandleClass = "inline-flex min-h-11 min-w-11 touch-none shrink-0 items-center justify-center rounded border border-cyan-700 bg-cyan-50 text-cyan-950 outline-none hover:bg-cyan-100 focus-visible:ring-2 focus-visible:ring-cyan-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-500";

export function WarehouseT2DispatchSheet({ session }: { session?: DispatchSheetSession } = {}) {
  const [localLines, setLocalLines] = useState<DispatchSheetLine[]>(() => cloneDispatchSheetLines(INITIAL_DISPATCH_SHEET_LINES));
  const [localZoneOrder, setLocalZoneOrder] = useState<string[]>(initialDispatchQaZoneOrder);
  const [localRowOrder, setLocalRowOrder] = useState<Record<string, string[]>>(initialDispatchQaRowOrder);
  const { lines, setLines, zoneOrder, setZoneOrder, rowOrder, setRowOrder } = session ?? { lines: localLines, setLines: setLocalLines, zoneOrder: localZoneOrder, setZoneOrder: setLocalZoneOrder, rowOrder: localRowOrder, setRowOrder: setLocalRowOrder };
  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null);
  const [draft, setDraft] = useState("");
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<string | null>(null);
  const sheetId = useId();
  const [wide, setWide] = useState(() => window.matchMedia?.('(min-width: 80rem)').matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.('(min-width: 80rem)');
    if (!media) return;
    const onChange = () => setWide(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  const zones = zoneOrder.map((id) => INITIAL_DISPATCH_SHEET_ZONES.find((zone) => zone.id === id)).filter((zone): zone is (typeof INITIAL_DISPATCH_SHEET_ZONES)[number] => Boolean(zone));
  const orderedLines = useMemo(() => orderDispatchSheetLinesByRowsForQa(lines, zoneOrder, rowOrder), [lines, zoneOrder, rowOrder]);
  const cells = orderedLines.flatMap((line) => INITIAL_DISPATCH_SHEET_SUPPLIERS.flatMap((supplier) => (["M", "H"] as const).map((subcolumn) => ({ lineId: line.id, supplierId: supplier.id, subcolumn }))));

  const editLabel = (line: DispatchSheetLine, supplierId: string, subcolumn: DispatchSheetSubcolumn) =>
    `Cantidad ${subcolumn} de ${INITIAL_DISPATCH_SHEET_SUPPLIERS.find(supplier => supplier.id === supplierId)!.label} para ${line.orderReference}`;
  const cellId = ({ lineId, supplierId, subcolumn }: ActiveCell) => `${sheetId}-${lineId}-${supplierId}-${subcolumn}`;
  useEffect(() => {
    const input = inputRef.current;
    if (activeCell && input) {
      input.focus({ preventScroll: true });
      input.select();
      input.scrollIntoView?.({ block: 'center', inline: 'nearest' });
    } else if (returnFocus.current) {
      const button = document.getElementById(returnFocus.current);
      button?.focus({ preventScroll: true });
      button?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      returnFocus.current = null;
    }
  }, [activeCell, wide]);
  const beginEdit = (line: DispatchSheetLine, supplierId: string, subcolumn: DispatchSheetSubcolumn) => {
    setActiveCell({ lineId: line.id, supplierId, subcolumn });
    setDraft(String(line.distribution[supplierId][subcolumn]));
  };
  const cancel = () => {
    if (activeCell) returnFocus.current = cellId(activeCell);
    setActiveCell(null);
    setDraft('');
  };
  const commit = (move: -1 | 0 | 1 = 0) => {
    if (!activeCell || !isDispatchSheetInteger(draft)) return;
    const { lineId, supplierId, subcolumn } = activeCell;
    const index = cells.findIndex(cell => cell.lineId === lineId && cell.supplierId === supplierId && cell.subcolumn === subcolumn);
    const target = move ? cells[index + move] : undefined;
    setLines(current => updateDispatchSheetDistribution(current, lineId, supplierId, subcolumn, Number(draft)));
    const nextLine = target && orderedLines.find(item => item.id === target.lineId);
    if (target && nextLine) beginEdit(nextLine, target.supplierId, target.subcolumn);
    else cancel();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commit();
    } else if (event.key === 'Tab' && isDispatchSheetInteger(draft)) {
      event.preventDefault();
      commit(event.shiftKey ? -1 : 1);
    }
  };
  const canReorder = !activeCell;
  const moveZone = (id: string, direction: -1 | 1) => canReorder && setZoneOrder((current) => moveDispatchQaItem(current, id, direction));
  const moveRow = (zoneId: string, id: string, direction: -1 | 1) => canReorder && setRowOrder((current) => ({ ...current, [zoneId]: moveDispatchQaItem(current[zoneId] ?? [], id, direction) }));
  const restore = () => { if (canReorder) { setZoneOrder(initialDispatchQaZoneOrder()); setRowOrder(initialDispatchQaRowOrder()); } };
  const setDragState = (next: DragState | null) => { dragRef.current = next; setDrag(next); };
  const beginDrag = (event: ReactPointerEvent<HTMLButtonElement>, next: DragState) => { if (!canReorder || event.pointerType === "mouse" && event.button !== 0) return; event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); setDragState({ ...next, pointerId: event.pointerId }); };
  const updateDragTarget = (event: ReactPointerEvent<HTMLButtonElement>) => { const current = dragRef.current; if (!current || current.pointerId !== event.pointerId) return; const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-dispatch-drag-kind]"); if (!target || target.dataset.dispatchDragKind !== current.kind) { if (current.targetId) setDragState({ ...current, targetId: undefined, position: undefined }); return; } const targetId = target.dataset.dispatchDragId; const targetZoneId = target.dataset.dispatchZoneId; if (!targetId || targetId === current.id || current.kind === "row" && targetZoneId !== current.zoneId) { if (current.targetId) setDragState({ ...current, targetId: undefined, position: undefined }); return; } const rect = target.getBoundingClientRect(); const position: DispatchQaDropPosition = event.clientY < rect.top + rect.height / 2 ? "before" : "after"; if (current.targetId !== targetId || current.position !== position) setDragState({ ...current, targetId, position }); };
  const finishDrag = (event: ReactPointerEvent<HTMLButtonElement>, cancelled = false) => { const current = dragRef.current; if (!current || current.pointerId !== event.pointerId) return; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); setDragState(null); if (cancelled || !current.targetId || !current.position || !canReorder) return; if (current.kind === "zone") setZoneOrder((ids) => moveDispatchQaItemToDropPosition(ids, current.id, current.targetId, current.position)); else setRowOrder((currentOrder) => moveDispatchQaRowToDropPosition(currentOrder, lines, current.zoneId, current.zoneId, current.id, current.targetId, current.position)); };
  const dragHandlers = (next: DragState) => ({ onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => beginDrag(event, next), onPointerMove: updateDragTarget, onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => finishDrag(event), onPointerCancel: (event: ReactPointerEvent<HTMLButtonElement>) => finishDrag(event, true) });

  const cell = (line: DispatchSheetLine, supplierId: string, subcolumn: DispatchSheetSubcolumn) => {
    const id = cellId({ lineId: line.id, supplierId, subcolumn });
    const label = editLabel(line, supplierId, subcolumn);
    const editing = activeCell && cellId(activeCell) === id;
    return editing
      ? <input id={id} ref={inputRef} aria-label={label} aria-describedby={`${sheetId}-context`} aria-invalid={!isDispatchSheetInteger(draft)}
          value={draft} inputMode="none" onChange={event => setDraft(event.target.value)} onKeyDown={onKeyDown}
          className="min-h-11 w-16 rounded border-2 border-cyan-700 bg-white px-2 text-center font-extrabold text-slate-900 outline-none ring-2 ring-cyan-300" />
      : <button id={id} type="button" aria-label={`Editar ${label.replace('Cantidad', 'cantidad')}, ${line.distribution[supplierId][subcolumn]}`} disabled={!!activeCell}
          onClick={() => beginEdit(line, supplierId, subcolumn)} className="min-h-11 w-16 rounded border border-slate-400 bg-white px-2 font-mono font-extrabold text-slate-900 outline-none hover:bg-cyan-50 focus-visible:ring-2 focus-visible:ring-cyan-700 focus-visible:ring-offset-2 disabled:hover:bg-white">{line.distribution[supplierId][subcolumn]}</button>;
  };
  const activeLine = activeCell && lines.find(line => line.id === activeCell.lineId);
  const validDraft = isDispatchSheetInteger(draft);
  const keypad = activeCell && activeLine && <aside className="space-y-2 rounded-lg border border-cyan-700 bg-cyan-50 p-2 text-left text-slate-900" aria-label="Edición M/H">
    <div id={`${sheetId}-context`} className="space-y-1">
      <p className="text-sm font-extrabold">Editar columna {activeCell.subcolumn} · {activeLine.orderReference}</p>
      <p className="text-xs font-semibold">{INITIAL_DISPATCH_SHEET_SUPPLIERS.find(supplier => supplier.id === activeCell.supplierId)?.label}
        {' · Original: '}{activeLine.distribution[activeCell.supplierId][activeCell.subcolumn]}</p>
    </div>
    <output aria-label="Borrador M/H" className="block break-all rounded border border-cyan-300 bg-white px-2 py-1 text-right font-mono text-base font-bold">{draft || '—'}</output>
    {!validDraft && <p role="status" className="text-xs font-semibold text-amber-900">Ingrese un entero no negativo válido.</p>}
    <WarehouseT2QaNumericTouchPad resetKey={activeCell ? cellId(activeCell) : "none"} label="Teclado numérico táctil de despacho" draft={draft} onDraft={setDraft}>
      <div className="grid grid-cols-2 gap-1.5">
        <button type="button" disabled={!validDraft} onClick={() => commit()} className={qaNumericTouchConfirmClass}>Confirmar</button>
        <button type="button" onClick={cancel} className={controlClass}>Cancelar</button>
      </div>
    </WarehouseT2QaNumericTouchPad>
  </aside>;
  return <section className="min-w-0 rounded-2xl border border-slate-300 bg-white text-slate-900 shadow-sm"
    onKeyDown={event => { if (activeCell && event.key === 'Escape') { event.preventDefault(); cancel(); } }}><header className="border-b border-slate-300 px-3 py-2"><div className="flex flex-wrap items-start justify-between gap-3"><div className="flex gap-3"><div className="grid size-11 place-items-center rounded-xl bg-cyan-100 text-cyan-950"><ClipboardPenLine className="size-5" /></div><div><h2 className="text-sm font-extrabold text-slate-950">Hoja de despacho QA · malla de redistribución</h2><p className="mt-0.5 text-xs text-slate-600">QA · secuencia simulada en la tabla · cambios no guardados.</p></div></div><button type="button" className={controlClass} disabled={!canReorder} onClick={restore}><RotateCcw className="size-4" />Restaurar orden</button></div><p id="dispatch-drag-help" className="mt-2 text-[11px] font-semibold text-slate-600">Use las asas de las cabeceras y los pedidos para reordenar. Los pedidos sólo se sueltan dentro de su propia zona; también puede usar Subir y Bajar.</p>{drag && <p aria-live="polite" className="mt-2 rounded border border-cyan-400 bg-cyan-50 px-2 py-1 text-[11px] font-bold text-cyan-950">Arrastre activo: el destino resaltado indica si se insertará antes o después.</p>}{activeCell && <p className="mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-bold text-amber-900">Confirme o cancele antes de tocar otra celda o reordenar. Tab y Shift+Tab confirman y avanzan entre celdas.</p>}</header><div className={wide && activeCell ? "grid grid-cols-[minmax(0,1fr)_16rem] items-start" : ""}>
    <div className="relative min-w-0 overflow-x-auto p-3" aria-label="Malla de despacho"><table className="min-w-[1380px] border-separate border-spacing-y-1 text-left text-xs"><thead className="bg-slate-100 text-[10px] uppercase text-slate-900"><tr>{["Pedido", "Zona", "Hora", "Cliente", "Tipo", "Referencia QA"].map((heading) => <th key={heading} rowSpan={2} className="px-2 py-2">{heading}</th>)}{INITIAL_DISPATCH_SHEET_SUPPLIERS.map((supplier) => <th key={supplier.id} colSpan={2} className="bg-slate-200 px-2 py-2 text-center">{supplier.label}</th>)}{["Total", "Delta", "Estado QA"].map((heading) => <th key={heading} rowSpan={2} className="px-2 py-2">{heading}</th>)}</tr><tr>{INITIAL_DISPATCH_SHEET_SUPPLIERS.flatMap((supplier) => (["M", "H"] as const).map((subcolumn) => <th key={`${supplier.id}-${subcolumn}`} className="bg-slate-200 px-2 py-2 text-center">{subcolumn}</th>))}</tr></thead><tbody>{zones.map((zone, zoneIndex) => { const zoneDrop = drag?.kind === "zone" && drag.targetId === zone.id; return <Fragment key={zone.id}><tr data-zone-block={zone.id} data-dispatch-drag-kind="zone" data-dispatch-drag-id={zone.id} className={zoneDrop ? "outline outline-2 outline-cyan-500" : ""}><th colSpan={15} className={`border-t-4 border-white px-3 py-2 text-left text-xs font-extrabold text-cyan-950 ${drag?.kind === "zone" && drag.id === zone.id ? "bg-cyan-100 opacity-60" : zoneDrop ? "bg-cyan-100" : zoneColors(zone.id).header}`}><div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2"><button type="button" aria-label={`Arrastrar zona ${zone.label}`} aria-describedby="dispatch-drag-help" aria-grabbed={drag?.kind === "zone" && drag.id === zone.id} className={dragHandleClass} disabled={!canReorder} data-dispatch-drag-kind="zone" data-dispatch-drag-id={zone.id} {...dragHandlers({ kind: "zone", id: zone.id, pointerId: -1 })}><GripVertical className="size-4" /></button><span>{zoneIndex + 1}. {zone.label} · total distribuido QA: {dispatchSheetZoneTotal(lines, zone.id)}</span></span><span className="flex gap-1"><button type="button" aria-label={`Subir zona ${zone.label}`} title="Subir zona" className={controlClass} disabled={!canReorder || zoneIndex === 0} onClick={() => moveZone(zone.id, -1)}><ArrowUp className="size-4" /><span className="sr-only">Subir zona</span></button><button type="button" aria-label={`Bajar zona ${zone.label}`} title="Bajar zona" className={controlClass} disabled={!canReorder || zoneIndex === zones.length - 1} onClick={() => moveZone(zone.id, 1)}><ArrowDown className="size-4" /><span className="sr-only">Bajar zona</span></button></span></div></th></tr>{orderedLines.filter((line) => line.zoneId === zone.id).map((line, rowIndex) => { const delta = dispatchSheetDelta(line); const warning = hasDispatchSheetWarning(line); const rowDrop = drag?.kind === "row" && drag.targetId === line.id; return <Fragment key={line.id}><tr data-zone-row={zone.id} data-sheet-row={line.id} className={`${zoneColors(zone.id).row} text-slate-900 ${drag?.kind === "row" && drag.id === line.id ? "opacity-60" : ""} ${rowDrop ? "outline outline-2 outline-cyan-500" : ""}`}><td data-dispatch-drag-kind="row" data-dispatch-drag-id={line.id} data-dispatch-zone-id={zone.id} className="px-2 py-2 font-mono font-extrabold text-slate-950"><div className="flex items-center gap-1"><button type="button" aria-label={`Arrastrar pedido ${line.orderReference}`} aria-describedby="dispatch-drag-help" aria-grabbed={drag?.kind === "row" && drag.id === line.id} className={dragHandleClass} disabled={!canReorder} data-dispatch-drag-kind="row" data-dispatch-drag-id={line.id} data-dispatch-zone-id={zone.id} {...dragHandlers({ kind: "row", id: line.id, zoneId: zone.id, pointerId: -1 })}><GripVertical className="size-4" /></button><span>{rowIndex + 1}. {line.orderReference}</span><span className="ml-auto flex gap-1"><button type="button" aria-label={`Subir fila ${line.orderReference}`} title="Subir fila" className={controlClass} disabled={!canReorder || rowIndex === 0} onClick={() => moveRow(zone.id, line.id, -1)}><ArrowUp className="size-4" /><span className="sr-only">Subir fila</span></button><button type="button" aria-label={`Bajar fila ${line.orderReference}`} title="Bajar fila" className={controlClass} disabled={!canReorder || rowIndex === (rowOrder[zone.id] ?? []).length - 1} onClick={() => moveRow(zone.id, line.id, 1)}><ArrowDown className="size-4" /><span className="sr-only">Bajar fila</span></button></span></div></td><td className="px-2 py-2 text-slate-700">{zone.label}</td><td className="px-2 py-2 text-slate-700">{line.deliveryTime ?? "—"}</td><td className="px-2 py-2 text-slate-700">{line.customer}</td><td className="px-2 py-2 text-slate-700">{line.category}</td><td className="px-2 py-2 text-center font-extrabold text-slate-950">{line.referenceQuantity}</td>{INITIAL_DISPATCH_SHEET_SUPPLIERS.flatMap((supplier) => (["M", "H"] as const).map((subcolumn) => <td key={`${supplier.id}-${subcolumn}`} className="px-1 py-1 text-center">{cell(line, supplier.id, subcolumn)}</td>))}<td className="px-2 py-2 text-center font-extrabold text-slate-950">{dispatchSheetTotal(line)}</td><td className="px-2 py-2 text-center font-extrabold text-slate-950">{formatDelta(delta)}</td><td className="px-2 py-2 text-slate-950">{warning ? "Diferencia QA · no bloqueante" : "Sin diferencia"}</td></tr>
      {!wide && activeCell?.lineId === line.id && <tr data-sheet-editor-row><td colSpan={15} className="px-1 py-1">
        <div className="sticky left-0 w-[min(19rem,calc(100vw-3.5rem))]">{keypad}</div>
      </td></tr>}
    </Fragment>; })}</Fragment>; })}</tbody><tfoot className="bg-slate-200 text-slate-950"><tr><th colSpan={12}>Total consolidado</th><td>{lines.reduce((total, line) => total + dispatchSheetTotal(line), 0)}</td><td>{formatDelta(dispatchSheetAccumulatedDelta(lines))}</td><td><Info className="size-4" /></td></tr>{INITIAL_DISPATCH_SHEET_SUPPLIERS.map((supplier) => <tr key={supplier.id}><th colSpan={12}>{supplier.label}</th><td colSpan={3}>{dispatchSheetSupplierTotal(lines, supplier.id)}</td></tr>)}</tfoot></table></div>
    {wide && activeCell && <div className="sticky top-2 pr-3 pt-3">{keypad}</div>}
    </div><p className="flex gap-2 border-t border-slate-300 bg-slate-50 p-3 text-xs text-slate-700"><Info className="size-4" />Enter confirma; Tab / Shift+Tab navega; Escape cancela. La secuencia sólo afecta esta hoja QA, no el tablero.</p></section>;
}
