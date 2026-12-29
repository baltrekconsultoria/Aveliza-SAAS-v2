import { strict as assert } from "node:assert";
import { cloneWarehouseT2QaCaptureSnapshot } from "./warehouseT2QaCaptureSnapshot";
import { findWarehouseT2QaCrateType } from "./warehouseT2QaCrateTypes";
import { initialWarehouseT2QaShortcuts } from "./warehouseT2QaShortcuts";
import { associateWarehouseT2QaCapture, calculateWarehouseT2QaTicketTotals, closeWarehouseT2QaTicket, createWarehouseT2QaTicket } from "./warehouseT2QaTicketModel";
import { registerWarehouseT2QaCapture } from "./warehouseT2QaRegistrationModel";
import type { WarehouseT2PreviewCapture } from "./types";

const base = (overrides: Partial<WarehouseT2PreviewCapture> = {}): WarehouseT2PreviewCapture => ({
  id: "capture-1", scaleId: "BAL-01", pesoBruto: 100, taraUnitaria: 2.1, cantidadJabas: 4, taraTotal: 8.4, pesoNeto: 91.6,
  avesPorJaba: 6, avesTeoricas: 24, avesReales: 24, capturedAt: "2026-11-04T10:00:00.000Z", source: "simulator",
  product: null, container: { mode: "without_catalog", code: null, tareKg: 2.1, origin: "qa_default" }, ...overrides,
});

assert.equal(base().product, null, "01 capture without product stays allowed");
const m6 = initialWarehouseT2QaShortcuts.find((item) => item.code === "M6")!;
const h8 = initialWarehouseT2QaShortcuts.find((item) => item.code === "H8")!;
assert.deepEqual({ code: m6.product.code, description: m6.product.description, source: "qa_shortcut" }, { code: "M", description: "Macho", source: "qa_shortcut" }, "02 M6 product identity");
assert.deepEqual({ code: h8.product.code, description: h8.product.description, source: "qa_shortcut" }, { code: "H", description: "Hembra", source: "qa_shortcut" }, "03 H8 product identity");
const custom = base({ product: { code: "X", description: "Personalizado", source: "qa_shortcut" } });
assert.equal(custom.product?.description, "Personalizado", "04 explicit custom product");
assert.equal({ ...custom, avesPorJaba: 8 }.product?.code, "X", "05 birds per crate edit preserves product");
assert.equal({ ...custom, cantidadJabas: 8 }.product?.code, "X", "06 crate edit preserves product");
assert.deepEqual(findWarehouseT2QaCrateType("JC"), { code: "JC", tareKg: 6.9, source: "functional_reference" }, "07 JC catalog reference");
assert.equal(findWarehouseT2QaCrateType("M")?.tareKg, 7, "08 M crate is 7 kg and unrelated to product");
const manual = base({ taraUnitaria: 2.5, container: { mode: "without_catalog", code: null, tareKg: 2.5, origin: "manual" } });
assert.equal(manual.container.mode, "without_catalog", "09 manual tare has no crate code");
const defaultCapture = base();
assert.equal(defaultCapture.container.mode === "without_catalog" ? defaultCapture.container.origin : null, "qa_default", "10 initial tare is QA default");
const catalog = base({ product: { code: "M", description: "Macho", source: "qa_shortcut" }, taraUnitaria: 7, container: { mode: "catalog", code: "M", tareKg: 7 } });
assert.equal(catalog.product?.code, "M", "11 product and container are independent");
const historical = cloneWarehouseT2QaCaptureSnapshot(catalog);
(catalog.product as { description: string }).description = "Cambio posterior"; (catalog.container as { tareKg: number }).tareKg = 99;
assert.equal(historical.product?.description, "Macho", "12 snapshot product is original"); assert.equal(historical.container.tareKg, 7, "13 snapshot container is original");
const made = createWarehouseT2QaTicket([], { id: "ticket", code: "QA-001", position: 1, createdAt: "x" }); if (!made.ok) throw new Error("ticket fixture");
const associated = associateWarehouseT2QaCapture(made.tickets, { ticketId: "ticket", capture: catalog, associatedAt: "x" }); if (!associated.ok) throw new Error("association fixture");
assert.equal(associated.ticket.weighings[0].capturedSnapshot.container.tareKg, 99, "14 ticket copies capture current values");
(catalog.container as { tareKg: number }).tareKg = 12;
assert.equal(associated.ticket.weighings[0].capturedSnapshot.container.tareKg, 99, "15 ticket nested copy independent");
const registration = registerWarehouseT2QaCapture({ tickets: [], captures: [catalog], registrations: [], captureId: catalog.id, syntheticDestinationId: "qa-destination-a", registeredAt: "x" });
(catalog.product as { description: string }).description = "Otra mutación";
assert.equal(registration[0].capturedSnapshot.product?.description, "Cambio posterior", "16 registration nested copy independent");
const closingCapture = base({ id: "capture-close", product: { code: "M", description: "Cambio posterior", source: "qa_shortcut" }, taraUnitaria: 7, cantidadJabas: 4, taraTotal: 28, pesoNeto: 72, container: { mode: "catalog", code: "M", tareKg: 7 } });
const closingTicket = createWarehouseT2QaTicket([], { id: "closing-ticket", code: "QA-close", position: 2, createdAt: "x" }); if (!closingTicket.ok) throw new Error("closing ticket fixture");
const closingAssociated = associateWarehouseT2QaCapture(closingTicket.tickets, { ticketId: "closing-ticket", capture: closingCapture, associatedAt: "x" }); if (!closingAssociated.ok) throw new Error("closing association fixture");
const closed = closeWarehouseT2QaTicket(closingAssociated.tickets, { ticketId: "closing-ticket", closedAt: "y" }); if (!closed.ok) throw new Error("closing fixture");
assert.equal(closed.ticket.weighings[0].capturedSnapshot.product?.description, "Cambio posterior", "17 closed ticket preserves identity");
const second = base({ id: "capture-2", product: null, container: { mode: "without_catalog", code: null, tareKg: 2.1, origin: "qa_default" } });
const mixed = associateWarehouseT2QaCapture(associated.tickets, { ticketId: "ticket", capture: second, associatedAt: "x" }); if (!mixed.ok) throw new Error("mixed fixture");
assert.equal(mixed.ticket.weighings.length, 2, "18 mixed ticket retains per-weighing identities");
assert.equal(calculateWarehouseT2QaTicketTotals(mixed.ticket).netWeightKg, 183.2, "19 totals unchanged");
assert.equal(associateWarehouseT2QaCapture(mixed.tickets, { ticketId: "ticket", capture: second, associatedAt: "x" }).ok, false, "20 duplicate protection unchanged");
console.log("Warehouse T2 QA capture identity passed.");
