import { useEffect, useMemo, useRef, useState } from "react";
import type { WarehouseT2QaTicket } from "./warehouseT2QaTicketModel";
import { calculateWarehouseT2QaTicketTotals } from "./warehouseT2QaTicketModel";
import { calculateWarehouseT2QaMovementHistorySummary, cancelWarehouseT2QaMovementDraft, createWarehouseT2QaMovementDraft, isWarehouseT2QaMovementFlowAllowed, linkWarehouseT2QaMovementTicket, registerWarehouseT2QaMovement, validateWarehouseT2QaMovementRegistration, warehouseT2QaMovementLocations, type WarehouseT2QaMovement, type WarehouseT2QaMovementLocationId, type WarehouseT2QaMovementRejectReason, type WarehouseT2QaMovementTicketSnapshot, type WarehouseT2QaMovementType } from "./warehouseT2QaMovementModel";

export interface WarehouseT2QaMovementsViewProps {
  tickets: readonly WarehouseT2QaTicket[];
  movements: readonly WarehouseT2QaMovement[];
  transition: WarehouseT2QaMovementTransition;
  onTransition: (action: WarehouseT2QaMovementAction) => void;
}

type WarehouseT2QaMovementOperation = "create" | "link" | "register" | "cancel";
export type WarehouseT2QaMovementAction =
  | { operation: "create"; requestId: string; input: Parameters<typeof createWarehouseT2QaMovementDraft>[1] }
  | { operation: "link"; requestId: string; tickets: readonly WarehouseT2QaTicket[]; input: Parameters<typeof linkWarehouseT2QaMovementTicket>[2] }
  | { operation: "register"; requestId: string; tickets: readonly WarehouseT2QaTicket[]; input: Parameters<typeof registerWarehouseT2QaMovement>[2] }
  | { operation: "cancel"; requestId: string; input: Parameters<typeof cancelWarehouseT2QaMovementDraft>[1] };
export interface WarehouseT2QaMovementTransition {
  movements: readonly WarehouseT2QaMovement[];
  requestId: string | null;
  operation: WarehouseT2QaMovementOperation | null;
  ok: boolean | null;
  reason: WarehouseT2QaMovementRejectReason | null;
}
export const initialWarehouseT2QaMovementTransition: WarehouseT2QaMovementTransition = { movements: [], requestId: null, operation: null, ok: null, reason: null };

/** Pure reducer: the model decides against the reducer's current collection. */
export function reduceWarehouseT2QaMovementTransition(current: WarehouseT2QaMovementTransition, action: WarehouseT2QaMovementAction): WarehouseT2QaMovementTransition {
  const result = action.operation === "create" ? createWarehouseT2QaMovementDraft(current.movements, action.input)
    : action.operation === "link" ? linkWarehouseT2QaMovementTicket(current.movements, action.tickets, action.input)
    : action.operation === "register" ? registerWarehouseT2QaMovement(current.movements, action.tickets, action.input)
    : cancelWarehouseT2QaMovementDraft(current.movements, action.input);
  return { movements: result.movements, requestId: action.requestId, operation: action.operation, ok: result.ok, reason: "reason" in result ? result.reason : null };
}

const locationLabels: Record<WarehouseT2QaMovementLocationId, string> = {
  TRANSITO_T1: "Tránsito T1", TEMPORAL_M1: "Temporal M1", FIJO_M1: "Fijo M1", TEMPORAL_PELADERO_M2: "Temporal Peladero M2", CAMARA_M7_1: "Cámara M7-1", CAMARA_M7_2: "Cámara M7-2", MOVIL_QA: "Móvil QA",
};
const typeLabels: Record<WarehouseT2QaMovementType, string> = { RECEPTION: "Recepción", TRANSFER: "Transferencia", DISPATCH: "Despacho" };
const statusLabels = { DRAFT: "Borrador", REGISTERED_QA: "Registrado QA", CANCELLED_QA: "Cancelado QA" } as const;
const reasonLabels: Record<WarehouseT2QaMovementRejectReason, string> = {
  duplicate_movement_id: "No fue posible generar un identificador único.", unknown_movement_type: "Selecciona un tipo de movimiento válido.", unknown_location: "Selecciona ubicaciones QA válidas.", same_origin_destination: "Origen y destino deben ser distintos.", flow_not_allowed: "La combinación de origen, destino y tipo no está permitida por el modelo QA.", dispatch_references_required: "Para un despacho indica ambas referencias sintéticas QA.", movement_not_found: "El movimiento ya no está disponible.", movement_not_draft: "Esta operación solo está permitida para borradores.", ticket_not_found: "El ticket vinculado no está disponible.", ticket_not_linked: "Vincula un ticket.", ticket_not_closed: "Cierra primero el ticket.", ticket_empty: "El ticket no tiene pesadas.", invalid_weighing: "Existen datos de pesada inválidos.", product_not_selected: "Hay pesadas sin producto.", container_not_selected: "Hay pesadas sin envase de catálogo válido.", tare_not_from_catalog: "Hay pesadas sin envase de catálogo.", capture_id_duplicate: "El ticket contiene una captura duplicada.", ticket_already_registered: "El ticket ya respalda otro movimiento registrado QA.", capture_already_registered: "Alguna captura ya fue utilizada en otro movimiento registrado QA.", invalid_cancellation_reason: "Indica un motivo de cancelación.",
};
export const presentWarehouseT2QaMovementTransitionMessage = (transition: WarehouseT2QaMovementTransition): string | null => {
  if (transition.ok === null || !transition.operation) return null;
  if (!transition.ok) return transition.reason ? reasonLabels[transition.reason] : null;
  return transition.operation === "create" ? "Borrador QA creado." : transition.operation === "link" ? "Ticket vinculado al borrador." : transition.operation === "register" ? "Movimiento registrado QA." : "Borrador cancelado QA.";
};
const formatDate = (value: string | null) => value ? new Date(value).toLocaleString() : "—";
const idForSession = () => typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `qa-movement-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export interface WarehouseT2QaHistoricalWeighingDetail {
  captureId: string;
  product: string;
  container: string;
  tareUnit: number;
  tareTotal: number;
  tareOrigin: "catalog" | "qa_default" | "manual";
  grossWeight: number;
  netWeight: number;
  crateCount: number;
  birdsPerCrate: number | null;
  actualBirds: number;
}

/** Presents only the immutable ticket snapshot captured at QA registration. */
export const presentWarehouseT2QaHistoricalWeighings = (ticketSnapshot: WarehouseT2QaMovementTicketSnapshot): readonly WarehouseT2QaHistoricalWeighingDetail[] =>
  ticketSnapshot.weighings.map(({ captureId, capturedSnapshot: capture }) => ({
    captureId,
    product: capture.product?.description ?? "Sin producto",
    container: capture.container.code ?? "Sin selección",
    tareUnit: capture.taraUnitaria,
    tareTotal: capture.taraTotal,
    tareOrigin: capture.container.mode === "catalog" ? "catalog" : capture.container.origin,
    grossWeight: capture.pesoBruto,
    netWeight: capture.pesoNeto,
    crateCount: capture.cantidadJabas,
    birdsPerCrate: capture.avesPorJaba,
    actualBirds: capture.avesReales,
  }));

export function WarehouseT2QaMovementsView({ tickets, movements, transition, onTransition }: WarehouseT2QaMovementsViewProps) {
  const [movementType, setMovementType] = useState<WarehouseT2QaMovementType>("RECEPTION");
  const [originId, setOriginId] = useState<WarehouseT2QaMovementLocationId>("TRANSITO_T1");
  const [destinationId, setDestinationId] = useState<WarehouseT2QaMovementLocationId>("TEMPORAL_M1");
  const [orderReference, setOrderReference] = useState(""); const [loadReference, setLoadReference] = useState("");
  const [message, setMessage] = useState<string | null>(null); const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null); const [cancelId, setCancelId] = useState<string | null>(null); const [cancelReason, setCancelReason] = useState("");
  const busy = useRef(new Set<string>()); const sequence = useRef(0);
  const selected = movements.find((movement) => movement.id === selectedId) ?? null;
  const summary = useMemo(() => calculateWarehouseT2QaMovementHistorySummary(movements), [movements]);
  const availableOrigins = warehouseT2QaMovementLocations.filter((candidate) => warehouseT2QaMovementLocations.some((destination) => candidate !== destination && isWarehouseT2QaMovementFlowAllowed(movementType, candidate, destination)));
  const availableDestinations = warehouseT2QaMovementLocations.filter((candidate) => candidate !== originId && isWarehouseT2QaMovementFlowAllowed(movementType, originId, candidate));
  const report = (reason: WarehouseT2QaMovementRejectReason) => setMessage(reasonLabels[reason]);
  const dispatch = (action: WarehouseT2QaMovementAction) => { if (busy.current.has(action.requestId)) return; busy.current.add(action.requestId); onTransition(action); };
  useEffect(() => {
    if (!transition.requestId || transition.ok === null || !transition.operation) return;
    busy.current.delete(transition.requestId);
    const transitionMessage = presentWarehouseT2QaMovementTransitionMessage(transition);
    if (!transition.ok) { if (transition.reason && transitionMessage) setMessage(transitionMessage); return; }
    if (transitionMessage) setMessage(transitionMessage);
    if (transition.operation === "create") { const created = transition.movements.find((movement) => movement.id === (transition.requestId.split(":")[1] ?? "")); if (created) setSelectedId(created.id); }
    if (transition.operation === "register") setConfirmId(null);
    if (transition.operation === "cancel") { setCancelId(null); setCancelReason(""); }
  }, [transition]);
  const changeType = (type: WarehouseT2QaMovementType) => { setMovementType(type); const first = warehouseT2QaMovementLocations.find((origin) => warehouseT2QaMovementLocations.some((destination) => origin !== destination && isWarehouseT2QaMovementFlowAllowed(type, origin, destination)))!; const destination = warehouseT2QaMovementLocations.find((candidate) => candidate !== first && isWarehouseT2QaMovementFlowAllowed(type, first, candidate))!; setOriginId(first); setDestinationId(destination); };
  const createDraft = () => { sequence.current += 1; const id = idForSession(); const input = { id, code: `MQA-${id.slice(-8)}-${sequence.current}`, movementType, originId, destinationId, createdAt: new Date().toISOString(), references: { syntheticOrderReference: orderReference, syntheticLoadTripReference: loadReference } }; dispatch({ operation: "create", requestId: `create:${id}`, input }); };
  const linkTicket = (movementId: string, ticketId: string) => { dispatch({ operation: "link", requestId: `link:${movementId}`, tickets, input: { movementId, ticketId } }); };
  const register = (movementId: string) => { if (busy.current.has(movementId)) return; busy.current.add(movementId); const validation = validateWarehouseT2QaMovementRegistration(movements, tickets, movementId); if ("reason" in validation) { busy.current.delete(movementId); report(validation.reason); return; } setConfirmId(movementId); busy.current.delete(movementId); };
  const confirmRegister = () => { if (!confirmId || busy.current.has(`register:${confirmId}`)) return; const id = confirmId; dispatch({ operation: "register", requestId: `register:${id}`, tickets, input: { movementId: id, registeredAt: new Date().toISOString() } }); };
  const confirmCancel = () => { if (!cancelId || busy.current.has(`cancel:${cancelId}`)) return; const id = cancelId; dispatch({ operation: "cancel", requestId: `cancel:${id}`, input: { movementId: id, cancelledAt: new Date().toISOString(), reason: cancelReason } }); };
  return <div className="space-y-3" onKeyDown={(event) => { if (event.key === "Escape") { setConfirmId(null); setCancelId(null); } }}>
    <section className="rounded-xl border border-slate-700 bg-slate-900 p-3 shadow-sm"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-sm font-bold text-slate-100">Movimientos QA</h2><p className="text-xs text-slate-400">Simulación en memoria; no representa inventario ni documentos reales.</p></div><div className="flex gap-2 text-xs"><span className="rounded bg-slate-800 px-2 py-1">Borradores: {movements.filter((m) => m.status === "DRAFT").length}</span><span className="rounded bg-emerald-950 px-2 py-1 text-emerald-200">Registrados: {summary.registeredCount}</span><span className="rounded bg-rose-950 px-2 py-1 text-rose-200">Cancelados: {movements.filter((m) => m.status === "CANCELLED_QA").length}</span></div></div></section>
    <section className="rounded-xl border border-slate-700 bg-slate-900 p-3"><h3 className="text-sm font-bold text-slate-100">Crear movimiento</h3><div className="mt-3 grid gap-2 md:grid-cols-3"><label className="text-xs text-slate-300">Tipo<select value={movementType} onChange={(e) => changeType(e.target.value as WarehouseT2QaMovementType)} className="mt-1 w-full rounded border border-slate-600 bg-slate-950 p-2 text-slate-100"><option value="RECEPTION">Recepción</option><option value="TRANSFER">Transferencia</option><option value="DISPATCH">Despacho</option></select></label><label className="text-xs text-slate-300">Origen QA<select value={originId} onChange={(e) => { const next = e.target.value as WarehouseT2QaMovementLocationId; setOriginId(next); const destination = warehouseT2QaMovementLocations.find((item) => item !== next && isWarehouseT2QaMovementFlowAllowed(movementType, next, item)); if (destination) setDestinationId(destination); }} className="mt-1 w-full rounded border border-slate-600 bg-slate-950 p-2 text-slate-100">{availableOrigins.map((item) => <option key={item} value={item}>{locationLabels[item]}</option>)}</select></label><label className="text-xs text-slate-300">Destino QA<select value={destinationId} onChange={(e) => setDestinationId(e.target.value as WarehouseT2QaMovementLocationId)} className="mt-1 w-full rounded border border-slate-600 bg-slate-950 p-2 text-slate-100">{availableDestinations.map((item) => <option key={item} value={item}>{locationLabels[item]}</option>)}</select></label></div>{movementType === "DISPATCH" && <div className="mt-2 grid gap-2 md:grid-cols-2"><p className="md:col-span-2 text-xs text-amber-200">Referencias sintéticas QA. No son documentos reales.</p><input aria-label="Referencia de orden sintética QA" value={orderReference} onChange={(e) => setOrderReference(e.target.value)} placeholder="Orden sintética QA" className="rounded border border-slate-600 bg-slate-950 p-2 text-sm text-slate-100" /><input aria-label="Referencia de carga sintética QA" value={loadReference} onChange={(e) => setLoadReference(e.target.value)} placeholder="Carga/viaje sintético QA" className="rounded border border-slate-600 bg-slate-950 p-2 text-sm text-slate-100" /></div>}<button type="button" onClick={createDraft} className="mt-3 rounded bg-slate-200 px-3 py-2 text-xs font-bold text-slate-950 focus-visible:ring-2 focus-visible:ring-white">Crear borrador QA</button>{message && <p role="status" className="mt-2 text-xs text-amber-200">{message}</p>}</section>
    <section className="rounded-xl border border-slate-700 bg-slate-900 p-3"><h3 className="text-sm font-bold text-slate-100">Historial QA</h3><p className="mt-1 text-xs text-slate-400">Recepciones registradas: {summary.receptionCount} · Transferencias: {summary.transferCount} · Despachos: {summary.dispatchCount}</p><p className="text-xs text-slate-400">Volumen acumulado en registros QA: {summary.netWeightKg} kg · {summary.crateCount} jabas · {summary.actualBirds} aves reales. No representa inventario, existencias ni saldo disponible.</p><div className="mt-3 space-y-2">{(["DRAFT", "REGISTERED_QA", "CANCELLED_QA"] as const).map((status) => <div key={status}><h4 className="text-xs font-bold text-slate-300">{statusLabels[status]}</h4>{movements.filter((m) => m.status === status).map((movement) => <article key={movement.id} className="mt-1 flex flex-wrap items-center justify-between gap-2 rounded border border-slate-700 bg-slate-950 p-2 text-xs"><button type="button" onClick={() => setSelectedId(movement.id)} className="text-left text-slate-200 underline focus-visible:ring-2 focus-visible:ring-white">{movement.code} · {typeLabels[movement.movementType]} · {locationLabels[movement.originId]} → {locationLabels[movement.destinationId]} · {statusLabels[movement.status]} · Ticket: {movement.ticketSnapshot?.ticketCode ?? tickets.find((ticket) => ticket.id === movement.linkedTicketId)?.code ?? "Sin vincular"}</button><span className="text-slate-400">Creado: {formatDate(movement.createdAt)} {movement.registeredAt ? `· Registro: ${formatDate(movement.registeredAt)}` : ""} {movement.cancelledAt ? `· Cancelación: ${formatDate(movement.cancelledAt)}` : ""}</span>{movement.status === "DRAFT" && <div className="flex gap-1"><button type="button" onClick={() => register(movement.id)} className="rounded bg-emerald-800 px-2 py-1 text-emerald-50">Registrar</button><button type="button" onClick={() => setCancelId(movement.id)} className="rounded bg-rose-900 px-2 py-1 text-rose-50">Cancelar</button></div>}</article>)}</div>)}</div></section>
    {selected && <section className="rounded-xl border border-slate-600 bg-slate-900 p-3" aria-live="polite"><div className="flex justify-between"><h3 className="text-sm font-bold text-slate-100">Detalle {selected.code}</h3><button type="button" onClick={() => setSelectedId(null)} className="text-xs text-slate-300 underline">Cerrar</button></div><p className="mt-1 text-xs text-slate-300">Ticket vinculado: {selected.linkedTicketId ?? "Sin vincular"}</p>{selected.status === "DRAFT" && <label className="mt-2 block text-xs text-slate-300">Vincular ticket<select value={selected.linkedTicketId ?? ""} onChange={(e) => e.target.value && linkTicket(selected.id, e.target.value)} className="mt-1 w-full rounded border border-slate-600 bg-slate-950 p-2 text-slate-100"><option value="">Selecciona un ticket</option>{tickets.map((ticket) => { const totals = calculateWarehouseT2QaTicketTotals(ticket); return <option key={ticket.id} value={ticket.id}>{ticket.code} · Posición {ticket.position} · {ticket.status} · {totals.weighingCount} pesadas · {totals.netWeightKg} kg · {totals.crateCount} jabas · {totals.actualBirds} aves</option>; })}</select></label>}{selected.linkedTicketId && tickets.find((ticket) => ticket.id === selected.linkedTicketId)?.status === "OPEN" && <p className="mt-2 text-xs text-amber-200">Ticket abierto: pendiente de cierre antes del registro del movimiento.</p>}{selected.status === "DRAFT" && <p className="mt-2 text-xs text-slate-400">Validación: {(() => { const result = validateWarehouseT2QaMovementRegistration(movements, tickets, selected.id); return "reason" in result ? reasonLabels[result.reason] : "Listo para registrar."; })()}</p>}{selected.status === "CANCELLED_QA" && <p className="mt-2 text-xs text-rose-200">Motivo: {selected.cancellationReason} · {formatDate(selected.cancelledAt)}</p>}{selected.ticketSnapshot && <div className="mt-3 space-y-2 text-xs text-slate-300"><p>Ticket histórico {selected.ticketSnapshot.ticketCode} · cerrado {formatDate(selected.ticketSnapshot.ticketClosedAt)} · {selected.ticketSnapshot.totals.weighingCount} pesadas</p>{presentWarehouseT2QaHistoricalWeighings(selected.ticketSnapshot).map((weighing) => <div key={weighing.captureId} className="rounded border border-slate-700 p-2">CaptureId: {weighing.captureId} · Producto: {weighing.product} · Envase: {weighing.container} · Tara unitaria {weighing.tareUnit} · Tara total {weighing.tareTotal} ({weighing.tareOrigin === "catalog" ? "catálogo" : weighing.tareOrigin}) · Bruto {weighing.grossWeight} · Neto {weighing.netWeight} · Jabas {weighing.crateCount} · Aves/jaba {weighing.birdsPerCrate ?? "No aplica"} · Aves reales {weighing.actualBirds}</div>)}</div>}</section>}
    {confirmId && <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-3"><div className="w-full max-w-md rounded-xl border border-slate-600 bg-slate-900 p-4 text-sm text-slate-100"><h3 className="font-bold">Confirmar registro QA</h3>{(() => { const movement = movements.find((item) => item.id === confirmId); const ticket = movement && tickets.find((item) => item.id === movement.linkedTicketId); if (!movement || !ticket) return <p className="mt-2 text-xs text-amber-200">El estado cambió. Revisa la validación antes de confirmar.</p>; const totals = calculateWarehouseT2QaTicketTotals(ticket); return <p className="mt-2 text-xs">{movement.code} · {typeLabels[movement.movementType]} · {locationLabels[movement.originId]} → {locationLabels[movement.destinationId]} · {ticket.code} · {totals.netWeightKg} kg netos · {totals.crateCount} jabas · {totals.actualBirds} aves · {totals.weighingCount} pesadas.</p>; })()}<div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setConfirmId(null)} className="rounded border border-slate-600 px-3 py-2">Volver</button><button type="button" onClick={confirmRegister} disabled={busy.current.has(`register:${confirmId}`)} className="rounded bg-emerald-700 px-3 py-2 disabled:cursor-not-allowed disabled:opacity-60">Confirmar</button></div></div></div>}
    {cancelId && <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-3"><div className="w-full max-w-md rounded-xl border border-slate-600 bg-slate-900 p-4 text-sm text-slate-100"><h3 className="font-bold">Cancelar borrador QA</h3><label className="mt-3 block text-xs">Motivo obligatorio<textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} className="mt-1 w-full rounded border border-slate-600 bg-slate-950 p-2 text-slate-100" /></label><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setCancelId(null)} className="rounded border border-slate-600 px-3 py-2">Volver</button><button type="button" onClick={confirmCancel} className="rounded bg-rose-800 px-3 py-2">Cancelar borrador</button></div></div></div>}
  </div>;
}
