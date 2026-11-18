import { WarehouseT2PartialDispatch } from './WarehouseT2PartialDispatch';
import { WarehouseT2BoardPartial, WarehouseT2BoardReduction, boardButtonClass } from './WarehouseT2BoardPartial';
import { assignBoardSource, boardEntry, boardInputBirds, boardPendingLines, boardTruckLoad, commitBoardEntries, getAssignmentLimit, undoBoardAssignment, BOARD_PROJECTION_ID, type BoardInputUnit, type BoardLedger, type BoardLine, type BoardSource } from './warehouseT2BoardLedger';
import { availableQuantity, reducePartial, removePartial, type PartialAllocation } from './warehouseT2PartialDispatchModel';
import type { Dispatch, SetStateAction } from 'react';
import { useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, ClipboardList, GripVertical, PackageCheck, RotateCcw, Truck } from "lucide-react";
import { INITIAL_DISPATCH_BOARD_ORDERS, INITIAL_DISPATCH_BOARD_TRUCKS, derivePendingZones, displayEquivalentCrates, equivalentCrates, type DispatchBoardOrder } from "./warehouseT2DispatchBoardModel";
import { dispatchZoneAccent, moveDispatchBoardOrderToDrop, moveDispatchBoardZoneToDrop, orderDispatchBoardOrders, orderDispatchBoardZoneNames, stepDispatchBoardOrder, stepDispatchBoardZone, type DispatchBoardSequence, type DispatchSequencePosition } from "./warehouseT2DispatchSequenceModel";



type BoardEditor =
  | { kind: 'assign'; source: BoardSource; line: BoardLine; truckId: string; initialAmount: string; amount: string; unit: BoardInputUnit; error: string }
  | { kind: 'reduce'; allocationId: string; truckId: string; initialAmount: string; amount: string; error: string };


function preventNativeDragGesture(event: TouchEvent) {
  if (event.cancelable && event.touches.length === 1) event.preventDefault();
}

function bindAssignmentDragSource(button: HTMLButtonElement | null) {
  if (!button) return;
  // Chromium can queue a fling even when touch-action filters scrolling, consuming the next tap.
  // Cancel the native touch gesture at its source and let the existing pointer handlers run the drag.
  button.addEventListener('touchstart', preventNativeDragGesture, { passive: false });
  return () => button.removeEventListener('touchstart', preventNativeDragGesture);
}

function sourceLabel(source: BoardSource) {
  return source.kind === 'zone' ? source.id : INITIAL_DISPATCH_BOARD_ORDERS.find(order => order.id === source.id)?.code ?? source.id;
}

function dropKind(ledger: BoardLedger, source: BoardSource, truckId: string) {
  if (assignBoardSource(ledger, source, truckId, 'board-drop-probe') !== ledger) return 'complete';
  return boardPendingLines(ledger, source).some(({ line, pending }) => getAssignmentLimit(ledger, line, truckId, pending) > 0) ? 'partial' : 'blocked';
}

type BoardDrag = { kind: "zone" | "order"; id: string; zone: string; label: string; pointerId: number; targetId?: string; targetLabel?: string; position?: DispatchSequencePosition };
const handleClass = "inline-flex min-h-11 min-w-11 touch-none shrink-0 cursor-grab items-center justify-center rounded border border-cyan-700 bg-cyan-50 text-cyan-950 outline-none hover:bg-cyan-100 focus-visible:ring-2 focus-visible:ring-cyan-700 focus-visible:ring-offset-2";
const stepClass = "inline-flex min-h-11 min-w-11 items-center justify-center rounded border border-zinc-300 bg-white text-zinc-900 outline-none hover:border-cyan-700 hover:bg-cyan-50 focus-visible:ring-2 focus-visible:ring-cyan-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";
const summaryClass = "w-fit cursor-pointer rounded py-1 font-semibold hover:text-cyan-900 focus-visible:outline-2 focus-visible:outline-cyan-700";
const dropMark = (drag: BoardDrag | null, kind: BoardDrag["kind"], id: string) => drag?.kind === kind && drag.targetId === id ? drag.position === "before" ? "border-t-4 border-t-cyan-700" : "border-b-4 border-b-cyan-700" : "";
function ZoneBadge({ zone }: { zone: string }) { return <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-extrabold ${dispatchZoneAccent(zone).badge}`}>{zone}</span>; }
function IncompleteDataNotice() { return <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-900"><AlertTriangle className="size-4" aria-hidden="true" /> Dato incompleto: falta aves/jaba</span>; }

export function WarehouseT2SharedDispatchBoard({ sequence, onSequenceChange, onRestoreSequence, session }: { sequence: DispatchBoardSequence; onSequenceChange(next: DispatchBoardSequence): void; onRestoreSequence(): void; session: { ledger: BoardLedger; setLedger: Dispatch<SetStateAction<BoardLedger>> } }) {
  const [assignmentDrag, setAssignmentDrag] = useState<{ source: BoardSource; truckId: string | null } | null>(null);
  const assignmentRef = useRef<{ source: BoardSource; pointerId: number; x: number; y: number } | null>(null);
  const [editor, setEditor] = useState<BoardEditor | null>(null);
  const focusSource = useRef<HTMLButtonElement | null>(null);
  const truckTargets = useRef(new Map<string, HTMLElement>());
  const [fixtureMode, setFixtureMode] = useState(false);
  const [truckOrder, setTruckOrder] = useState(() => INITIAL_DISPATCH_BOARD_TRUCKS.map(truck => truck.id));
  const moveTruck = (id: string, delta: number) => setTruckOrder(current => { const i = current.indexOf(id), j = i + delta; if (j < 0 || j >= current.length) return current; const next = [...current]; [next[i], next[j]] = [next[j], next[i]]; return next; });
  const allocationId = useRef(0);

  const orders = useMemo(() => INITIAL_DISPATCH_BOARD_ORDERS.flatMap(order => {
    const remaining = boardPendingLines(session.ledger, { kind: 'order', id: order.id }).reduce((total, row) => total + row.pending, 0);
    return remaining ? [{ ...order, confirmedQuantity: remaining }] : [];
  }), [session.ledger]);
  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [drag, setDrag] = useState<BoardDrag | null>(null);
  const [notice, setNotice] = useState("");
  const dragRef = useRef<BoardDrag | null>(null);


  const hasDraft = Boolean(editor && editor.amount !== '' && editor.amount !== editor.initialAmount);
  const keepDraft = () => {
    if (hasDraft) setNotice('Confirme, limpie o cancele el borrador antes de cambiar de asignación.');
    return hasDraft;
  };

  const closeEditor = (message: string, truckId?: string) => {
    setEditor(null);
    setNotice(message);
    const fallback = truckId && truckTargets.current.get(truckId);
    if (fallback) fallback.focus({ preventScroll: true });
    else focusSource.current?.focus({ preventScroll: true });
  };

  const selectPartialLine = (source: BoardSource, line: BoardLine, truckId: string, pending: number) => {
    const limit = getAssignmentLimit(session.ledger, line, truckId, pending);
    const amount = limit ? String(limit) : '';
    setEditor({ kind: 'assign', source, line, truckId, initialAmount: amount, amount, unit: 'aves', error: '' });
  };

  const assignToTruck = (source: BoardSource, truckId: string) => {
    if (keepDraft()) return;
    const operationId = `r4-${Date.now()}-${++allocationId.current}`;
    const assign = (current: BoardLedger) => assignBoardSource(current, source, truckId, operationId);
    if (assign(session.ledger) !== session.ledger) {
      session.setLedger(assign);
      closeEditor(`${sourceLabel(source)} · asignación completa.`, truckId);
      return;
    }
    const rows = boardPendingLines(session.ledger, source);
    const selected = rows.find(({ line, pending }) => getAssignmentLimit(session.ledger, line, truckId, pending) > 0) ?? rows[0];
    if (!selected) { closeEditor('No quedan cantidades pendientes para asignar.'); return; }
    selectPartialLine(source, selected.line, truckId, selected.pending);
    setNotice('');
  };

  const chooseTruck = (button: HTMLButtonElement) => {
    const choices = button.closest('[data-assignment-source]')?.querySelector<HTMLDetailsElement>('details[data-board-choices]');
    if (!choices) return;
    choices.open = true;
    choices.querySelector('button')?.focus();
  };

  const truckAt = (element: Element | null) =>
    element?.closest<HTMLElement>('[data-assignment-truck]')?.dataset.assignmentTruck ?? null;

  const startAssignment = (event: ReactPointerEvent<HTMLButtonElement>, source: BoardSource) => {
    if (assignmentRef.current || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    focusSource.current = event.currentTarget;
    assignmentRef.current = { source, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    setAssignmentDrag({ source, truckId: null });
    setNotice(`Suelte ${sourceLabel(source)} sobre un camión.`);
  };

  const moveAssignment = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const current = assignmentRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const truckId = truckAt(document.elementFromPoint(event.clientX, event.clientY));
    setAssignmentDrag(previous => previous?.truckId === truckId ? previous : { source: current.source, truckId });
  };

  const endAssignment = (event: ReactPointerEvent<HTMLButtonElement>, cancelled = false) => {
    const current = assignmentRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    assignmentRef.current = null;
    setAssignmentDrag(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    const target = cancelled ? null : document.elementFromPoint(event.clientX, event.clientY);
    const truckId = truckAt(target);
    if (truckId) assignToTruck(current.source, truckId);
    else if (!cancelled && Math.hypot(event.clientX - current.x, event.clientY - current.y) < 6 && event.currentTarget.contains(target)) {
      chooseTruck(event.currentTarget);
      setNotice('');
    } else setNotice('Arrastre cancelado.');
  };

  const cancelAssignmentDrag = (source: HTMLButtonElement) => {
    const current = assignmentRef.current;
    if (!current) return;
    assignmentRef.current = null;
    setAssignmentDrag(null);
    if (source.hasPointerCapture(current.pointerId)) source.releasePointerCapture(current.pointerId);
    setNotice('Arrastre cancelado.');
  };

  const assignmentHandlers = (source: BoardSource) => ({
    ref: bindAssignmentDragSource,
    onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => startAssignment(event, source),
    onPointerMove: moveAssignment,
    onPointerUp: endAssignment,
    onPointerCancel: (event: ReactPointerEvent<HTMLButtonElement>) => endAssignment(event, true),
    onLostPointerCapture: (event: ReactPointerEvent<HTMLButtonElement>) => endAssignment(event, true),
    onClick: (event: ReactMouseEvent<HTMLButtonElement>) => { if (event.detail === 0) chooseTruck(event.currentTarget); },
    onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => { if (event.key === 'Escape') cancelAssignmentDrag(event.currentTarget); },
  });

  const assignByButton = (source: BoardSource, truckId: string, button: HTMLButtonElement) => {
    focusSource.current = button;
    assignToTruck(source, truckId);
  };

  const confirmAssignment = () => {
    if (editor?.kind !== 'assign') return;
    const row = boardPendingLines(session.ledger, { kind: 'line', id: editor.line.orderId, lineId: editor.line.lineId })[0];
    const limit = row ? getAssignmentLimit(session.ledger, row.line, editor.truckId, row.pending) : 0;
    const value = boardInputBirds(editor.line, editor.unit, Number(editor.amount));
    if (!value || value > limit) {
      const error = editor.unit === 'jabas' && !value
        ? 'Ingrese un número entero positivo de jabas.'
        : `La cantidad debe ser positiva y respetar el máximo de ${limit} aves.`;
      setEditor({ ...editor, error });
      return;
    }
    const entry = boardEntry(editor.line, editor.truckId, `r4-${Date.now()}-${++allocationId.current}`, value);
    session.setLedger(current => commitBoardEntries(current, [entry]));
    closeEditor(`Asignación confirmada: ${value} aves.`, editor.truckId);
  };

  const updateAllocation = (remove: boolean) => {
    if (editor?.kind !== 'reduce') return;
    const allocation = session.ledger.allocations.find(item => item.id === editor.allocationId);
    const quantity = Number(editor.amount);
    if (!allocation) { closeEditor('La asignación ya no está disponible.', editor.truckId); return; }
    if (!remove && (!Number.isSafeInteger(quantity) || quantity < 1 || quantity >= allocation.quantity)) {
      setEditor({ ...editor, error: `Ingrese entre 1 y ${allocation.quantity - 1} aves o use Retirar.` });
      return;
    }
    session.setLedger(current => {
      const next = remove ? removePartial(current, allocation.id) : reducePartial(current, allocation.id, quantity);
      return next === current ? current : { ...current, allocations: next.allocations };
    });
    closeEditor(remove ? 'Asignación retirada. Las aves volvieron al saldo pendiente.' : `Asignación reducida a ${quantity} aves.`, editor.truckId);
  };


  const zones = useMemo(() => { const derived = derivePendingZones(orders); return orderDispatchBoardZoneNames(derived.map((zone) => zone.name), sequence).map((name) => derived.find((zone) => zone.name === name)!); }, [orders, sequence]);
  const pending = useMemo(() => orderDispatchBoardOrders(orders, sequence), [orders, sequence]);
  const visibleOrders = selectedZone ? pending.filter((order) => order.zone === selectedZone) : pending;
  const zoneNames = zones.map((zone) => zone.name);
  const setDragState = (next: BoardDrag | null) => { dragRef.current = next; setDrag(next); };
  const beginDrag = (event: ReactPointerEvent<HTMLButtonElement>, next: Omit<BoardDrag, "pointerId">) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId);
    setDragState({ ...next, pointerId: event.pointerId }); setNotice(`Arrastre activo: ${next.label}. Suéltelo sobre otro destino de su nivel; fuera de un destino se cancela.`);
  };
  const updateDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const current = dragRef.current; if (!current || current.pointerId !== event.pointerId) return;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-board-drag-kind]");
    const valid = target && target.dataset.boardDragKind === current.kind && target.dataset.boardDragId !== current.id && (current.kind === "zone" || target.dataset.boardDragZone === current.zone);
    if (!valid) { if (current.targetId) { setDragState({ ...current, targetId: undefined, targetLabel: undefined, position: undefined }); setNotice(`Arrastre activo: ${current.label}. Destino no válido; si lo suelta aquí se cancela.`); } return; }
    const rect = target.getBoundingClientRect(); const position: DispatchSequencePosition = event.clientY < rect.top + rect.height / 2 ? "before" : "after"; const targetId = target.dataset.boardDragId!;
    if (current.targetId === targetId && current.position === position) return;
    const targetLabel = target.dataset.boardDragLabel ?? targetId;
    setDragState({ ...current, targetId, targetLabel, position }); setNotice(`Arrastre activo: ${current.label} quedará ${position === "before" ? "antes" : "después"} de ${targetLabel}.`);
  };
  const finishDrag = (event: ReactPointerEvent<HTMLButtonElement>, cancelled = false) => {
    const current = dragRef.current; if (!current || current.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setDragState(null);
    if (cancelled || !current.targetId || !current.position) { setNotice(`Arrastre cancelado: ${current.label} conserva su posición.`); return; }
    onSequenceChange(current.kind === "zone" ? moveDispatchBoardZoneToDrop(sequence, current.id, current.targetId, current.position) : moveDispatchBoardOrderToDrop(sequence, current.zone, current.zone, current.id, current.targetId, current.position));
    setNotice(`${current.label} reordenado ${current.position === "before" ? "antes" : "después"} de ${current.targetLabel}.`);
  };
  const dragHandlers = (next: Omit<BoardDrag, "pointerId">) => ({
    onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => beginDrag(event, next), onPointerMove: updateDrag,
    onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => finishDrag(event), onPointerCancel: (event: ReactPointerEvent<HTMLButtonElement>) => finishDrag(event, true),
    onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => { if (event.key === "Escape" && dragRef.current) { setDragState(null); setNotice(`Arrastre cancelado: ${next.label} conserva su posición.`); } },
  });
  const stepZone = (zone: string, direction: -1 | 1) => { onSequenceChange(stepDispatchBoardZone(sequence, zone, direction, zoneNames)); setNotice(`${zone} movida ${direction === -1 ? "hacia arriba" : "hacia abajo"}.`); };
  const stepOrder = (order: DispatchBoardOrder, direction: -1 | 1) => { onSequenceChange(stepDispatchBoardOrder(sequence, order.zone, order.id, direction, visibleOrders.filter((item) => item.zone === order.zone).map((item) => item.id))); setNotice(`${order.code} movido ${direction === -1 ? "hacia arriba" : "hacia abajo"} dentro de ${order.zone}.`); };
  const restoreSequence = () => { onRestoreSequence(); setNotice("Orden restaurado. Las asignaciones a camiones no cambian."); };


  return <section className="flex min-w-0 flex-1 flex-col gap-3 text-zinc-950" aria-labelledby="dispatch-board-title">
    <header className="rounded-xl border border-zinc-300 bg-white px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ClipboardList className="size-5 text-zinc-700" aria-hidden="true" />
          <h2 id="dispatch-board-title" className="text-base font-bold">Tablero de despacho T2</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={restoreSequence} className={boardButtonClass}><RotateCcw className="size-4" aria-hidden="true" /> Restaurar orden</button>
        </div>
      </div>
      <p className="mt-2 text-sm text-zinc-900">Arrastre una zona, pedido o línea a un camión. Si necesita ajustar cantidades, hágalo debajo de la carga.</p>
      <p className="mt-1 text-xs text-zinc-700">QA · Las asignaciones se reinician al recargar.</p>
      <p role="status" className="mt-1 min-h-4 text-xs font-semibold text-cyan-900">{notice}</p>
    </header>
    <div className="grid min-w-0 items-start gap-2 sm:gap-3 grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] xl:grid-cols-[minmax(180px,0.7fr)_minmax(260px,1fr)_minmax(0,1.75fr)]">

      <aside className="col-span-2 min-w-0 rounded-xl border border-zinc-300 bg-white p-3 xl:col-span-1" aria-labelledby="zones-title">
        <h3 id="zones-title" className="text-sm font-bold text-zinc-950">Zonas pendientes</h3>
        <div className="mt-2 grid grid-flow-col auto-cols-[minmax(12rem,65%)] gap-2 overflow-x-auto p-1 md:grid-flow-row md:grid-cols-3 md:overflow-visible xl:grid-cols-1">
          {zones.map((zone, index) => <article key={zone.name} data-assignment-source="zone" data-board-drag-kind="zone" data-board-drag-id={zone.name} data-board-drag-label={zone.name}
            className={`rounded-lg border border-l-4 p-2.5 ${dispatchZoneAccent(zone.name).stripe} ${selectedZone === zone.name ? 'border-cyan-700 bg-cyan-50' : 'border-zinc-300 bg-zinc-50'} ${drag?.kind === 'zone' && drag.id === zone.name ? 'opacity-60' : ''} ${dropMark(drag, 'zone', zone.name)}`}>
            <div className="flex items-start gap-1.5">
              <button type="button" aria-label={`Arrastrar zona ${zone.name}`} title="Reordenar zona"
                {...dragHandlers({ kind: 'zone', id: zone.name, zone: zone.name, label: zone.name })} className={handleClass}><GripVertical className="size-5" aria-hidden="true" /></button>

              <button type="button" aria-label={`Arrastrar encabezado de ${zone.name} a camión`} title="Arrastre la zona o pulse para elegir un camión"
                {...assignmentHandlers({ kind: 'zone', id: zone.name })}
                className={`min-h-11 min-w-0 flex-1 touch-none cursor-grab rounded px-1 text-left outline-none hover:bg-cyan-100 focus-visible:ring-2 focus-visible:ring-cyan-700 active:cursor-grabbing ${assignmentDrag?.source.kind === 'zone' && assignmentDrag.source.id === zone.name ? 'bg-cyan-100' : ''}`}>
                <ZoneBadge zone={zone.name} />
                <span className="mt-0.5 block text-xs text-zinc-700">{zone.customerCount} clientes · {zone.orderCount} pedidos</span>
                <span className="mt-0.5 block text-xs font-semibold text-zinc-700">{displayEquivalentCrates(zone.pendingEquivalentCrates)} jabas eq. {zone.hasIncompleteData ? 'conocidas' : 'pendientes'}</span>
                {zone.hasIncompleteData && <IncompleteDataNotice />}
              </button>
              <div className="flex flex-col gap-1">
                <button type="button" aria-label={`Subir zona ${zone.name}`} disabled={index === 0} onClick={() => stepZone(zone.name, -1)} className={stepClass}><ArrowUp className="size-4" aria-hidden="true" /></button>
                <button type="button" aria-label={`Bajar zona ${zone.name}`} disabled={index === zones.length - 1} onClick={() => stepZone(zone.name, 1)} className={stepClass}><ArrowDown className="size-4" aria-hidden="true" /></button>
              </div>
            </div>

            <button type="button" onClick={() => setSelectedZone(current => current === zone.name ? null : zone.name)} aria-pressed={selectedZone === zone.name} aria-label={`Filtrar pedidos de ${zone.name}`}
              className="mt-1 min-h-9 rounded px-1 text-xs font-semibold text-cyan-900 underline hover:bg-cyan-100 focus-visible:outline-2 focus-visible:outline-cyan-700">Filtrar pedidos de la zona</button>
            <TruckChoices source={{ kind: 'zone', id: zone.name }} onAssign={assignByButton} />
          </article>)}
          {zones.length === 0 && <p className="py-4 text-sm text-zinc-700">No quedan zonas pendientes.</p>}
        </div>
      </aside>
      <section className="min-w-0 rounded-xl border border-zinc-300 bg-white p-2 sm:p-3" aria-labelledby="customers-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="customers-title" className="text-sm font-bold text-zinc-900">Pedidos pendientes</h3>
          {selectedZone && <button type="button" onClick={() => setSelectedZone(null)} className={boardButtonClass}>Ver todos</button>}
        </div>
        <div className="mt-2 space-y-2">
          {visibleOrders.map(order => {
            const equivalent = equivalentCrates(order);
            const siblings = visibleOrders.filter(item => item.zone === order.zone);
            const index = siblings.indexOf(order);
            const source = { kind: 'order', id: order.id } as const;
            const selected = editor?.kind === 'assign' && editor.line.orderId === order.id;
            return <article key={order.id} data-assignment-source="order" data-board-drag-kind="order" data-board-drag-id={order.id} data-board-drag-zone={order.zone}
              data-board-drag-label={`${order.customer} (${order.code})`}
              className={`rounded-lg border border-l-4 border-zinc-300 bg-white p-2 ${dispatchZoneAccent(order.zone).stripe} ${dropMark(drag, "order", order.id)}`}>
              <button type="button" aria-label={`Arrastrar ${order.code} a camión`} title="Arrastre el pedido completo o pulse para elegir un camión"
                {...assignmentHandlers(source)}
                className={`flex w-full min-w-0 touch-none cursor-grab items-start gap-1.5 rounded-md border p-2 text-left outline-none hover:border-cyan-700 hover:bg-cyan-50 focus-visible:ring-2 focus-visible:ring-cyan-700 active:cursor-grabbing ${assignmentDrag?.source.kind === 'order' && assignmentDrag.source.id === order.id || selected ? 'border-cyan-700 bg-cyan-100' : 'border-zinc-300 bg-zinc-50'}`}>
                <Truck className="mt-0.5 size-4 shrink-0 text-cyan-800" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-zinc-900">{order.customer}</span>
                  <span className="block break-words text-xs text-zinc-700">{order.code} · {order.deliveryGroup} · {order.deliveryTime}</span>
                  <span className="mt-1 block text-xs font-semibold text-cyan-900">Pendiente {order.confirmedQuantity} aves</span>
                </span>
              </button>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
                <ZoneBadge zone={order.zone} />
                <span className="text-xs text-zinc-700">{equivalent === null ? <IncompleteDataNotice /> : `${order.birdsPerCrate} aves/jaba · ${displayEquivalentCrates(equivalent)} jabas eq.`}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                <button type="button" aria-label={`Arrastrar pedido ${order.code}`} title="Reordenar pedido dentro de su zona"
                  {...dragHandlers({ kind: "order", id: order.id, zone: order.zone, label: order.code })} className={handleClass}><GripVertical className="size-4" aria-hidden="true" /></button>
                <button type="button" aria-label={`Subir pedido ${order.code}`} disabled={index === 0} onClick={() => stepOrder(order, -1)} className={stepClass}><ArrowUp className="size-4" aria-hidden="true" /></button>
                <button type="button" aria-label={`Bajar pedido ${order.code}`} disabled={index === siblings.length - 1} onClick={() => stepOrder(order, 1)} className={stepClass}><ArrowDown className="size-4" aria-hidden="true" /></button>
              </div>

              <TruckChoices source={source} onAssign={assignByButton} />
              <ul className="mt-2 space-y-1 border-t border-zinc-200 pt-2" aria-label={`Líneas de ${order.code}`}>
                {boardPendingLines(session.ledger, source).map(({ line, pending: remaining }) => {
                  const lineSource = { kind: 'line', id: order.id, lineId: line.lineId } as const;
                  const selectedLine = (editor?.kind === 'assign' && editor.line.orderId === order.id && editor.line.lineId === line.lineId)
                    || (assignmentDrag?.source.kind === 'line' && assignmentDrag.source.id === order.id && assignmentDrag.source.lineId === line.lineId);
                  return <li key={line.lineId} data-assignment-source="line" className="rounded border border-zinc-200 bg-zinc-50 p-1">
                    <button type="button" aria-label={`Arrastrar línea de ${line.supplier} en ${order.code}`} {...assignmentHandlers(lineSource)}
                      className={`flex min-h-11 w-full touch-none cursor-grab items-start gap-1 rounded p-1 text-left text-xs outline-none hover:bg-cyan-50 focus-visible:ring-2 focus-visible:ring-cyan-700 active:cursor-grabbing ${selectedLine ? 'bg-cyan-100' : ''}`}>
                      <GripVertical className="mt-0.5 size-3.5 shrink-0 text-cyan-800" aria-hidden="true" />
                      <span className="min-w-0 break-words"><strong className="block">{line.supplier}</strong>{line.product} · {remaining} aves</span>
                    </button>
                    <TruckChoices source={lineSource} onAssign={assignByButton} />
                  </li>;
                })}
              </ul>
            </article>;
          })}
          {visibleOrders.length === 0 && <p className="py-4 text-sm text-zinc-700">No hay pedidos pendientes en esta vista.</p>}
        </div>
      </section>
      <section className="sticky top-2 grid max-h-[calc(100dvh-1rem)] min-w-0 content-start gap-3 self-start overflow-y-auto p-1" aria-labelledby="trucks-title">
        <h3 id="trucks-title" className="text-sm font-bold text-zinc-950">Camiones T2</h3>
        {truckOrder.map((id, index) => {
          const truck = INITIAL_DISPATCH_BOARD_TRUCKS.find(item => item.id === id)!;
          const allocations = session.ledger.allocations.filter(item => item.projectionId === BOARD_PROJECTION_ID && item.truckId === id);
          const active = editor?.truckId === id ? editor : null;
          const allocation = active?.kind === 'reduce' ? allocations.find(item => item.id === active.allocationId) : undefined;

          const editorRows = active?.kind === 'assign' ? boardPendingLines(session.ledger, active.source) : [];
          const selectedRow = active?.kind === 'assign' && editorRows.find(({ line }) => line === active.line);
          const editLine = active?.kind === 'assign' ? active.line : allocation && session.ledger.lines.find(line => line.orderId === allocation.orderId && line.lineId === allocation.lineId);
          const selectedOrder = INITIAL_DISPATCH_BOARD_ORDERS.find(order => order.id === editLine?.orderId);
          const pendingQuantity = editLine ? availableQuantity(session.ledger, editLine, 'total') ?? 0 : 0;
          const targetKind = assignmentDrag && dropKind(session.ledger, assignmentDrag.source, id);
          const canDrop = targetKind === 'complete' || targetKind === 'partial';
          const canUndo = session.ledger.lastAssignment?.truckId === id
            && allocations.some(entry => session.ledger.lastAssignment?.allocationIds.includes(entry.id));
          const isTarget = assignmentDrag?.truckId === id;
          const targetClass = isTarget
            ? canDrop ? 'border-emerald-700 bg-emerald-50 ring-2 ring-emerald-700' : 'border-amber-700 bg-amber-50 ring-2 ring-amber-700'
            : canDrop || active ? 'border-cyan-700 bg-white' : 'border-zinc-300 bg-white';
          return <article key={id} data-assignment-truck={id} tabIndex={-1}
            ref={element => { if (element) truckTargets.current.set(id, element); else truckTargets.current.delete(id); }}
            aria-label={truck.code} className={`min-w-0 scroll-m-3 rounded-xl border p-2 sm:p-3 outline-none focus-visible:ring-2 focus-visible:ring-cyan-700 ${targetClass}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Truck className="size-5 text-zinc-700" aria-hidden="true" />
                <h4 className="font-bold text-zinc-950">{truck.code}</h4>
              </div>
              <div className="flex gap-1">
                <button type="button" aria-label={`Subir ${truck.code}`} title="Subir camión" disabled={index === 0} onClick={() => moveTruck(id, -1)} className={boardButtonClass}><ArrowUp className="size-4" aria-hidden="true" /></button>
                <button type="button" aria-label={`Bajar ${truck.code}`} title="Bajar camión" disabled={index === truckOrder.length - 1} onClick={() => moveTruck(id, 1)} className={boardButtonClass}><ArrowDown className="size-4" aria-hidden="true" /></button>
              </div>
            </div>
            <p className={`mb-2 text-xs font-semibold ${isTarget && !canDrop ? 'text-amber-900' : 'text-cyan-900'}`}>
              {assignmentDrag ? canDrop ? targetKind === 'complete' ? 'Soltar para asignar completo' : 'Soltar para asignar en parte' : 'Sin cantidad asignable' : 'Suelte un pedido aquí'}
            </p>
            <TruckContents truck={truck} ledger={session.ledger} allocations={allocations}
              onEdit={(item, source) => {
                if (keepDraft()) return;
                focusSource.current = source;
                setNotice('');
                const amount = String(item.quantity);
                setEditor({ kind: 'reduce', allocationId: item.id, truckId: id, initialAmount: amount, amount, error: '' });
              }}
              onCancel={() => {
                if (keepDraft()) return;
                session.setLedger(current => ({ ...current, allocations: current.allocations.filter(item => item.truckId !== id || item.projectionId !== BOARD_PROJECTION_ID) }));
                if (active?.kind === 'reduce') closeEditor('Asignaciones del camión retiradas.', id);
              }} />

            {canUndo && <button type="button" className={`mt-2 ${boardButtonClass}`} onClick={() => {
              if (keepDraft()) return;
              session.setLedger(undoBoardAssignment);
              closeEditor('Asignación deshecha. Las aves volvieron al saldo pendiente.', id);
            }}>Deshacer asignación</button>}
            {active?.kind === 'assign' && selectedOrder && <div key={`${active.line.orderId}-${active.line.lineId}`}><WarehouseT2BoardPartial
              order={selectedOrder} line={active.line} pending={pendingQuantity}
              limit={selectedRow ? getAssignmentLimit(session.ledger, active.line, id, selectedRow.pending) : 0}
              amount={active.amount} error={active.error} unit={active.unit} hasDraft={hasDraft}
              choices={active.source.kind === 'line' ? undefined : editorRows}
              onChooseLine={index => {
                const row = editorRows[index];
                if (row) selectPartialLine(active.source, row.line, id, row.pending);
              }}
              onUnit={unit => setEditor({ ...active, unit, initialAmount: '', amount: '', error: '' })}
              onAmount={amount => setEditor({ ...active, amount, error: '' })} onConfirm={confirmAssignment}
              onCancel={() => closeEditor('Asignación cancelada.')} /></div>}
            {active?.kind === 'reduce' && allocation && selectedOrder && editLine && <div key={allocation.id}><WarehouseT2BoardReduction
              allocation={allocation} order={selectedOrder} line={editLine} pending={pendingQuantity} amount={active.amount} error={active.error}
              onAmount={amount => setEditor({ ...active, amount, error: '' })} onReduce={() => updateAllocation(false)} onRemove={() => updateAllocation(true)}
              onCancel={() => closeEditor('Ajuste cancelado.')} /></div>}
          </article>;
        })}
      </section>
    </div>
    <div className="space-y-2">
      <button type="button" aria-expanded={fixtureMode} aria-controls="partial-qa-fixture" title="Simulación independiente" onClick={() => setFixtureMode(current => !current)} className={boardButtonClass}>Asignación parcial QA</button>
      <div id="partial-qa-fixture" hidden={!fixtureMode}>{fixtureMode && <WarehouseT2PartialDispatch />}</div>
    </div>
  </section>;
}


function TruckChoices({ source, onAssign }: {
  source: BoardSource;
  onAssign: (source: BoardSource, truckId: string, button: HTMLButtonElement) => void;
}) {
  return <details data-board-choices className="mt-2 text-xs text-zinc-700">
    <summary className={summaryClass}>Elegir camión</summary>
    <div className="mt-1 flex flex-wrap gap-1.5">
      {INITIAL_DISPATCH_BOARD_TRUCKS.map(truck => <button key={truck.id} type="button" className={boardButtonClass}
        onClick={event => onAssign(source, truck.id, event.currentTarget)}>A {truck.code}</button>)}
    </div>
  </details>;
}


function TruckContents({ truck, ledger, allocations, onCancel, onEdit }: {
  truck: (typeof INITIAL_DISPATCH_BOARD_TRUCKS)[number];
  ledger: BoardLedger;
  allocations: readonly PartialAllocation[];
  onCancel: () => void;
  onEdit: (allocation: PartialAllocation, source: HTMLButtonElement) => void;
}) {
  const assigned = boardTruckLoad(ledger, truck.id);
  const capacity = truck.nominalCapacityEquivalentCrates;
  const available = assigned === null ? null : capacity - assigned;
  return <>
    <p className="text-xs font-semibold text-zinc-950">{assigned === null ? 'Carga sin acreditar' : `${displayEquivalentCrates(assigned)} / ${displayEquivalentCrates(capacity)} jabas eq.`}</p>
    {assigned !== null && <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-zinc-200" role="meter" aria-label={`Capacidad ${truck.code}`}
      aria-valuemin={0} aria-valuemax={capacity} aria-valuenow={Math.min(assigned, capacity)}>
      <div className="h-full bg-cyan-700" style={{ width: `${Math.min(100, assigned / capacity * 100)}%` }} />
    </div>}
    <p className="mt-1.5 text-xs font-semibold text-zinc-900">Disponible: {available === null ? 'sin acreditar' : `${displayEquivalentCrates(available)} jabas eq.`}</p>
    <div className="mt-3 border-t border-zinc-300 pt-2">
      <p className="text-xs font-bold text-zinc-700">Pedidos en el camión</p>
      {allocations.length === 0 ? <p className="mt-1 text-xs text-zinc-700">Sin pedidos asignados.</p> : <ul className="mt-1 divide-y divide-zinc-200">
        {allocations.map(allocation => {
          const order = INITIAL_DISPATCH_BOARD_ORDERS.find(item => item.id === allocation.orderId);
          const line = ledger.lines.find(item => item.orderId === allocation.orderId && item.lineId === allocation.lineId);
          const crates = equivalentCrates({ confirmedQuantity: allocation.quantity, birdsPerCrate: order?.birdsPerCrate });
          return <li key={allocation.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-xs">
            <div><p className="font-semibold text-zinc-950">{order?.customer}</p><p className="text-zinc-700">{order?.code} · {allocation.quantity} aves · {crates === null ? 'Dato incompleto' : `${displayEquivalentCrates(crates)} jabas eq.`}</p>
              {line && <p className="text-zinc-700">{line.supplier} · {line.product}</p>}</div>
            <button type="button" aria-label={`Ajustar ${order?.code} en ${truck.code} · ${line?.supplier ?? allocation.lineId} · ${allocation.quantity} aves`}
              className={boardButtonClass} onClick={event => onEdit(allocation, event.currentTarget)}>Ajustar</button>
          </li>;
        })}
      </ul>}
    </div>
    {allocations.length > 0 && <button type="button" onClick={onCancel} className={`mt-2 ${boardButtonClass}`}><PackageCheck className="size-4" aria-hidden="true" /> Cancelar asignación del camión</button>}
  </>;
}
