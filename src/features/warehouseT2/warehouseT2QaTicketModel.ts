import type { WarehouseT2PreviewCapture } from "./types";
import { cloneWarehouseT2QaCaptureSnapshot } from "./warehouseT2QaCaptureSnapshot";
import { validateWarehouseT2QaCaptureSnapshot } from "./warehouseT2QaCaptureEligibility";
import { cloneWarehouseT2QaTicketLogisticsContext, cloneWarehouseT2QaWeighingLogisticsContext, warehouseT2QaDestinationsAgree, type WarehouseT2QaTicketLogisticsContext, type WarehouseT2QaWeighingLogisticsContext } from "./warehouseT2QaLogisticsContext";

export type WarehouseT2QaTicketStatus = "OPEN" | "CLOSED";
export type WarehouseT2QaTicketRejectReason = "invalid_position" | "position_occupied" | "duplicate_ticket_id" | "ticket_not_found" | "ticket_closed" | "capture_not_found" | "capture_already_associated" | "duplicate_capture" | "ticket_not_closable" | "ticket_already_closed" | "logistics_destination_incoherent";
export interface WarehouseT2QaTicketWeighing { captureId: string; capturedSnapshot: Readonly<WarehouseT2PreviewCapture>; associatedAt: string; logisticsContext?: Readonly<WarehouseT2QaWeighingLogisticsContext>; }
export interface WarehouseT2QaTicket { id: string; code: string; position: number; status: WarehouseT2QaTicketStatus; createdAt: string; closedAt: string | null; weighings: readonly WarehouseT2QaTicketWeighing[]; logisticsContext?: Readonly<WarehouseT2QaTicketLogisticsContext>; qa_simulation: true; }
export interface WarehouseT2QaTicketTotals { weighingCount: number; grossWeightKg: number; totalTareKg: number; netWeightKg: number; crateCount: number; actualBirds: number; }
export type WarehouseT2QaTicketResult = { ok: true; tickets: readonly WarehouseT2QaTicket[]; ticket: WarehouseT2QaTicket } | { ok: false; reason: WarehouseT2QaTicketRejectReason; tickets: readonly WarehouseT2QaTicket[] };

const validPosition = (position: number) => Number.isInteger(position) && position >= 1 && position <= 7;
const invalid = (tickets: readonly WarehouseT2QaTicket[], reason: WarehouseT2QaTicketRejectReason): WarehouseT2QaTicketResult => ({ ok: false, reason, tickets });
const sum = (values: readonly number[]) => Number(values.reduce((total, value) => total + value, 0).toPrecision(15));

export const createWarehouseT2QaTicket = (tickets: readonly WarehouseT2QaTicket[], input: { id: string; code: string; position: number; createdAt: string; logisticsContext?: WarehouseT2QaTicketLogisticsContext }): WarehouseT2QaTicketResult => {
  if (!validPosition(input.position)) return invalid(tickets, "invalid_position");
  if (tickets.some((ticket) => ticket.id === input.id)) return invalid(tickets, "duplicate_ticket_id");
  if (tickets.some((ticket) => ticket.status === "OPEN" && ticket.position === input.position)) return invalid(tickets, "position_occupied");
  const ticket: WarehouseT2QaTicket = { ...input, ...(input.logisticsContext ? { logisticsContext: cloneWarehouseT2QaTicketLogisticsContext(input.logisticsContext) } : {}), status: "OPEN", closedAt: null, weighings: [], qa_simulation: true };
  return { ok: true, tickets: [...tickets, ticket], ticket };
};
export const getWarehouseT2QaTicket = (tickets: readonly WarehouseT2QaTicket[], id: string | null): WarehouseT2QaTicket | null => id === null ? null : tickets.find((ticket) => ticket.id === id) ?? null;
export const listWarehouseT2QaOpenTicketsByPosition = (tickets: readonly WarehouseT2QaTicket[]): ReadonlyMap<number, WarehouseT2QaTicket> => new Map(tickets.filter((ticket) => ticket.status === "OPEN").map((ticket) => [ticket.position, ticket]));
export const listWarehouseT2QaClosedTickets = (tickets: readonly WarehouseT2QaTicket[]): readonly WarehouseT2QaTicket[] => tickets.filter((ticket) => ticket.status === "CLOSED");
export const isWarehouseT2QaCaptureAssociated = (tickets: readonly WarehouseT2QaTicket[], captureId: string): boolean => tickets.some((ticket) => ticket.weighings.some((weighing) => weighing.captureId === captureId));
export const calculateWarehouseT2QaTicketTotals = (ticket: WarehouseT2QaTicket): WarehouseT2QaTicketTotals => ({ weighingCount: ticket.weighings.length, grossWeightKg: sum(ticket.weighings.map(({ capturedSnapshot }) => capturedSnapshot.pesoBruto)), totalTareKg: sum(ticket.weighings.map(({ capturedSnapshot }) => capturedSnapshot.taraTotal)), netWeightKg: sum(ticket.weighings.map(({ capturedSnapshot }) => capturedSnapshot.pesoNeto)), crateCount: sum(ticket.weighings.map(({ capturedSnapshot }) => capturedSnapshot.cantidadJabas)), actualBirds: sum(ticket.weighings.map(({ capturedSnapshot }) => capturedSnapshot.avesReales)) });
export const associateWarehouseT2QaCapture = (tickets: readonly WarehouseT2QaTicket[], input: { ticketId: string; capture: WarehouseT2PreviewCapture | null; associatedAt: string; logisticsContext?: WarehouseT2QaWeighingLogisticsContext }): WarehouseT2QaTicketResult => {
  const ticket = getWarehouseT2QaTicket(tickets, input.ticketId);
  if (!ticket) return invalid(tickets, "ticket_not_found");
  if (ticket.status === "CLOSED") return invalid(tickets, "ticket_closed");
  if (!input.capture) return invalid(tickets, "capture_not_found");
  if (ticket.weighings.some((weighing) => weighing.captureId === input.capture!.id)) return invalid(tickets, "duplicate_capture");
  if (isWarehouseT2QaCaptureAssociated(tickets, input.capture.id)) return invalid(tickets, "capture_already_associated");
  if (!warehouseT2QaDestinationsAgree(ticket.logisticsContext, input.logisticsContext)) return invalid(tickets, "logistics_destination_incoherent");
  const updated: WarehouseT2QaTicket = { ...ticket, weighings: [...ticket.weighings, { captureId: input.capture.id, capturedSnapshot: cloneWarehouseT2QaCaptureSnapshot(input.capture), associatedAt: input.associatedAt, ...(input.logisticsContext ? { logisticsContext: cloneWarehouseT2QaWeighingLogisticsContext(input.logisticsContext) } : {}) }] };
  return { ok: true, tickets: tickets.map((candidate) => candidate.id === ticket.id ? updated : candidate), ticket: updated };
};
/** A ticket only closes when every frozen weighing satisfies the shared intrinsic snapshot contract. */
export const isWarehouseT2QaClosingWeighingValid = (weighing: WarehouseT2QaTicketWeighing): boolean => {
  return validateWarehouseT2QaCaptureSnapshot(weighing.capturedSnapshot).ok;
};
/**
 * FB04-02 compatibility change: a ticket closes only when it has weighings and EVERY weighing is valid.
 * Before, one valid weighing was enough, so a mixed ticket could close and then fail movement registration.
 * This only tightens the rule: nothing previously rejected is accepted now.
 */
export const canCloseWarehouseT2QaTicket = (ticket: WarehouseT2QaTicket): boolean => ticket.status === "OPEN" && ticket.weighings.length > 0 && ticket.weighings.every(isWarehouseT2QaClosingWeighingValid);
export const closeWarehouseT2QaTicket = (tickets: readonly WarehouseT2QaTicket[], input: { ticketId: string; closedAt: string }): WarehouseT2QaTicketResult => {
  const ticket = getWarehouseT2QaTicket(tickets, input.ticketId);
  if (!ticket) return invalid(tickets, "ticket_not_found");
  if (ticket.status === "CLOSED") return invalid(tickets, "ticket_already_closed");
  if (!canCloseWarehouseT2QaTicket(ticket)) return invalid(tickets, "ticket_not_closable");
  const updated: WarehouseT2QaTicket = { ...ticket, status: "CLOSED", closedAt: input.closedAt };
  return { ok: true, tickets: tickets.map((candidate) => candidate.id === ticket.id ? updated : candidate), ticket: updated };
};
