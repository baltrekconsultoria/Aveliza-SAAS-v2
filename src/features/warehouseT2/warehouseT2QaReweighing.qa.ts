import { strict as assert } from "node:assert";
import type { WarehouseT2PreviewCapture } from "./types";
import { findWarehouseT2QaPendingReweighing, startWarehouseT2QaSessionReweighing, annulWarehouseT2QaTicketWeighing, associateWarehouseT2QaCapture, calculateWarehouseT2QaTicketTotals, canCloseWarehouseT2QaTicket, closeWarehouseT2QaTicket, createWarehouseT2QaTicket, hasWarehouseT2QaPendingReweighing } from "./warehouseT2QaTicketModel";

const original = (): WarehouseT2PreviewCapture => ({ id: "cap-original", scaleId: "Balanza 1", pesoBruto: 100, taraUnitaria: 6.2, cantidadJabas: 4, taraTotal: 24.8, pesoNeto: 75.2, avesPorJaba: 10, avesTeoricas: 40, avesReales: 39, capturedAt: "2026-11-11T10:00:00.000Z", source: "simulator", product: { code: "M", description: "Macho", source: "qa_shortcut" }, container: { mode: "catalog", code: "JA", tareKg: 6.2 } });
const replacement = (): WarehouseT2PreviewCapture => ({ ...original(), id: "cap-replacement", id_pesada_anulada: "cap-original", pesoBruto: 104, pesoNeto: 79.2, capturedAt: "2026-11-11T10:05:00.000Z" });
function ticketWithOriginal() {
  const created = createWarehouseT2QaTicket([], { id: "ticket-1", code: "QA-001", position: 1, createdAt: "2026-11-11T09:00:00.000Z" });
  assert.equal(created.ok, true); if (!created.ok) throw new Error("fixture");
  const associated = associateWarehouseT2QaCapture(created.tickets, { ticketId: "ticket-1", capture: original(), associatedAt: "2026-11-11T10:00:00.000Z" });
  assert.equal(associated.ok, true); if (!associated.ok) throw new Error("fixture");
  return associated.tickets;
}

// P5-01: audit event keeps the immutable original but removes it from operating totals.
const before = ticketWithOriginal();
const jsonBefore = JSON.stringify(before[0].weighings[0].capturedSnapshot);
const annulled = annulWarehouseT2QaTicketWeighing(before, { ticketId: "ticket-1", captureId: "cap-original", operatorId: "qa-operator", operatorDisplay: "Operador QA", annulledAt: "2026-11-11T10:01:00.000Z", additionalText: "lectura física errónea" });
assert.equal(annulled.ok, true); if (!annulled.ok) throw new Error("fixture");
assert.equal(JSON.stringify(annulled.ticket.weighings[0].capturedSnapshot), jsonBefore, "original snapshot stays immutable");
assert.equal(annulled.ticket.weighings[0].status, "ANULADA");
assert.deepEqual(annulled.ticket.weighings[0].annulment, { reason: "error de pesada", operatorId: "qa-operator", operatorDisplay: "Operador QA", annulledAt: "2026-11-11T10:01:00.000Z", additionalText: "lectura física errónea" });
assert.equal(calculateWarehouseT2QaTicketTotals(annulled.ticket).weighingCount, 1, "historical count remains");
assert.equal(calculateWarehouseT2QaTicketTotals(annulled.ticket).activeWeighingCount, 0, "valid count excludes annulled");
assert.equal(calculateWarehouseT2QaTicketTotals(annulled.ticket).netWeightKg, 0, "operating total excludes annulled");
assert.equal(hasWarehouseT2QaPendingReweighing(annulled.ticket), true);
assert.equal(canCloseWarehouseT2QaTicket(annulled.ticket), false, "QA safeguard blocks close while pending");

const doubleAnnul = annulWarehouseT2QaTicketWeighing(annulled.tickets, { ticketId: "ticket-1", captureId: "cap-original", operatorId: "qa-operator", operatorDisplay: "Operador QA", annulledAt: "x" });
assert.equal(doubleAnnul.ok, false); if (!doubleAnnul.ok) assert.equal(doubleAnnul.reason, "weighing_already_annulled");
const closedAttempt = closeWarehouseT2QaTicket(annulled.tickets, { ticketId: "ticket-1", closedAt: "x" });
assert.equal(closedAttempt.ok, false); if (!closedAttempt.ok) assert.equal(closedAttempt.reason, "ticket_not_closable");
const changedContainer = associateWarehouseT2QaCapture(annulled.tickets, { ticketId: "ticket-1", capture: { ...replacement(), id: "cap-wrong-container", container: { mode: "catalog", code: "JB", tareKg: 5 } }, associatedAt: "x" });
assert.equal(changedContainer.ok, false); if (!changedContainer.ok) assert.equal(changedContainer.reason, "replacement_identity_mismatch");

// Replacement must be a fresh capture linked to the pending original in this ticket.
const linked = associateWarehouseT2QaCapture(annulled.tickets, { ticketId: "ticket-1", capture: replacement(), associatedAt: "2026-11-11T10:05:00.000Z" });
assert.equal(linked.ok, true); if (!linked.ok) throw new Error("fixture");
assert.equal(linked.ticket.weighings.length, 2, "history contains original and replacement");
assert.equal(linked.ticket.weighings[1].captureId, "cap-replacement");
assert.equal(linked.ticket.weighings[1].capturedSnapshot.id_pesada_anulada, "cap-original");
assert.equal(hasWarehouseT2QaPendingReweighing(linked.ticket), false);
assert.equal(calculateWarehouseT2QaTicketTotals(linked.ticket).weighingCount, 2);
assert.equal(calculateWarehouseT2QaTicketTotals(linked.ticket).activeWeighingCount, 1);
assert.equal(calculateWarehouseT2QaTicketTotals(linked.ticket).netWeightKg, 79.2, "only new physical reading contributes");
assert.equal(canCloseWarehouseT2QaTicket(linked.ticket), true);

const duplicateReplacement = associateWarehouseT2QaCapture(linked.tickets, { ticketId: "ticket-1", capture: { ...replacement(), id: "cap-replacement-2" }, associatedAt: "x" });
assert.equal(duplicateReplacement.ok, false); if (!duplicateReplacement.ok) assert.equal(duplicateReplacement.reason, "replacement_already_registered");
const foreignTicket = createWarehouseT2QaTicket(linked.tickets, { id: "ticket-2", code: "QA-002", position: 2, createdAt: "x" });
assert.equal(foreignTicket.ok, true); if (!foreignTicket.ok) throw new Error("fixture");
const crossTicket = associateWarehouseT2QaCapture(foreignTicket.tickets, { ticketId: "ticket-2", capture: { ...replacement(), id: "cap-cross" }, associatedAt: "x" });
assert.equal(crossTicket.ok, false); if (!crossTicket.ok) assert.equal(crossTicket.reason, "replacement_ticket_mismatch");
const closed = closeWarehouseT2QaTicket(linked.tickets, { ticketId: "ticket-1", closedAt: "x" });
assert.equal(closed.ok, true); if (!closed.ok) throw new Error("fixture");
const closedReweigh = annulWarehouseT2QaTicketWeighing(closed.tickets, { ticketId: "ticket-1", captureId: "cap-replacement", operatorId: "qa-operator", operatorDisplay: "Operador QA", annulledAt: "x" });
assert.equal(closedReweigh.ok, false); if (!closedReweigh.ok) assert.equal(closedReweigh.reason, "ticket_closed");

// P5-02: regression for the reported mixed close. Annulled snapshots remain in history,
// while two SE replacements, one traditional weighing and one independent SE weighing close together.
const units = (id: string, birds: number, net: number, replacementOf?: string): WarehouseT2PreviewCapture => ({
  id, scaleId: "Balanza 1", pesoBruto: net, taraUnitaria: 0, cantidadJabas: 0, taraTotal: 0, pesoNeto: net,
  avesPorJaba: null, avesTeoricas: null, avesReales: birds, capturedAt: "2026-11-11T11:00:00.000Z", source: "simulator",
  product: { code: "SE", description: "Pollo por unidades", source: "qa_shortcut" }, container: { mode: "catalog", code: "SE", tareKg: 0 }, weighingMode: "UNITS_NO_CRATE",
  ...(replacementOf ? { id_pesada_anulada: replacementOf } : {}),
});
const traditional = (id: string, birds: number, net: number): WarehouseT2PreviewCapture => ({
  id, scaleId: "Balanza 1", pesoBruto: net + 6.2, taraUnitaria: 6.2, cantidadJabas: 1, taraTotal: 6.2, pesoNeto: net,
  avesPorJaba: birds, avesTeoricas: birds, avesReales: birds, capturedAt: "2026-11-11T11:00:00.000Z", source: "simulator",
  product: { code: "TR", description: "Pollo tradicional", source: "qa_shortcut" }, container: { mode: "catalog", code: "JA", tareKg: 6.2 },
});
let mixed = createWarehouseT2QaTicket([], { id: "mixed", code: "QA-MIX", position: 3, createdAt: "2026-11-11T10:00:00.000Z" });
assert.equal(mixed.ok, true); if (!mixed.ok) throw new Error("fixture");
for (const item of [units("old-se-1", 1, 10), units("old-se-2", 2, 20)]) {
  mixed = associateWarehouseT2QaCapture(mixed.tickets, { ticketId: "mixed", capture: item, associatedAt: "x" });
  assert.equal(mixed.ok, true); if (!mixed.ok) throw new Error("fixture");
}
for (const id of ["old-se-1", "old-se-2"]) {
  mixed = annulWarehouseT2QaTicketWeighing(mixed.tickets, { ticketId: "mixed", captureId: id, operatorId: "qa-operator", operatorDisplay: "Operador QA", annulledAt: "x" });
  assert.equal(mixed.ok, true); if (!mixed.ok) throw new Error("fixture");
}
for (const item of [units("new-se-1", 1, 20, "old-se-1"), units("new-se-2", 2, 30, "old-se-2"), traditional("traditional", 3, 40), units("independent-se", 1, 14.6)]) {
  mixed = associateWarehouseT2QaCapture(mixed.tickets, { ticketId: "mixed", capture: item, associatedAt: "x" });
  assert.equal(mixed.ok, true); if (!mixed.ok) throw new Error("fixture");
}
assert.equal(hasWarehouseT2QaPendingReweighing(mixed.ticket), false, "all annulled snapshots have a replacement");
assert.deepEqual(calculateWarehouseT2QaTicketTotals(mixed.ticket), { weighingCount: 6, activeWeighingCount: 4, grossWeightKg: 110.8, totalTareKg: 6.2, netWeightKg: 104.6, crateCount: 1, actualBirds: 7 }, "only four current snapshots contribute to the reported mixed totals");
assert.equal(canCloseWarehouseT2QaTicket(mixed.ticket), true, "valid traditional and SE weighings may close together");
const mixedClosed = closeWarehouseT2QaTicket(mixed.tickets, { ticketId: "mixed", closedAt: "x" });
assert.equal(mixedClosed.ok, true, "the reported mixed ticket closes without weakening validation");

console.log("Warehouse T2 P5 reweighing QA passed.");

// RC2: exercise the same session transition invoked by the HMI controller.
const second = associateWarehouseT2QaCapture(before, { ticketId: "ticket-1", capture: { ...original(), id: "cap-b" }, associatedAt: "x" });
assert.equal(second.ok, true); if (!second.ok) throw new Error("fixture");
const other = createWarehouseT2QaTicket(second.tickets, { id: "ticket-2", code: "QA-002", position: 2, createdAt: "x" });
assert.equal(other.ok, true); if (!other.ok) throw new Error("fixture");
const duplicateTicket = createWarehouseT2QaTicket(other.tickets, { id: "ticket-1", code: "QA-DUP", position: 3, createdAt: "x" });
assert.equal(duplicateTicket.ok, false); if (!duplicateTicket.ok) assert.equal(duplicateTicket.reason, "duplicate_ticket_id");
const argsA = { ticketId: "ticket-1", captureId: "cap-original", operatorId: "qa", operatorDisplay: "QA", annulledAt: "x" };
const a = startWarehouseT2QaSessionReweighing(other.tickets, argsA);
assert.equal(a.ok, true); if (!a.ok) throw new Error("fixture");
const unchanged = JSON.stringify(a.tickets);
const blocked = startWarehouseT2QaSessionReweighing(a.tickets, { ...argsA, captureId: "cap-b" });
assert.equal(blocked.ok, false); if (!blocked.ok) assert.equal(blocked.reason, "reweighing_pending");
assert.equal(JSON.stringify(blocked.tickets), unchanged);
const blockedOther = startWarehouseT2QaSessionReweighing(a.tickets, { ...argsA, ticketId: "ticket-2", captureId: "other" });
assert.equal(blockedOther.ok, false);
assert.equal(findWarehouseT2QaPendingReweighing(blockedOther.tickets)?.weighing.captureId, "cap-original");
assert.equal(findWarehouseT2QaPendingReweighing(blockedOther.tickets)?.ticket.id, "ticket-1");
assert.equal(canCloseWarehouseT2QaTicket(a.ticket), false);
const wrongProduct = associateWarehouseT2QaCapture(a.tickets, { ticketId: "ticket-1", capture: { ...replacement(), product: { code: "OTHER", description: "Other", source: "qa_shortcut" } }, associatedAt: "x" });
assert.equal(wrongProduct.ok, false); if (!wrongProduct.ok) assert.equal(wrongProduct.reason, "replacement_identity_mismatch");
const resolved = associateWarehouseT2QaCapture(a.tickets, { ticketId: "ticket-1", capture: replacement(), associatedAt: "x" });
assert.equal(resolved.ok, true); if (!resolved.ok) throw new Error("fixture");
assert.equal(findWarehouseT2QaPendingReweighing(resolved.tickets), null);
assert.equal(canCloseWarehouseT2QaTicket(resolved.ticket), true);
assert.equal(resolved.ticket.weighings[0].status, "ANULADA");
assert.equal(resolved.ticket.weighings[0].annulment?.operatorId, "qa");
assert.equal(resolved.ticket.weighings[2].capturedSnapshot.id_pesada_anulada, "cap-original");
assert.equal(calculateWarehouseT2QaTicketTotals(resolved.ticket).netWeightKg, 154.4);
const b = startWarehouseT2QaSessionReweighing(resolved.tickets, { ...argsA, captureId: "cap-b" });
assert.equal(b.ok, true);
