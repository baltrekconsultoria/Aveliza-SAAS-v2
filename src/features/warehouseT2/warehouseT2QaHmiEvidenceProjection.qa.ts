import { strict as assert } from "node:assert";
import { associateWarehouseT2QaCapture, closeWarehouseT2QaTicket, createWarehouseT2QaTicket, type WarehouseT2QaTicket } from "./warehouseT2QaTicketModel";
import { projectWarehouseT2QaHmiEvidence } from "./warehouseT2QaHmiEvidenceProjection";
import type { WarehouseT2PreviewCapture } from "./types";

const capture = (id: string, net: number, product: WarehouseT2PreviewCapture["product"] = { code: "P-01", description: "Pollo", source: "qa_shortcut" }, container: WarehouseT2PreviewCapture["container"] = { mode: "catalog", code: "BMA", tareKg: 2.2 }) => ({
  id, scaleId: "B-01", pesoBruto: net + 11, taraUnitaria: 2.2, cantidadJabas: 5, taraTotal: 11, pesoNeto: net,
  avesPorJaba: 4, avesTeoricas: 20, avesReales: 19, capturedAt: "2026-11-06T10:00:00.000Z", source: "simulator" as const, product, container,
});
const ticket = (id: string, position: number): WarehouseT2QaTicket => {
  const created = createWarehouseT2QaTicket([], { id, code: `QA-${position}`, position, createdAt: "2026-11-06T09:00:00.000Z" });
  assert.equal(created.ok, true); if (!created.ok) throw new Error("fixture"); return created.ticket;
};
const add = (tickets: readonly WarehouseT2QaTicket[], ticketId: string, item: WarehouseT2PreviewCapture) => {
  const result = associateWarehouseT2QaCapture(tickets, { ticketId, capture: item, associatedAt: "2026-11-06T10:01:00.000Z" });
  assert.equal(result.ok, true); if (!result.ok) throw new Error("fixture"); return result.tickets;
};

const open = ticket("open", 1);
assert.equal(projectWarehouseT2QaHmiEvidence([open])[0].weighingCount, 0, "open ticket without weighings is visible");
let one = add([open], open.id, capture("cap-1", 90));
let evidence = projectWarehouseT2QaHmiEvidence(one)[0];
assert.equal(evidence.captures.length, 1); assert.equal(evidence.netWeightKg, 90); assert.equal(evidence.crateCount, 5);
one = add(one, open.id, capture("cap-2", 110)); evidence = projectWarehouseT2QaHmiEvidence(one)[0];
assert.deepEqual([evidence.weighingCount, evidence.grossWeightKg, evidence.tareKg, evidence.netWeightKg, evidence.crateCount, evidence.actualBirds], [2, 222, 22, 200, 10, 38], "multiple snapshots total correctly");
const closed = closeWarehouseT2QaTicket(one, { ticketId: open.id, closedAt: "2026-11-06T11:00:00.000Z" });
assert.equal(closed.ok, true); if (!closed.ok) throw new Error("fixture");
assert.equal(projectWarehouseT2QaHmiEvidence(closed.tickets)[0].status, "CLOSED", "closed status and date are projected");
const second = ticket("second", 2); assert.deepEqual(projectWarehouseT2QaHmiEvidence([...closed.tickets, second]).map((item) => item.ticketId), ["open", "second"], "tickets stay independent");
const original = capture("immutable", 50); const historical = add([ticket("history", 3)], "history", original); original.pesoNeto = 999;
assert.equal(projectWarehouseT2QaHmiEvidence(historical)[0].captures[0].netWeightKg, 50, "snapshot history remains immutable");
const missingIdentity = projectWarehouseT2QaHmiEvidence(add([ticket("identity", 4)], "identity", capture("cap-null", 70, null, { mode: "without_catalog", code: null, tareKg: 2, origin: "manual" })))[0].captures[0];
assert.equal(missingIdentity.product, null, "unselected product remains null"); assert.equal(missingIdentity.container.code, null, "container without catalog remains unset");
assert.deepEqual(Object.keys(evidence).filter((key) => /lote|origen|destino|pesada/i.test(key)), [], "projection invents no lot, lineage or route fields");
console.log("Warehouse T2 HMI evidence projection QA passed: read-only ticket snapshots preserve their real evidence.");
