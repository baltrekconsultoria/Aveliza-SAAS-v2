import { calculateWarehouseT2QaTicketTotals, type WarehouseT2QaTicket, type WarehouseT2QaTicketStatus } from "./warehouseT2QaTicketModel";
import type { WarehouseT2PreviewCapture } from "./types";

/**
 * Read-only session evidence projected from HMI QA ticket snapshots.
 * It intentionally does not add lot, route, origin, destination or operational
 * weighing identities: a captureId remains only the capture reference.
 */
export interface WarehouseT2QaHmiEvidenceCapture {
  captureId: string;
  scaleId: string;
  product: Readonly<WarehouseT2PreviewCapture>["product"];
  container: Readonly<WarehouseT2PreviewCapture>["container"];
  grossWeightKg: number;
  tareKg: number;
  netWeightKg: number;
  crateCount: number;
  actualBirds: number;
  capturedAt: string;
  /** Projected only when the HMI ticket model explicitly recorded an annulment. */
  weighingStatus?: "ANULADA";
}

export interface WarehouseT2QaHmiEvidenceTicket {
  ticketId: string;
  ticketCode: string;
  position: number;
  status: WarehouseT2QaTicketStatus;
  createdAt: string;
  closedAt: string | null;
  weighingCount: number;
  grossWeightKg: number;
  tareKg: number;
  netWeightKg: number;
  crateCount: number;
  actualBirds: number;
  captures: readonly WarehouseT2QaHmiEvidenceCapture[];
}

export function projectWarehouseT2QaHmiEvidence(tickets: readonly WarehouseT2QaTicket[]): readonly WarehouseT2QaHmiEvidenceTicket[] {
  return tickets.map((ticket) => {
    const totals = calculateWarehouseT2QaTicketTotals(ticket);
    return Object.freeze({
      ticketId: ticket.id, ticketCode: ticket.code, position: ticket.position, status: ticket.status,
      createdAt: ticket.createdAt, closedAt: ticket.closedAt, weighingCount: totals.weighingCount,
      grossWeightKg: totals.grossWeightKg, tareKg: totals.totalTareKg, netWeightKg: totals.netWeightKg,
      crateCount: totals.crateCount, actualBirds: totals.actualBirds,
      captures: Object.freeze(ticket.weighings.map(({ captureId, capturedSnapshot, status }) => Object.freeze({
        captureId, scaleId: capturedSnapshot.scaleId, product: capturedSnapshot.product,
        container: capturedSnapshot.container, grossWeightKg: capturedSnapshot.pesoBruto,
        tareKg: capturedSnapshot.taraTotal, netWeightKg: capturedSnapshot.pesoNeto,
        crateCount: capturedSnapshot.cantidadJabas, actualBirds: capturedSnapshot.avesReales,
        capturedAt: capturedSnapshot.capturedAt,
        ...(status === "ANULADA" ? { weighingStatus: "ANULADA" as const } : {}),
      }))),
    });
  });
}
