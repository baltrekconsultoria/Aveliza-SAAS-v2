import { validateWarehouseT2QaRoute, type WarehouseT2QaRouteCatalog } from "./warehouseT2QaRouteCatalog";

/** Isolated, in-memory domain for the T2 traceability demonstration. */
export interface QaLot { id: string; supplier: string; product: string; plate: string; receivedDate: string; qa_simulation: true; }
export interface QaTicket { id: string; createdAt: string; qa_simulation: true; }
export interface QaWeighing {
  id: string; id_lote: string; id_ticket: string; id_pesada_origen: string | null;
  originId: string; destinationId: string; product: string; container: string;
  netWeightKg: number; crateCount: number; actualBirds: number; capturedAt: string;
  captureId: string; qa_simulation: true;
}
export interface QaWeighingLineage { weighing: QaWeighing; predecessor: QaWeighing | null; }
export interface QaTraceabilityState { lots: readonly QaLot[]; tickets: readonly QaTicket[]; weighings: readonly QaWeighing[]; }
export interface QaTraceabilityInput extends QaWeighing {}
export interface QaMerma { kg: number; percentage: number; anomaly: boolean; }

export const initialQaTraceabilityState: QaTraceabilityState = Object.freeze({ lots: Object.freeze([]), tickets: Object.freeze([]), weighings: Object.freeze([]) });

export const qaTraceabilityDemoCatalog: WarehouseT2QaRouteCatalog = Object.freeze({
  locations: Object.freeze([
    Object.freeze({ id: "qa-t1", label: "T1 (QA)", active: true }),
    Object.freeze({ id: "qa-temporal-m1", label: "Temporal M1 (QA)", active: true }),
    Object.freeze({ id: "qa-fijo-m1", label: "Fijo M1 (QA)", active: true }),
    Object.freeze({ id: "qa-reserva", label: "Reserva QA", active: true }),
    Object.freeze({ id: "qa-inactivo", label: "Ubicación inactiva (QA)", active: false }),
  ]),
  routes: Object.freeze([
    Object.freeze({ id: "qa-demo-recepcion", originId: "qa-t1", destinationId: "qa-temporal-m1", movementType: "RECEPTION", active: true }),
    Object.freeze({ id: "qa-demo-transferencia", originId: "qa-temporal-m1", destinationId: "qa-fijo-m1", movementType: "TRANSFER", active: true }),
    Object.freeze({ id: "qa-demo-ruta-inactiva", originId: "qa-temporal-m1", destinationId: "qa-reserva", movementType: "TRANSFER", active: false }),
    Object.freeze({ id: "qa-demo-inactiva", originId: "qa-temporal-m1", destinationId: "qa-inactivo", movementType: "TRANSFER", active: false }),
  ]),
});

export type QaTraceabilityRejectReason =
  | "duplicate_lot_id" | "duplicate_ticket_id" | "lot_not_found" | "ticket_not_found"
  | "duplicate_weighing_id" | "capture_reused" | "invalid_weighing_values"
  | "predecessor_not_found" | "predecessor_other_lot" | "origin_not_continuous"
  | "self_reference" | "lineage_cycle" | "zero_initial_weight" | "double_confirmation"
  | "invalid_location_id" | "duplicate_location_id" | "invalid_route_id" | "duplicate_route_id"
  | "invalid_route_configuration" | "duplicate_route_configuration" | "route_origin_not_found"
  | "route_destination_not_found" | "origin_not_found" | "destination_not_found" | "origin_inactive"
  | "destination_inactive" | "origin_equals_destination" | "route_not_configured" | "route_inactive" | "movement_type_not_compatible";

export type QaResult<T> = { ok: true; state: QaTraceabilityState; value: T } | { ok: false; reason: QaTraceabilityRejectReason };
const text = (value: string) => value.trim().length > 0;
const clone = <T extends object>(value: T): T => Object.freeze({ ...value });
const nextState = (state: QaTraceabilityState, updates: Partial<QaTraceabilityState>): QaTraceabilityState => Object.freeze({
  lots: Object.freeze([...(updates.lots ?? state.lots)]), tickets: Object.freeze([...(updates.tickets ?? state.tickets)]), weighings: Object.freeze([...(updates.weighings ?? state.weighings)]),
});

export function createQaLot(state: QaTraceabilityState, lot: QaLot): QaResult<QaLot> {
  if (!text(lot.id) || state.lots.some((item) => item.id === lot.id)) return { ok: false, reason: "duplicate_lot_id" };
  const snapshot = clone(lot);
  return { ok: true, state: nextState(state, { lots: [...state.lots, snapshot] }), value: snapshot };
}

export function createQaTicket(state: QaTraceabilityState, ticket: QaTicket): QaResult<QaTicket> {
  if (!text(ticket.id) || state.tickets.some((item) => item.id === ticket.id)) return { ok: false, reason: "duplicate_ticket_id" };
  const snapshot = clone(ticket);
  return { ok: true, state: nextState(state, { tickets: [...state.tickets, snapshot] }), value: snapshot };
}

function hasCycle(weighings: readonly QaWeighing[], startId: string, predecessorId: string | null): boolean {
  const byId = new Map(weighings.map((weighing) => [weighing.id, weighing]));
  const visited = new Set<string>([startId]);
  let cursor = predecessorId;
  while (cursor) {
    if (visited.has(cursor)) return true;
    visited.add(cursor);
    cursor = byId.get(cursor)?.id_pesada_origen ?? null;
  }
  return false;
}

export function registerQaWeighing(state: QaTraceabilityState, input: QaTraceabilityInput, catalog: WarehouseT2QaRouteCatalog, movementType: string): QaResult<QaWeighing> {
  if (!state.lots.some((lot) => lot.id === input.id_lote)) return { ok: false, reason: "lot_not_found" };
  if (!state.tickets.some((ticket) => ticket.id === input.id_ticket)) return { ok: false, reason: "ticket_not_found" };
  if (state.weighings.some((weighing) => weighing.id === input.id)) return { ok: false, reason: "duplicate_weighing_id" };
  if (state.weighings.some((weighing) => weighing.captureId === input.captureId)) return { ok: false, reason: "capture_reused" };
  if (!text(input.id) || !text(input.captureId) || !text(input.product) || !text(input.container) || !Number.isFinite(input.netWeightKg) || input.netWeightKg <= 0 || !Number.isInteger(input.crateCount) || input.crateCount < 0 || !Number.isInteger(input.actualBirds) || input.actualBirds < 0) return { ok: false, reason: "invalid_weighing_values" };
  const route = validateWarehouseT2QaRoute(catalog, { originId: input.originId, destinationId: input.destinationId, movementType });
  if (route.ok === false) return { ok: false, reason: route.reason };
  let predecessor: QaWeighing | undefined;
  if (input.id_pesada_origen) {
    if (input.id_pesada_origen === input.id) return { ok: false, reason: "self_reference" };
    predecessor = state.weighings.find((weighing) => weighing.id === input.id_pesada_origen);
    if (!predecessor) return { ok: false, reason: "predecessor_not_found" };
    if (predecessor.id_lote !== input.id_lote) return { ok: false, reason: "predecessor_other_lot" };
    if (predecessor.destinationId !== input.originId) return { ok: false, reason: "origin_not_continuous" };
    if (hasCycle(state.weighings, input.id, input.id_pesada_origen)) return { ok: false, reason: "lineage_cycle" };
  }
  const snapshot = clone({ ...input, id_pesada_origen: input.id_pesada_origen || null, qa_simulation: true as const });
  return { ok: true, state: nextState(state, { weighings: [...state.weighings, snapshot] }), value: snapshot };
}

export function getQaWeighingLineage(state: QaTraceabilityState): readonly QaWeighingLineage[] {
  return state.weighings.map((weighing) => Object.freeze({ weighing, predecessor: weighing.id_pesada_origen ? state.weighings.find((item) => item.id === weighing.id_pesada_origen) ?? null : null }));
}

export function calculateQaMerma(initial: QaWeighing, final: QaWeighing): { ok: true; value: QaMerma } | { ok: false; reason: "zero_initial_weight" } {
  if (initial.netWeightKg === 0) return { ok: false, reason: "zero_initial_weight" };
  const kg = final.netWeightKg - initial.netWeightKg;
  return { ok: true, value: Object.freeze({ kg, percentage: (kg / initial.netWeightKg) * 100, anomaly: kg > 0 }) };
}

export function qaTraceabilityExample(now: string): QaTraceabilityState {
  const lot: QaLot = { id: "LOT-QA-001", supplier: "Granja QA", product: "Pollo QA", plate: "QA-001", receivedDate: "2026-11-06", qa_simulation: true };
  const receiptTicket: QaTicket = { id: "TKT-R-001", createdAt: now, qa_simulation: true };
  const transferTicket: QaTicket = { id: "TKT-T-001", createdAt: now, qa_simulation: true };
  const lotResult = createQaLot(initialQaTraceabilityState, lot);
  if (lotResult.ok === false) throw new Error(`Invalid QA lot fixture: ${lotResult.reason}`);
  let state = lotResult.state;
  const receiptTicketResult = createQaTicket(state, receiptTicket);
  if (receiptTicketResult.ok === false) throw new Error(`Invalid QA ticket fixture: ${receiptTicketResult.reason}`);
  state = receiptTicketResult.state;
  const transferTicketResult = createQaTicket(state, transferTicket);
  if (transferTicketResult.ok === false) throw new Error(`Invalid QA ticket fixture: ${transferTicketResult.reason}`);
  state = transferTicketResult.state;
  const receipt = registerQaWeighing(state, { id: "PSD-001", id_lote: lot.id, id_ticket: receiptTicket.id, id_pesada_origen: null, originId: "qa-t1", destinationId: "qa-temporal-m1", product: lot.product, container: "Jaba QA", netWeightKg: 1000, crateCount: 50, actualBirds: 400, capturedAt: now, captureId: "CAP-QA-001", qa_simulation: true }, qaTraceabilityDemoCatalog, "RECEPTION");
  if (receipt.ok === false) throw new Error(`Invalid QA receipt fixture: ${receipt.reason}`);
  const transfer = registerQaWeighing(receipt.state, { id: "PSD-002", id_lote: lot.id, id_ticket: transferTicket.id, id_pesada_origen: "PSD-001", originId: "qa-temporal-m1", destinationId: "qa-fijo-m1", product: lot.product, container: "Jaba QA", netWeightKg: 975, crateCount: 50, actualBirds: 400, capturedAt: now, captureId: "CAP-QA-002", qa_simulation: true }, qaTraceabilityDemoCatalog, "TRANSFER");
  if (transfer.ok === false) throw new Error(`Invalid QA transfer fixture: ${transfer.reason}`);
  return transfer.state;
}
