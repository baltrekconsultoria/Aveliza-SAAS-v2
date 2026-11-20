import { WarehouseT2PartialDispatch } from './WarehouseT2PartialDispatch';
import { WarehouseT2BoardPartial, WarehouseT2BoardReduction, boardButtonClass } from './WarehouseT2BoardPartial';
import { boardCapacityExcess, boardCapacityPreview, boardEntry, boardCrateSummary, boardInputQuantity, boardLineEquivalentCrates, boardOverloadAcknowledged, boardPendingLines, boardSourceEntries, boardTruckLoad, commitBoardEntries, getAssignmentLimit, undoBoardAssignment, BOARD_PROJECTION_ID, type BoardCapacityPreview, type BoardInputUnit, type BoardLedger, type BoardLine, type BoardSource } from './warehouseT2BoardLedger';
import { availableQuantity, reducePartial, removePartial, type PartialAllocation } from './warehouseT2PartialDispatchModel';
import type { Dispatch, SetStateAction } from 'react';
import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { ArrowDown, ArrowUp, ClipboardList, GripVertical, MapPin, MoveVertical, Package, PackageCheck, RotateCcw, Truck } from "lucide-react";
import { INITIAL_DISPATCH_BOARD_ORDERS, INITIAL_DISPATCH_BOARD_TRUCKS, displayEquivalentCrates, type DispatchBoardOrder } from "./warehouseT2DispatchBoardModel";
import { dispatchZoneAccent, moveDispatchBoardOrderToDrop, moveDispatchBoardZoneToDrop, orderDispatchBoardOrders, orderDispatchBoardZoneNames, stepDispatchBoardOrder, stepDispatchBoardZone, type DispatchBoardSequence, type DispatchSequencePosition } from "./warehouseT2DispatchSequenceModel";
import { DispatchDataWarning, DispatchLineQuantity, DispatchZoneBadge, WarehouseT2DispatchDetail, type DispatchDetailSelection } from './WarehouseT2DispatchDetail';

type AssignmentEditor = {
  kind: 'assign'; source: BoardSource; line: BoardLine; truckId: string; initialAmount: string; amount: string;
  unit: BoardInputUnit; error: string; operationId: string; fullOrder?: boolean; acknowledged: BoardCapacityPreview | null;
};
type BoardEditor =
  | AssignmentEditor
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
  const rows = boardPendingLines(ledger, source).map(({ line, pending }) => ({ line, quantity: pending }));
  const preview = boardCapacityPreview(ledger, truckId, rows);
  if (preview) return source.kind !== 'line' && preview.excess === 0 ? 'complete' : 'partial';
  return rows.some(row => boardCapacityPreview(ledger, truckId, [row])) ? 'partial' : 'incomplete';
}

type BoardDrag = { kind: "zone" | "order"; id: string; zone: string; label: string; pointerId: number; targetId?: string; targetLabel?: string; position?: DispatchSequencePosition };
const handleClass = "inline-flex min-h-11 min-w-11 touch-none shrink-0 cursor-grab items-center justify-center rounded border border-cyan-700 bg-cyan-50 text-cyan-950 outline-none hover:bg-cyan-100 focus-visible:ring-2 focus-visible:ring-cyan-700 focus-visible:ring-offset-2";
const stepClass = "inline-flex min-h-11 min-w-11 items-center justify-center rounded border border-zinc-300 bg-white text-zinc-900 outline-none hover:border-cyan-700 hover:bg-cyan-50 focus-visible:ring-2 focus-visible:ring-cyan-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";
const dropMark = (drag: BoardDrag | null, kind: BoardDrag["kind"], id: string) => drag?.kind === kind && drag.targetId === id ? drag.position === "before" ? "border-t-4 border-t-cyan-700" : "border-b-4 border-b-cyan-700" : "";

export function WarehouseT2SharedDispatchBoard({ sequence, onSequenceChange, onRestoreSequence, session }: { sequence: DispatchBoardSequence; onSequenceChange(next: DispatchBoardSequence): void; onRestoreSequence(): void; session: { ledger: BoardLedger; setLedger: Dispatch<SetStateAction<BoardLedger>> } }) {
  const [assignmentDrag, setAssignmentDrag] = useState<{ source: BoardSource; truckId: string | null; mode: 'pointer' | 'keyboard' } | null>(null);
  const assignmentRef = useRef<{ source: BoardSource; pointerId: number; x: number; y: number } | null>(null);
  const [editor, setEditor] = useState<BoardEditor | null>(null);
  const [partialOrder, setPartialOrder] = useState<string | null>(null);
  const [submission, setSubmission] = useState<{ firstId: string; truckId: string; message: string } | null>(null);
  const focusSource = useRef<HTMLButtonElement | null>(null);
  const truckTargets = useRef<Record<string, HTMLElement | null>>({});
  const [fixtureMode, setFixtureMode] = useState(false);
  const [truckOrder, setTruckOrder] = useState(() => INITIAL_DISPATCH_BOARD_TRUCKS.map(truck => truck.id));
  const moveTruck = (id: string, delta: number) => setTruckOrder(current => { const i = current.indexOf(id), j = i + delta; if (j < 0 || j >= current.length) return current; const next = [...current]; [next[i], next[j]] = [next[j], next[i]]; return next; });
  const allocationId = useRef(0);

  const pendingByOrder = useMemo(() => new Map(INITIAL_DISPATCH_BOARD_ORDERS.map(order => [
    order.id, boardPendingLines(session.ledger, { kind: 'order', id: order.id }),
  ])), [session.ledger]);
  const orders = INITIAL_DISPATCH_BOARD_ORDERS.filter(order => pendingByOrder.get(order.id)?.length);
  const [detail, setDetail] = useState<DispatchDetailSelection | null>({ kind: 'order', id: INITIAL_DISPATCH_BOARD_ORDERS[0].id });
  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [drag, setDrag] = useState<BoardDrag | null>(null);
  const [notice, setNotice] = useState("");
  const dragRef = useRef<BoardDrag | null>(null);


  const assignment = editor?.kind === 'assign' ? editor : null;
  const editorRows = assignment ? boardPendingLines(session.ledger, assignment.source) : [];
  const linePending = editorRows.find(({ line }) => line === assignment?.line)?.pending ?? 0;
  const draftQuantity = assignment ? boardInputQuantity(assignment.line, assignment.unit, Number(assignment.amount)) : null;
  const proposedRows = assignment?.fullOrder
    ? editorRows.map(({ line, pending }) => ({ line, quantity: pending }))
    : assignment && draftQuantity !== null && draftQuantity <= linePending ? [{ line: assignment.line, quantity: draftQuantity }] : [];
  const capacityPreview = assignment ? boardCapacityPreview(session.ledger, assignment.truckId, proposedRows) : null;
  const acknowledgesOverload = !!capacityPreview && boardOverloadAcknowledged(capacityPreview, assignment?.acknowledged);
  const hasDraft = Boolean(editor && (editor.amount !== '' && editor.amount !== editor.initialAmount || acknowledgesOverload));
  const keepDraft = () => {
    if (hasDraft) setNotice('Confirme, limpie o cancele el borrador antes de cambiar de asignación.');
    return hasDraft;
  };

  useEffect(() => {
    if (!submission) return;
    setSubmission(null);
    if (session.ledger.allocations.some(entry => entry.id === submission.firstId)) {
      setEditor(null);
      setNotice(submission.message);
      truckTargets.current[submission.truckId]?.focus({ preventScroll: true });
    } else {
      const message = 'Cambió el saldo o la carga del camión. Revise la asignación y vuelva a confirmar.';
      setNotice(message);
      setEditor(current => current?.kind === 'assign' ? { ...current, acknowledged: null, error: message } : current);
    }
  }, [session.ledger, submission]);

  const queueAssignment = (entries: readonly PartialAllocation[], message: string, acknowledged?: BoardCapacityPreview) => {
    if (submission || !entries.length) return;
    setSubmission({ firstId: entries[0].id, truckId: entries[0].truckId, message });
    session.setLedger(current => commitBoardEntries(current, entries, acknowledged));
  };

  const closeEditor = (message: string, truckId?: string) => {
    setEditor(null);
    setNotice(message);
    const fallback = truckId && truckTargets.current[truckId];
    if (fallback) fallback.focus({ preventScroll: true });
    else focusSource.current?.focus({ preventScroll: true });
  };

  const selectPartialLine = (next: AssignmentEditor, line: BoardLine, pending: number, suggest = true) => {
    const { truckId } = next;
    const limit = suggest ? getAssignmentLimit(session.ledger, line, truckId, pending) : 0;
    const amount = limit ? String(limit) : '';
    setEditor({ ...next, line, initialAmount: amount, amount, unit: line.unit, acknowledged: null, error: '' });
  };

  const assignToTruck = (source: BoardSource, truckId: string, partialOnly = false) => {
    if (submission || keepDraft()) return;
    setPartialOrder(null);
    setDetail({ kind: 'truck', id: truckId });
    const operationId = `board-${Date.now()}-${++allocationId.current}`;
    const rows = boardPendingLines(session.ledger, source);
    const fullPreview = boardCapacityPreview(session.ledger, truckId, rows.map(({ line, pending }) => ({ line, quantity: pending })));
    if (!partialOnly && source.kind !== 'line' && fullPreview && fullPreview.excess === 0) {
      queueAssignment(boardSourceEntries(session.ledger, source, truckId, operationId), `${sourceLabel(source)} · asignación completa.`);
      return;
    }
    const selected = rows.find(({ line, pending }) => boardCapacityPreview(session.ledger, truckId, [{ line, quantity: pending }])) ?? rows[0];
    if (!selected) { closeEditor('No quedan cantidades pendientes para asignar.'); return; }
    const fullOrder = !partialOnly && source.kind === 'order' && fullPreview && fullPreview.excess > 0 ? true : undefined;
    selectPartialLine({
      kind: 'assign', source, truckId, line: selected.line, unit: selected.line.unit, operationId,
      fullOrder, acknowledged: null, initialAmount: '', amount: '', error: '',
    }, selected.line, selected.pending, !partialOnly);
    setNotice('');
  };

  const selectSource = (source: BoardSource) => {
    if (source.kind === 'zone') setSelectedZone(source.id);
    setDetail({ kind: source.kind === 'zone' ? 'zone' : 'order', id: source.id });
  };

  const focusTruck = (truckId: string) => {
    truckTargets.current[truckId]?.querySelector<HTMLButtonElement>('[data-dispatch-truck-select]')?.focus();
  };

  const selectTruck = (id: string) => {
    if (assignmentDrag?.mode === 'keyboard') {
      setAssignmentDrag(null);
      assignToTruck(assignmentDrag.source, id);
    } else setDetail({ kind: 'truck', id });
  };

  const truckAt = (element: Element | null) =>
    element?.closest<HTMLElement>('[data-assignment-truck]')?.dataset.assignmentTruck ?? null;

  const startAssignment = (event: ReactPointerEvent<HTMLButtonElement>, source: BoardSource) => {
    if (assignmentRef.current || (event.pointerType === 'mouse' && event.button !== 0)) return;
    setPartialOrder(null);
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    focusSource.current = event.currentTarget;
    assignmentRef.current = { source, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    setAssignmentDrag({ source, truckId: null, mode: 'pointer' });
    setNotice(`Suelte ${sourceLabel(source)} sobre un camión.`);
  };

  const moveAssignment = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const current = assignmentRef.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const truckId = truckAt(document.elementFromPoint(event.clientX, event.clientY));
    setAssignmentDrag(previous => previous?.truckId === truckId ? previous : { source: current.source, truckId, mode: 'pointer' });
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
      selectSource(current.source);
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
    onClick: (event: ReactMouseEvent<HTMLButtonElement>) => { if (event.detail === 0) selectSource(source); },
    onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (event.key === 'Escape') cancelAssignmentDrag(event.currentTarget);
      if (event.key !== 'Enter' || !event.shiftKey || keepDraft()) return;
      event.preventDefault();
      focusSource.current = event.currentTarget;
      setAssignmentDrag({ source, truckId: truckOrder[0], mode: 'keyboard' });
      setNotice(`${sourceLabel(source)} · Use las flechas para recorrer los camiones y Enter para soltar.`);
      focusTruck(truckOrder[0]);
    },
  });

  const confirmAssignment = () => {
    if (!assignment || submission) return;
    if (!proposedRows.length || !capacityPreview) {
      const error = assignment.fullOrder ? 'El saldo completo ya no se puede asignar. Revise las líneas pendientes.'
        : draftQuantity === null ? `Ingrese un número entero positivo de ${assignment.unit}.`
          : draftQuantity > linePending ? `La cantidad supera el saldo pendiente de ${linePending} ${assignment.line.unit}.`
            : 'Faltan datos para calcular la carga de esta línea.';
      setEditor({ ...assignment, error });
      return;
    }
    if (capacityPreview.excess > 0 && !acknowledgesOverload) {
      setEditor({ ...assignment, error: 'Confirme que acepta la sobrecarga para continuar.' });
      return;
    }
    const entries = proposedRows.map(({ line, quantity }, index) =>
      boardEntry(line, assignment.truckId, `${assignment.operationId}-${index}`, quantity));
    const message = assignment.fullOrder ? `${sourceLabel(assignment.source)} · asignación completa.`
      : `Asignación confirmada: ${draftQuantity} ${assignment.line.unit}.`;
    queueAssignment(entries, message, assignment.acknowledged ?? undefined);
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
    closeEditor(remove ? 'Asignación retirada. Las cantidades volvieron al saldo pendiente.' : `Asignación reducida a ${quantity} ${allocation.unit}.`, editor.truckId);
  };


  const zoneNames = orderDispatchBoardZoneNames([...new Set(orders.map(order => order.zone))], sequence);
  const zones = zoneNames.map(name => {
    const zoneOrders = orders.filter(order => order.zone === name);
    const rows = zoneOrders.flatMap(order => pendingByOrder.get(order.id) ?? []);
    return {
      name, customerCount: new Set(zoneOrders.map(order => order.customer)).size, orderCount: zoneOrders.length,
      ...boardCrateSummary(rows.map(({ line, pending }) => ({ line, quantity: pending }))),
    };
  });
  const pending = orderDispatchBoardOrders(orders, sequence);
  const visibleOrders = selectedZone ? pending.filter((order) => order.zone === selectedZone) : pending;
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
    setDragState(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (cancelled || !current.targetId || !current.position) { setNotice(`Arrastre cancelado: ${current.label} conserva su posición.`); return; }
    onSequenceChange(current.kind === "zone" ? moveDispatchBoardZoneToDrop(sequence, current.id, current.targetId, current.position) : moveDispatchBoardOrderToDrop(sequence, current.zone, current.zone, current.id, current.targetId, current.position));
    setNotice(`${current.label} reordenado ${current.position === "before" ? "antes" : "después"} de ${current.targetLabel}.`);
  };
  const dragHandlers = (next: Omit<BoardDrag, "pointerId">) => ({
    onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => beginDrag(event, next), onPointerMove: updateDrag,
    onPointerUp: (event: ReactPointerEvent<HTMLButtonElement>) => finishDrag(event),
    onLostPointerCapture: (event: ReactPointerEvent<HTMLButtonElement>) => finishDrag(event, true), onPointerCancel: (event: ReactPointerEvent<HTMLButtonElement>) => finishDrag(event, true),
    onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => { if (event.key === "Escape" && dragRef.current) { setDragState(null); setNotice(`Arrastre cancelado: ${next.label} conserva su posición.`); } },
  });
  const stepZone = (zone: string, direction: -1 | 1) => { onSequenceChange(stepDispatchBoardZone(sequence, zone, direction, zoneNames)); setNotice(`${zone} movida ${direction === -1 ? "hacia arriba" : "hacia abajo"}.`); };
  const stepOrder = (order: DispatchBoardOrder, direction: -1 | 1) => { onSequenceChange(stepDispatchBoardOrder(sequence, order.zone, order.id, direction, visibleOrders.filter((item) => item.zone === order.zone).map((item) => item.id))); setNotice(`${order.code} movido ${direction === -1 ? "hacia arriba" : "hacia abajo"} dentro de ${order.zone}.`); };
  const restoreSequence = () => { onRestoreSequence(); setNotice("Orden restaurado. Las asignaciones a camiones no cambian."); };

  return <section className="flex min-w-0 flex-1 flex-col gap-3 text-zinc-950" aria-labelledby="dispatch-board-title"
    onKeyDown={event => {
      if (event.key !== 'Escape' || assignmentDrag?.mode !== 'keyboard') return;
      setAssignmentDrag(null);
      setNotice('Arrastre cancelado.');
      focusSource.current?.focus({ preventScroll: true });
    }}>
    <header className="rounded-xl border border-zinc-300 bg-white px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-cyan-50 text-cyan-900"><ClipboardList className="size-5" aria-hidden="true" /></span>
          <div>
            <h2 id="dispatch-board-title" className="text-lg font-bold">Tablero de despacho T2</h2>
            <p className="text-xs text-zinc-700">Arrastra una zona, pedido o línea a un camión. Toca una tarjeta para consultar su detalle.</p>
            <p id="dispatch-keyboard-help" className="sr-only">Mayús más Enter inicia la asignación con teclado. Usa las flechas para recorrer los camiones y Enter para soltar.</p>
          </div>
        </div>
        <button type="button" onClick={restoreSequence} className={boardButtonClass}><RotateCcw className="size-4" aria-hidden="true" /> Restaurar orden</button>
      </div>
      <p role="status" className="min-h-4 px-1 pt-0.5 text-xs font-semibold text-cyan-900">{notice}</p>
    </header>
    <div className="dispatch-board-grid">
      <section className="dispatch-board-lane" aria-labelledby="zones-title">
        <header className="dispatch-board-lane-heading">
          <h3 id="zones-title" className="flex items-center gap-2 text-base font-bold"><MapPin className="size-4 text-cyan-900" aria-hidden="true" />Zona</h3>
          <span className="text-xs text-zinc-600">{zones.length} pendientes</span>
        </header>
        <div className="dispatch-board-lane-body">
          {zones.map((zone, index) => {
            const source = { kind: 'zone', id: zone.name } as const;
            const selected = selectedZone === zone.name;
            return <article key={zone.name} data-assignment-source="zone" data-board-drag-kind="zone" data-board-drag-id={zone.name} data-board-drag-label={zone.name}
              className={`min-w-0 rounded-lg border border-l-4 p-2 ${dispatchZoneAccent(zone.name).stripe} ${selected ? 'border-cyan-600 bg-cyan-50' : 'border-zinc-300 bg-white'} ${dropMark(drag, 'zone', zone.name)}`}>
              <button type="button" aria-label={`Arrastrar encabezado de ${zone.name} a camión`} aria-pressed={selected} aria-describedby="dispatch-keyboard-help"
                {...assignmentHandlers(source)} className="flex min-h-11 w-full min-w-0 touch-none cursor-grab items-start gap-1.5 rounded px-1 py-1 text-left hover:bg-cyan-50 focus-visible:outline-2 focus-visible:outline-cyan-700 active:cursor-grabbing">
                <GripVertical className="mt-1 size-4 shrink-0 text-cyan-800" aria-hidden="true" />
                <span className="min-w-0">
                  <DispatchZoneBadge zone={zone.name} />
                  <span className="mt-1 block text-xs text-zinc-700">{zone.customerCount} {zone.customerCount === 1 ? "cliente" : "clientes"} · {zone.orderCount} {zone.orderCount === 1 ? "pedido" : "pedidos"}</span>
                  <span className="block text-xs font-semibold text-zinc-950">{displayEquivalentCrates(zone.crates)} jabas eq. {zone.incomplete ? 'conocidas' : 'pendientes'}</span>
                  {zone.incomplete && <DispatchDataWarning>Dato incompleto: falta aves/jaba</DispatchDataWarning>}
                </span>
              </button>
              <div className="mt-1.5 flex flex-wrap items-center gap-1 border-t border-zinc-200 pt-1.5">
                <button type="button" aria-label={`Arrastrar zona ${zone.name}`} title="Reordenar zona"
                  {...dragHandlers({ kind: 'zone', id: zone.name, zone: zone.name, label: zone.name })} className={handleClass}><MoveVertical className="size-4" aria-hidden="true" /></button>
                <button type="button" aria-label={`Subir zona ${zone.name}`} disabled={index === 0} onClick={() => stepZone(zone.name, -1)} className={stepClass}><ArrowUp className="size-4" aria-hidden="true" /></button>
                <button type="button" aria-label={`Bajar zona ${zone.name}`} disabled={index === zones.length - 1} onClick={() => stepZone(zone.name, 1)} className={stepClass}><ArrowDown className="size-4" aria-hidden="true" /></button>
                <button type="button" aria-label={`Filtrar pedidos de ${zone.name}`} aria-pressed={selected}
                  onClick={() => selected ? setSelectedZone(null) : selectSource(source)}
                  className="min-h-11 rounded px-1 text-xs font-semibold text-cyan-900 underline hover:bg-cyan-100 focus-visible:outline-2 focus-visible:outline-cyan-700">Filtrar</button>
              </div>
            </article>;
          })}
          {zones.length === 0 && <p className="p-3 text-sm text-zinc-700">No quedan zonas pendientes.</p>}
        </div>
      </section>
      <section className="dispatch-board-lane" aria-labelledby="customers-title">
        <header className="dispatch-board-lane-heading">
          <h3 id="customers-title" className="flex items-center gap-2 text-base font-bold"><Package className="size-4 text-cyan-900" aria-hidden="true" />Pedido</h3>
          <span className="text-xs text-zinc-600" aria-live="polite">{selectedZone && `${selectedZone} · `}{visibleOrders.length} {visibleOrders.length === 1 ? 'pendiente' : 'pendientes'}</span>
          {selectedZone && <button type="button" onClick={() => setSelectedZone(null)} className="min-h-11 rounded px-2 text-xs font-semibold text-cyan-900 underline focus-visible:outline-2 focus-visible:outline-cyan-700">Ver todos</button>}
        </header>
        <div className="dispatch-board-lane-body">
          {visibleOrders.map(order => {
            const rows = pendingByOrder.get(order.id) ?? [];
            const summary = boardCrateSummary(rows.map(({ line, pending }) => ({ line, quantity: pending })));
            const quantities = (['aves', 'jabas'] as const).flatMap(unit => {
              const quantity = rows.reduce((sum, row) => sum + (row.line.unit === unit ? row.pending : 0), 0);
              return quantity ? [`${quantity} ${unit}`] : [];
            });
            const siblings = visibleOrders.filter(item => item.zone === order.zone);
            const index = siblings.indexOf(order);
            const source = { kind: 'order', id: order.id } as const;
            const selected = detail?.kind === 'order' && order.id === detail.id;
            return <article key={order.id} data-assignment-source="order" data-board-drag-kind="order" data-board-drag-id={order.id} data-board-drag-zone={order.zone}
              data-board-drag-label={`${order.customer} (${order.code})`}
              className={`min-w-0 rounded-lg border border-l-4 p-2 ${dispatchZoneAccent(order.zone).stripe} ${selected ? 'border-cyan-600 bg-cyan-50' : 'border-zinc-300 bg-white'} ${dropMark(drag, "order", order.id)}`}>
              <div className="flex flex-wrap items-center gap-1">
                <button type="button" aria-label={`Arrastrar ${order.code} a camión`} aria-pressed={selected} aria-describedby="dispatch-keyboard-help"
                  {...assignmentHandlers(source)}
                  className="flex min-h-11 min-w-28 flex-1 touch-none cursor-grab items-center gap-1.5 rounded-md px-1 text-left hover:bg-cyan-50 focus-visible:outline-2 focus-visible:outline-cyan-700 active:cursor-grabbing">
                  <GripVertical className="size-4 shrink-0 text-cyan-800" aria-hidden="true" />
                  <span className="min-w-0">
                    <strong className="block text-sm leading-tight">{order.customer}</strong>
                    <span className="block text-xs text-zinc-700">{order.code} · {order.deliveryTime}</span>
                  </span>
                </button>
                <div className="flex gap-0.5">
                  <button type="button" aria-label={`Arrastrar pedido ${order.code}`} title="Reordenar pedido dentro de su zona"
                    {...dragHandlers({ kind: "order", id: order.id, zone: order.zone, label: order.code })} className={handleClass}><MoveVertical className="size-4" aria-hidden="true" /></button>
                  <button type="button" aria-label={`Subir pedido ${order.code}`} disabled={index === 0} onClick={() => stepOrder(order, -1)} className={stepClass}><ArrowUp className="size-4" aria-hidden="true" /></button>
                  <button type="button" aria-label={`Bajar pedido ${order.code}`} disabled={index === siblings.length - 1} onClick={() => stepOrder(order, 1)} className={stepClass}><ArrowDown className="size-4" aria-hidden="true" /></button>
                </div>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 px-1">
                <DispatchZoneBadge zone={order.zone} />
                <span className="text-xs font-semibold text-zinc-800">Pendiente {quantities.join(' + ')}</span>
                {summary.incomplete
                  ? <DispatchDataWarning>Dato incompleto: falta aves/jaba</DispatchDataWarning>
                  : <span className="ml-auto text-xs font-semibold tabular-nums text-zinc-700">{displayEquivalentCrates(summary.crates)} jabas eq.</span>}
              </div>
              <button type="button" aria-label={`Asignar parte de ${order.code}`} aria-expanded={partialOrder === order.id}
                className={`mt-1 ${boardButtonClass}`} onClick={event => {
                  if (keepDraft()) return;
                  focusSource.current = event.currentTarget;
                  setPartialOrder(current => current === order.id ? null : order.id);
                }}>Asignar parte</button>
              {partialOrder === order.id && <fieldset className="mt-2 flex flex-wrap gap-1 rounded-md border border-cyan-700 p-2"
                onKeyDown={event => {
                  if (event.key !== 'Escape') return;
                  setPartialOrder(null);
                  focusSource.current?.focus({ preventScroll: true });
                }}>
                <legend className="px-1 text-xs font-semibold">Asignación parcial · elegir camión</legend>
                {truckOrder.map((id, truckIndex) => <button key={id} type="button" autoFocus={truckIndex === 0} className={boardButtonClass}
                  onClick={() => assignToTruck(source, id, true)}>{INITIAL_DISPATCH_BOARD_TRUCKS.find(truck => truck.id === id)?.code}</button>)}
                <button type="button" className={boardButtonClass} onClick={() => {
                  setPartialOrder(null);
                  focusSource.current?.focus({ preventScroll: true });
                }}>Cancelar elección</button>
              </fieldset>}
              <ul className="mt-1.5 space-y-1 border-t border-zinc-200 pt-1.5" aria-label={`Líneas de ${order.code}`}>
                {rows.map(({ line, pending: remaining }) => {
                  const lineSource = { kind: 'line', id: order.id, lineId: line.lineId } as const;
                  const activeLine = editor?.kind === 'assign' && !editor.fullOrder && editor.line.orderId === order.id && editor.line.lineId === line.lineId;
                  return <li key={line.lineId} data-assignment-source="line">
                    <button type="button" aria-label={`Arrastrar línea de ${line.supplier} en ${order.code}${line.birdType ? ' · ' + line.birdType : ''}`}
                      aria-describedby="dispatch-keyboard-help" {...assignmentHandlers(lineSource)}
                      className={`flex min-h-11 w-full touch-none cursor-grab flex-wrap items-center gap-x-1.5 rounded-md border border-zinc-200 px-1.5 py-1 text-left hover:border-cyan-700 focus-visible:outline-2 focus-visible:outline-cyan-700 active:cursor-grabbing ${activeLine ? 'bg-cyan-100' : 'bg-zinc-50'}`}>
                      <GripVertical className="size-3.5 shrink-0 text-cyan-800" aria-hidden="true" />
                      <span className="min-w-0 flex-1 text-xs">
                        <strong className="block">{line.supplier}</strong>
                        {line.birdType ? <span className="text-zinc-700">{line.product}</span> : <DispatchDataWarning>Tipo de ave sin informar</DispatchDataWarning>}
                      </span>
                      <DispatchLineQuantity line={line} quantity={remaining} />
                    </button>
                  </li>;
                })}
              </ul>
            </article>;
          })}
          {visibleOrders.length === 0 && <p className="p-3 text-sm text-zinc-700">No hay pedidos pendientes en esta vista.</p>}
        </div>
      </section>
      <section className="dispatch-board-lane" aria-labelledby="trucks-title">
        <header className="dispatch-board-lane-heading">
          <h3 id="trucks-title" className="flex items-center gap-2 text-base font-bold"><Truck className="size-4 text-cyan-900" aria-hidden="true" />Camión</h3>
          <span className="text-xs text-zinc-600">{truckOrder.length} unidades</span>
        </header>
        <div className="dispatch-board-lane-body">
        {truckOrder.map((id, index) => {
          const truck = INITIAL_DISPATCH_BOARD_TRUCKS.find(item => item.id === id)!;
          const allocations = session.ledger.allocations.filter(item => item.projectionId === BOARD_PROJECTION_ID && item.truckId === id);
          const active = editor?.truckId === id ? editor : null;
          const allocation = active?.kind === 'reduce' ? allocations.find(item => item.id === active.allocationId) : undefined;

          const editLine = active?.kind === 'assign' ? active.line : allocation && session.ledger.lines.find(line => line.orderId === allocation.orderId && line.lineId === allocation.lineId);
          const selectedOrder = INITIAL_DISPATCH_BOARD_ORDERS.find(order => order.id === editLine?.orderId);
          const pendingQuantity = editLine ? availableQuantity(session.ledger, editLine, 'total') ?? 0 : 0;
          const targetKind = assignmentDrag && dropKind(session.ledger, assignmentDrag.source, id);
          const canDrop = targetKind === 'complete' || targetKind === 'partial';
          const canUndo = session.ledger.lastAssignment?.truckId === id
            && allocations.some(entry => session.ledger.lastAssignment?.allocationIds.includes(entry.id));
          const isTarget = assignmentDrag?.truckId === id;
          const isSelected = detail?.kind === 'truck' && detail.id === id;
          const targetClass = isTarget
            ? canDrop ? 'border-emerald-700 bg-emerald-50 ring-2 ring-emerald-700' : 'border-amber-700 bg-amber-50 ring-2 ring-amber-700'
            : canDrop || active || isSelected ? 'border-cyan-700 bg-white' : 'border-zinc-300 bg-white';
          return <article key={id} data-assignment-truck={id} tabIndex={-1}
            ref={element => { truckTargets.current[id] = element; }}
            aria-label={truck.code} className={`min-w-0 scroll-m-2 rounded-lg border p-2.5 outline-none focus-visible:ring-2 focus-visible:ring-cyan-700 ${targetClass}`}>
            <div className="flex items-start justify-between gap-1">
              <button type="button" data-dispatch-truck-select aria-pressed={isSelected} onClick={() => selectTruck(id)}
                onFocus={() => setAssignmentDrag(current => current?.mode === 'keyboard' && current.truckId !== id ? { ...current, truckId: id } : current)}
                onKeyDown={event => {
                  if (assignmentDrag?.mode !== 'keyboard' || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
                  event.preventDefault();
                  focusTruck(truckOrder[(index + truckOrder.length + (event.key === 'ArrowDown' ? 1 : -1)) % truckOrder.length]);
                }}
                className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md px-1 text-left hover:bg-cyan-50 focus-visible:outline-2 focus-visible:outline-cyan-700">
                <Truck className="size-4 shrink-0 text-cyan-900" aria-hidden="true" />
                <span><strong className="block text-sm">{truck.code}</strong>{truck.plate && <span className="block text-xs text-zinc-600">{truck.plate}</span>}</span>
              </button>
              <div className="flex gap-1">
                <button type="button" aria-label={`Subir ${truck.code}`} title="Subir camión" disabled={index === 0} onClick={() => moveTruck(id, -1)} className={stepClass}><ArrowUp className="size-4" aria-hidden="true" /></button>
                <button type="button" aria-label={`Bajar ${truck.code}`} title="Bajar camión" disabled={index === truckOrder.length - 1} onClick={() => moveTruck(id, 1)} className={stepClass}><ArrowDown className="size-4" aria-hidden="true" /></button>
              </div>
            </div>
            <p className={`my-1 rounded-md border border-dashed px-2 py-1 text-xs font-semibold ${assignmentDrag && !canDrop ? 'border-amber-600 bg-amber-50 text-amber-950' : 'border-cyan-300 bg-cyan-50 text-cyan-950'}`}>
              {assignmentDrag ? canDrop ? targetKind === 'complete' ? 'Soltar para asignar completo' : 'Soltar para asignar en parte' : 'Sin cantidad asignable' : 'Suelte aquí zona, pedido o línea'}
            </p>
            <TruckContents truck={truck} ledger={session.ledger} allocations={allocations}
              onEdit={(item, source) => {
                if (keepDraft()) return;
                focusSource.current = source;
                setDetail({ kind: 'truck', id });
                setNotice('');
                const amount = String(item.quantity);
                setEditor({ kind: 'reduce', allocationId: item.id, truckId: id, initialAmount: amount, amount, error: '' });
              }}
              onCancel={() => {
                if (keepDraft()) return;
                session.setLedger(current => ({ ...current, allocations: current.allocations.filter(item => item.truckId !== id || item.projectionId !== BOARD_PROJECTION_ID) }));
                if (active) closeEditor('Asignaciones del camión retiradas.', id);
              }} />

            {canUndo && <button type="button" className={`mt-2 ${boardButtonClass}`} onClick={() => {
              if (keepDraft()) return;
              session.setLedger(undoBoardAssignment);
              closeEditor('Asignación deshecha. Las cantidades volvieron al saldo pendiente.', id);
            }}>Deshacer asignación</button>}
            {active?.kind === 'assign' && selectedOrder && <div key={`${active.line.orderId}-${active.line.lineId}`}><WarehouseT2BoardPartial
              order={selectedOrder} truckCode={truck.code} line={active.line} pending={linePending}
              canAssignLine={linePending > 0 && boardCapacityPreview(session.ledger, id, [{ line: active.line, quantity: 1 }]) !== null}
              capacity={capacityPreview} acknowledged={acknowledgesOverload} fullOrder={active.fullOrder}
              amount={active.amount} error={active.error} unit={active.unit} hasDraft={hasDraft}
              choices={active.source.kind === 'line' ? undefined : editorRows}
              onChooseLine={index => {
                const row = editorRows[index];
                if (row) selectPartialLine(active, row.line, row.pending);
              }}
              onFullOrder={fullOrder => setEditor({ ...active, fullOrder, acknowledged: null, error: '' })}
              onAcknowledge={checked => setEditor({ ...active, acknowledged: checked ? capacityPreview : null, error: '' })}
              onUnit={unit => setEditor({ ...active, unit, initialAmount: '', amount: '', acknowledged: null, error: '' })}
              onAmount={amount => setEditor({ ...active, amount, acknowledged: null, error: '' })} onConfirm={confirmAssignment}
              onCancel={() => closeEditor('Asignación cancelada.')} /></div>}
            {active?.kind === 'reduce' && allocation && selectedOrder && editLine && <div key={allocation.id}><WarehouseT2BoardReduction
              allocation={allocation} order={selectedOrder} truckCode={truck.code} line={editLine} pending={pendingQuantity} amount={active.amount} error={active.error}
              onAmount={amount => setEditor({ ...active, amount, error: '' })} onReduce={() => updateAllocation(false)} onRemove={() => updateAllocation(true)}
              onCancel={() => closeEditor('Ajuste cancelado.')} /></div>}
          </article>;
        })}
        </div>
      </section>
      <aside className="dispatch-board-lane" aria-labelledby="dispatch-detail-title">
        <header className="dispatch-board-lane-heading">
          <h3 id="dispatch-detail-title" className="flex items-center gap-2 text-base font-bold"><ClipboardList className="size-4 text-cyan-900" aria-hidden="true" />Detalle</h3>
        </header>
        <div className="dispatch-board-lane-body" aria-live="polite">
          <WarehouseT2DispatchDetail selection={detail} zones={zones} ledger={session.ledger} />
        </div>
      </aside>
    </div>
    <div className="space-y-2">
      <button type="button" aria-expanded={fixtureMode} aria-controls="partial-qa-fixture" title="Simulación independiente" onClick={() => setFixtureMode(current => !current)} className={boardButtonClass}>Asignación parcial QA</button>
      <div id="partial-qa-fixture" hidden={!fixtureMode}>{fixtureMode && <WarehouseT2PartialDispatch />}</div>
    </div>
  </section>;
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
  const available = assigned === null ? null : Math.max(0, capacity - assigned);
  const excess = assigned === null ? 0 : boardCapacityExcess(assigned, capacity);
  return <>
    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5"><p className="text-xs font-semibold text-zinc-950">{assigned === null ? 'Carga sin acreditar' : `${displayEquivalentCrates(assigned)} / ${displayEquivalentCrates(capacity)} jabas eq.`}</p>
      <p className={`text-xs font-semibold ${excess > 0 ? 'text-amber-900' : 'text-zinc-700'}`}>
        {available === null ? 'Disponible: sin acreditar' : excess > 0 ? `Sobrecarga: ${displayEquivalentCrates(excess)} jabas eq.` : `Disponible: ${displayEquivalentCrates(available)} jabas eq.`}
      </p>
    </div>
    {assigned !== null && <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-200" role="meter" aria-label={`Capacidad ${truck.code}`}
      aria-valuemin={0} aria-valuemax={capacity} aria-valuenow={Math.min(assigned, capacity)}>
      <div className={`h-full ${excess > 0 ? 'bg-amber-600' : 'bg-cyan-700'}`} style={{ width: `${Math.min(100, assigned / capacity * 100)}%` }} />
    </div>}
    {allocations.length === 0 ? <p className="mt-2 text-xs text-zinc-700">Sin pedidos asignados.</p> : <div className="mt-2 border-t border-zinc-300 pt-2">
      <p className="text-xs font-bold text-zinc-700">Pedidos en el camión</p>
      <ul className="mt-1 divide-y divide-zinc-200">
        {allocations.map(allocation => {
          const order = INITIAL_DISPATCH_BOARD_ORDERS.find(item => item.id === allocation.orderId);
          const line = ledger.lines.find(item => item.orderId === allocation.orderId && item.lineId === allocation.lineId);
          const crates = line ? boardLineEquivalentCrates(line, allocation.quantity) : null;
          return <li key={allocation.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-xs">
            <div><p className="font-semibold text-zinc-950">{order?.customer}</p><p className="text-zinc-700">{order?.code} · {allocation.quantity} {allocation.unit} · {crates === null ? 'Dato incompleto' : `${displayEquivalentCrates(crates)} jabas eq.`}</p>
              {line && <p className="text-zinc-700">{line.supplier} · {line.product}</p>}</div>
            <button type="button" aria-label={`Ajustar ${order?.code} en ${truck.code} · ${line?.supplier ?? allocation.lineId} · ${allocation.quantity} {allocation.unit}`}
              className={boardButtonClass} onClick={event => onEdit(allocation, event.currentTarget)}>Ajustar</button>
          </li>;
        })}
      </ul>
    </div>}
    {allocations.length > 0 && <button type="button" onClick={onCancel} className={`mt-2 ${boardButtonClass}`}><PackageCheck className="size-4" aria-hidden="true" /> Cancelar asignación del camión</button>}
  </>;
}
