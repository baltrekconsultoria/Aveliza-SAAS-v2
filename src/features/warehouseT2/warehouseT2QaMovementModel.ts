import type { WarehouseT2PreviewCapture } from "./types";
import { cloneWarehouseT2QaCaptureSnapshot } from "./warehouseT2QaCaptureSnapshot";
import { findWarehouseT2QaCrateType } from "./warehouseT2QaCrateTypes";
import { validateWarehouseT2QaCaptureSnapshot } from "./warehouseT2QaCaptureEligibility";
import { isWarehouseT2QaUnitsWeighing } from "./warehouseT2QaWeighingMode";
import { calculateWarehouseT2QaTicketTotals, type WarehouseT2QaTicket, type WarehouseT2QaTicketTotals } from "./warehouseT2QaTicketModel";

/** Demonstration-only locations. They are not production warehouse identifiers. */
export const warehouseT2QaMovementLocations = [
  "TRANSITO_T1", "TEMPORAL_M1", "FIJO_M1", "TEMPORAL_PELADERO_M2", "CAMARA_M7_1", "CAMARA_M7_2", "MOVIL_QA",
] as const;
export type WarehouseT2QaMovementLocationId = typeof warehouseT2QaMovementLocations[number];
export type WarehouseT2QaMovementType = "RECEPTION" | "TRANSFER" | "DISPATCH";
export type WarehouseT2QaMovementStatus = "DRAFT" | "REGISTERED_QA" | "CANCELLED_QA";

export interface WarehouseT2QaSyntheticReferences {
  /** Required only by DISPATCH; neither value is a real order, load, or trip. */
  syntheticOrderReference: string | null;
  syntheticLoadTripReference: string | null;
  operationalValidationPending: boolean;
}

export interface WarehouseT2QaMovementTicketSnapshot {
  ticketId: string;
  ticketCode: string;
  ticketPosition: number;
  ticketCreatedAt: string;
  ticketClosedAt: string;
  weighings: readonly { captureId: string; associatedAt: string; capturedSnapshot: Readonly<WarehouseT2PreviewCapture> }[];
  totals: Readonly<WarehouseT2QaTicketTotals>;
}

export interface WarehouseT2QaMovement {
  id: string;
  code: string;
  movementType: WarehouseT2QaMovementType;
  status: WarehouseT2QaMovementStatus;
  originId: WarehouseT2QaMovementLocationId;
  destinationId: WarehouseT2QaMovementLocationId;
  linkedTicketId: string | null;
  ticketSnapshot: WarehouseT2QaMovementTicketSnapshot | null;
  createdAt: string;
  registeredAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  references: Readonly<WarehouseT2QaSyntheticReferences>;
  qa_simulation: true;
}

export type WarehouseT2QaMovementRejectReason =
  | "duplicate_movement_id" | "unknown_movement_type" | "unknown_location" | "same_origin_destination" | "flow_not_allowed"
  | "dispatch_references_required" | "movement_not_found" | "movement_not_draft" | "ticket_not_found" | "ticket_not_linked"
  | "ticket_not_closed" | "ticket_empty" | "invalid_weighing" | "product_not_selected" | "container_not_selected" | "tare_not_from_catalog" | "capture_id_duplicate"
  | "ticket_already_registered" | "capture_already_registered" | "invalid_cancellation_reason";

export type WarehouseT2QaMovementResult =
  | { ok: true; movements: readonly WarehouseT2QaMovement[]; movement: WarehouseT2QaMovement }
  | { ok: false; reason: WarehouseT2QaMovementRejectReason; movements: readonly WarehouseT2QaMovement[] };

const invalid = (movements: readonly WarehouseT2QaMovement[], reason: WarehouseT2QaMovementRejectReason): WarehouseT2QaMovementResult => ({ ok: false, reason, movements });
const isNonEmpty = (value: string | null | undefined): value is string => typeof value === "string" && value.trim().length > 0;
const sum = (values: readonly number[]) => Number(values.reduce((total, value) => total + value, 0).toPrecision(15));

export const isWarehouseT2QaMovementLocationId = (value: string): value is WarehouseT2QaMovementLocationId =>
  (warehouseT2QaMovementLocations as readonly string[]).includes(value);

export const isWarehouseT2QaMovementType = (value: string): value is WarehouseT2QaMovementType =>
  value === "RECEPTION" || value === "TRANSFER" || value === "DISPATCH";

export function isWarehouseT2QaMovementFlowAllowed(type: WarehouseT2QaMovementType, originId: WarehouseT2QaMovementLocationId, destinationId: WarehouseT2QaMovementLocationId): boolean {
  if (type === "RECEPTION") return originId === "TRANSITO_T1" && (destinationId === "TEMPORAL_M1" || destinationId === "FIJO_M1");
  if (type === "TRANSFER") return originId === "TEMPORAL_M1" && ["FIJO_M1", "TEMPORAL_PELADERO_M2", "CAMARA_M7_1", "CAMARA_M7_2"].includes(destinationId);
  return destinationId === "MOVIL_QA" && ["TEMPORAL_M1", "FIJO_M1", "TEMPORAL_PELADERO_M2", "CAMARA_M7_1", "CAMARA_M7_2"].includes(originId);
}

export function createWarehouseT2QaMovementDraft(movements: readonly WarehouseT2QaMovement[], input: { id: string; code: string; movementType: string; originId: string; destinationId: string; createdAt: string; references?: Partial<WarehouseT2QaSyntheticReferences> }): WarehouseT2QaMovementResult {
  if (movements.some((movement) => movement.id === input.id)) return invalid(movements, "duplicate_movement_id");
  if (!isWarehouseT2QaMovementType(input.movementType)) return invalid(movements, "unknown_movement_type");
  if (!isWarehouseT2QaMovementLocationId(input.originId) || !isWarehouseT2QaMovementLocationId(input.destinationId)) return invalid(movements, "unknown_location");
  if (input.originId === input.destinationId) return invalid(movements, "same_origin_destination");
  if (!isWarehouseT2QaMovementFlowAllowed(input.movementType, input.originId, input.destinationId)) return invalid(movements, "flow_not_allowed");
  const references: WarehouseT2QaSyntheticReferences = {
    syntheticOrderReference: input.references?.syntheticOrderReference?.trim() || null,
    syntheticLoadTripReference: input.references?.syntheticLoadTripReference?.trim() || null,
    operationalValidationPending: input.movementType === "DISPATCH",
  };
  if (input.movementType === "DISPATCH" && (!references.syntheticOrderReference || !references.syntheticLoadTripReference)) return invalid(movements, "dispatch_references_required");
  const movement: WarehouseT2QaMovement = Object.freeze({ ...input, movementType: input.movementType, originId: input.originId, destinationId: input.destinationId, status: "DRAFT", linkedTicketId: null, ticketSnapshot: null, registeredAt: null, cancelledAt: null, cancellationReason: null, references: Object.freeze(references), qa_simulation: true });
  return { ok: true, movements: [...movements, movement], movement };
}

export const getWarehouseT2QaMovement = (movements: readonly WarehouseT2QaMovement[], id: string | null): WarehouseT2QaMovement | null => id === null ? null : movements.find((movement) => movement.id === id) ?? null;
export const listWarehouseT2QaMovementsByStatus = (movements: readonly WarehouseT2QaMovement[], status: WarehouseT2QaMovementStatus): readonly WarehouseT2QaMovement[] => movements.filter((movement) => movement.status === status);

export function linkWarehouseT2QaMovementTicket(movements: readonly WarehouseT2QaMovement[], tickets: readonly WarehouseT2QaTicket[], input: { movementId: string; ticketId: string }): WarehouseT2QaMovementResult {
  const movement = getWarehouseT2QaMovement(movements, input.movementId);
  if (!movement) return invalid(movements, "movement_not_found");
  if (movement.status !== "DRAFT") return invalid(movements, "movement_not_draft");
  if (!tickets.some((ticket) => ticket.id === input.ticketId)) return invalid(movements, "ticket_not_found");
  const updated = Object.freeze({ ...movement, linkedTicketId: input.ticketId });
  return { ok: true, movements: movements.map((candidate) => candidate.id === movement.id ? updated : candidate), movement: updated };
}

// Mode-aware: density fields are finite numbers only for crated weighings (null = not applicable for SE units).
const validNumbers = (capture: WarehouseT2PreviewCapture): boolean => {
  const units = isWarehouseT2QaUnitsWeighing(capture);
  const values = [capture.pesoBruto, capture.taraUnitaria, capture.cantidadJabas, capture.taraTotal, capture.pesoNeto, capture.avesReales, ...(units ? [] : [capture.avesPorJaba, capture.avesTeoricas])];
  return values.every((value) => typeof value === "number" && Number.isFinite(value))
    && capture.pesoNeto > 0 && capture.avesReales > 0 && (units ? capture.cantidadJabas === 0 : capture.cantidadJabas > 0);
};

function snapshotTicket(ticket: WarehouseT2QaTicket): WarehouseT2QaMovementTicketSnapshot {
  const weighings = ticket.weighings.map((weighing) => Object.freeze({ captureId: weighing.captureId, associatedAt: weighing.associatedAt, capturedSnapshot: cloneWarehouseT2QaCaptureSnapshot(weighing.capturedSnapshot) }));
  const totals = calculateWarehouseT2QaTicketTotals(ticket);
  return Object.freeze({ ticketId: ticket.id, ticketCode: ticket.code, ticketPosition: ticket.position, ticketCreatedAt: ticket.createdAt, ticketClosedAt: ticket.closedAt!, weighings: Object.freeze(weighings), totals: Object.freeze({ ...totals }) });
}

export function detectWarehouseT2QaMovementDuplications(movements: readonly WarehouseT2QaMovement[]): { ticketIds: readonly string[]; captureIds: readonly string[] } {
  const tickets = new Set<string>(); const captures = new Set<string>(); const duplicateTickets = new Set<string>(); const duplicateCaptures = new Set<string>();
  for (const movement of movements) if (movement.status === "REGISTERED_QA" && movement.ticketSnapshot) {
    if (tickets.has(movement.ticketSnapshot.ticketId)) duplicateTickets.add(movement.ticketSnapshot.ticketId); else tickets.add(movement.ticketSnapshot.ticketId);
    for (const weighing of movement.ticketSnapshot.weighings) { if (captures.has(weighing.captureId)) duplicateCaptures.add(weighing.captureId); else captures.add(weighing.captureId); }
  }
  return { ticketIds: [...duplicateTickets], captureIds: [...duplicateCaptures] };
}

export function validateWarehouseT2QaMovementRegistration(movements: readonly WarehouseT2QaMovement[], tickets: readonly WarehouseT2QaTicket[], movementId: string): { ok: true; ticket: WarehouseT2QaTicket } | { ok: false; reason: WarehouseT2QaMovementRejectReason } {
  const movement = getWarehouseT2QaMovement(movements, movementId);
  if (!movement) return { ok: false, reason: "movement_not_found" };
  if (movement.status !== "DRAFT") return { ok: false, reason: "movement_not_draft" };
  if (!movement.linkedTicketId) return { ok: false, reason: "ticket_not_linked" };
  const ticket = tickets.find((candidate) => candidate.id === movement.linkedTicketId);
  if (!ticket) return { ok: false, reason: "ticket_not_found" };
  if (ticket.status !== "CLOSED" || !ticket.closedAt) return { ok: false, reason: "ticket_not_closed" };
  if (!ticket.weighings.length) return { ok: false, reason: "ticket_empty" };
  const captureIds = new Set<string>();
  for (const weighing of ticket.weighings) {
    if (!isNonEmpty(weighing.captureId) || captureIds.has(weighing.captureId)) return { ok: false, reason: "capture_id_duplicate" };
    captureIds.add(weighing.captureId);
    if (!validNumbers(weighing.capturedSnapshot)) return { ok: false, reason: "invalid_weighing" };
    const capture = weighing.capturedSnapshot;
    // A movement revalidates an existing immutable snapshot. Preserve its public
    // rejection contract before applying the stricter shared HMI eligibility gate.
    if (capture.product === null || !isNonEmpty(capture.product.code) || !isNonEmpty(capture.product.description)) return { ok: false, reason: "product_not_selected" };
    if (capture.container.mode !== "catalog") return { ok: false, reason: "tare_not_from_catalog" };
    if (!isNonEmpty(capture.container.code) || findWarehouseT2QaCrateType(capture.container.code) === undefined) return { ok: false, reason: "container_not_selected" };
    if (!validateWarehouseT2QaCaptureSnapshot(capture).ok) return { ok: false, reason: "invalid_weighing" };
  }
  const totals = calculateWarehouseT2QaTicketTotals(ticket);
  if (![totals.grossWeightKg, totals.totalTareKg, totals.netWeightKg, totals.crateCount, totals.actualBirds].every(Number.isFinite) || totals.netWeightKg <= 0 || totals.crateCount < 0 || totals.actualBirds <= 0) return { ok: false, reason: "invalid_weighing" };
  const registered = movements.filter((candidate) => candidate.status === "REGISTERED_QA" && candidate.ticketSnapshot);
  if (registered.some((candidate) => candidate.ticketSnapshot!.ticketId === ticket.id)) return { ok: false, reason: "ticket_already_registered" };
  if (registered.some((candidate) => candidate.ticketSnapshot!.weighings.some((weighing) => captureIds.has(weighing.captureId)))) return { ok: false, reason: "capture_already_registered" };
  return { ok: true, ticket };
}

export function registerWarehouseT2QaMovement(movements: readonly WarehouseT2QaMovement[], tickets: readonly WarehouseT2QaTicket[], input: { movementId: string; registeredAt: string }): WarehouseT2QaMovementResult {
  const validation = validateWarehouseT2QaMovementRegistration(movements, tickets, input.movementId);
  if (validation.ok === false) return invalid(movements, validation.reason);
  const current = getWarehouseT2QaMovement(movements, input.movementId)!;
  const updated = Object.freeze({ ...current, status: "REGISTERED_QA" as const, registeredAt: input.registeredAt, ticketSnapshot: snapshotTicket(validation.ticket) });
  return { ok: true, movements: movements.map((candidate) => candidate.id === current.id ? updated : candidate), movement: updated };
}

export function cancelWarehouseT2QaMovementDraft(movements: readonly WarehouseT2QaMovement[], input: { movementId: string; cancelledAt: string; reason: string }): WarehouseT2QaMovementResult {
  const movement = getWarehouseT2QaMovement(movements, input.movementId);
  if (!movement) return invalid(movements, "movement_not_found");
  if (movement.status !== "DRAFT") return invalid(movements, "movement_not_draft");
  if (!isNonEmpty(input.reason)) return invalid(movements, "invalid_cancellation_reason");
  const updated = Object.freeze({ ...movement, status: "CANCELLED_QA" as const, cancelledAt: input.cancelledAt, cancellationReason: input.reason.trim() });
  return { ok: true, movements: movements.map((candidate) => candidate.id === movement.id ? updated : candidate), movement: updated };
}

/** Historical summary only. It intentionally does not calculate QA stock or inventory balances. */
export function calculateWarehouseT2QaMovementHistorySummary(movements: readonly WarehouseT2QaMovement[]) {
  const registered = movements.filter((movement) => movement.status === "REGISTERED_QA" && movement.ticketSnapshot);
  return Object.freeze({ registeredCount: registered.length, receptionCount: registered.filter((movement) => movement.movementType === "RECEPTION").length, transferCount: registered.filter((movement) => movement.movementType === "TRANSFER").length, dispatchCount: registered.filter((movement) => movement.movementType === "DISPATCH").length, netWeightKg: sum(registered.map((movement) => movement.ticketSnapshot!.totals.netWeightKg)), crateCount: sum(registered.map((movement) => movement.ticketSnapshot!.totals.crateCount)), actualBirds: sum(registered.map((movement) => movement.ticketSnapshot!.totals.actualBirds)) });
}
