import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { initialWarehouseT2QaMovementTransition, presentWarehouseT2QaHistoricalWeighings, presentWarehouseT2QaMovementTransitionMessage, reduceWarehouseT2QaMovementTransition } from "./WarehouseT2QaMovementsView";
import { createWarehouseT2QaMovementDraft, isWarehouseT2QaMovementFlowAllowed, warehouseT2QaMovementLocations } from "./warehouseT2QaMovementModel";
import type { WarehouseT2QaMovementTicketSnapshot } from "./warehouseT2QaMovementModel";
import { associateWarehouseT2QaCapture, closeWarehouseT2QaTicket, createWarehouseT2QaTicket } from "./warehouseT2QaTicketModel";
import type { WarehouseT2PreviewCapture } from "./types";

const view = readFileSync(new URL("./WarehouseT2QaMovementsView.tsx", import.meta.url), "utf8");
const preview = readFileSync(new URL("./WarehouseT2PreviewPage.tsx", import.meta.url), "utf8");

assert.match(preview, /"movements"/, "01 fifth QA tab is present");
assert.match(preview, /Tablero de despacho[\s\S]*Hoja de despacho QA[\s\S]*Pesaje HMI[\s\S]*Pedidos de Venta QA[\s\S]*Movimientos QA/, "02 prior tabs remain intact");
assert.match(preview, /useState<[^>]+>\("dispatch"\)/, "03 dispatch remains initial");
assert.match(view, /tickets: readonly WarehouseT2QaTicket\[\]/, "04 tickets are shared through props");
assert.match(preview, /useReducer\(reduceWarehouseT2QaMovementTransition, initialWarehouseT2QaMovementTransition\)/, "05 movements remain in Preview reducer state across tab changes");
assert.doesNotMatch(preview + view, /localStorage|sessionStorage|indexedDB|fetch\(/, "06 refresh is the only simulation reset and there is no persistence");
assert.equal(createWarehouseT2QaMovementDraft([], { id: "r", code: "R", movementType: "RECEPTION", originId: "TRANSITO_T1", destinationId: "TEMPORAL_M1", createdAt: "now" }).ok, true, "07 reception uses model");
assert.equal(createWarehouseT2QaMovementDraft([], { id: "t", code: "T", movementType: "TRANSFER", originId: "TEMPORAL_M1", destinationId: "FIJO_M1", createdAt: "now" }).ok, true, "08 transfer uses model");
assert.equal(createWarehouseT2QaMovementDraft([], { id: "d", code: "D", movementType: "DISPATCH", originId: "FIJO_M1", destinationId: "MOVIL_QA", createdAt: "now", references: { syntheticOrderReference: "O", syntheticLoadTripReference: "L" } }).ok, true, "09 dispatch needs references");
assert.equal(createWarehouseT2QaMovementDraft([], { id: "x", code: "X", movementType: "DISPATCH", originId: "FIJO_M1", destinationId: "MOVIL_QA", createdAt: "now" }).ok, false, "10 rejects dispatch without references");
assert.equal(isWarehouseT2QaMovementFlowAllowed("RECEPTION", "FIJO_M1", "TEMPORAL_M1"), false, "11 model rejects invalid flow");
assert.match(view, /linkWarehouseT2QaMovementTicket/, "12 links tickets through model");
assert.match(view, /Ticket abierto: pendiente de cierre/, "13 warns about open ticket");
assert.match(view, /validateWarehouseT2QaMovementRegistration/, "14 closed ticket validation comes from model");
assert.match(view, /registerWarehouseT2QaMovement/, "15 registration comes from model");
assert.match(view, /ticket_empty[\s\S]*product_not_selected[\s\S]*tare_not_from_catalog/, "16 validation reasons have operator labels");
assert.match(view, /ticket_already_registered[\s\S]*capture_already_registered/, "17 reuse reasons have operator labels");
assert.match(view, /cancelWarehouseT2QaMovementDraft/, "18 cancellation comes from model");
assert.match(view, /ticketSnapshot/, "19 history reads registered ticket snapshot");
assert.match(view, /presentWarehouseT2QaHistoricalWeighings\(selected\.ticketSnapshot\)/, "20 registered detail presents only ticketSnapshot weighings");
assert.doesNotMatch(view, /selectedProduct|selectedCrateTypeCode|findWarehouseT2QaCrateType/, "21 historical detail does not reconstruct product or container from current form or catalog");
const historicalSnapshot: WarehouseT2QaMovementTicketSnapshot = {
  ticketId: "historical-ticket", ticketCode: "T-HIST", ticketPosition: 3, ticketCreatedAt: "2026-01-01T00:00:00.000Z", ticketClosedAt: "2026-01-01T01:00:00.000Z", totals: { weighingCount: 3, grossWeightKg: 90, totalTareKg: 12, netWeightKg: 78, crateCount: 6, actualBirds: 60 },
  weighings: [
    { captureId: "capture-catalog", associatedAt: "2026-01-01T00:10:00.000Z", capturedSnapshot: { id: "live-should-not-be-used", scaleId: "S1", pesoBruto: 30, taraUnitaria: 2, cantidadJabas: 2, taraTotal: 4, pesoNeto: 26, avesPorJaba: 10, avesTeoricas: 20, avesReales: 19, capturedAt: "2026-01-01T00:10:00.000Z", source: "simulator", product: { code: "P-CAT", description: "Producto histórico catálogo", source: "qa_shortcut" }, container: { mode: "catalog", code: "ENV-HIST", tareKg: 2 } } },
    { captureId: "capture-default", associatedAt: "2026-01-01T00:20:00.000Z", capturedSnapshot: { id: "live-should-not-be-used-2", scaleId: "S1", pesoBruto: 31, taraUnitaria: 1.5, cantidadJabas: 2, taraTotal: 3, pesoNeto: 28, avesPorJaba: 11, avesTeoricas: 22, avesReales: 21, capturedAt: "2026-01-01T00:20:00.000Z", source: "simulator", product: null, container: { mode: "without_catalog", code: null, tareKg: 1.5, origin: "qa_default" } } },
    { captureId: "capture-manual", associatedAt: "2026-01-01T00:30:00.000Z", capturedSnapshot: { id: "live-should-not-be-used-3", scaleId: "S1", pesoBruto: 29, taraUnitaria: 2.5, cantidadJabas: 2, taraTotal: 5, pesoNeto: 24, avesPorJaba: 12, avesTeoricas: 24, avesReales: 20, capturedAt: "2026-01-01T00:30:00.000Z", source: "simulator", product: { code: "P-MAN", description: "Producto histórico manual", source: "qa_shortcut" }, container: { mode: "without_catalog", code: null, tareKg: 2.5, origin: "manual" } } },
  ],
};
const historicalDetails = presentWarehouseT2QaHistoricalWeighings(historicalSnapshot);
assert.deepEqual(historicalDetails.map((detail) => [detail.captureId, detail.product, detail.container, detail.tareUnit, detail.tareTotal, detail.tareOrigin, detail.grossWeight, detail.netWeight, detail.crateCount, detail.birdsPerCrate, detail.actualBirds]), [
  ["capture-catalog", "Producto histórico catálogo", "ENV-HIST", 2, 4, "catalog", 30, 26, 2, 10, 19],
  ["capture-default", "Sin producto", "Sin selección", 1.5, 3, "qa_default", 31, 28, 2, 11, 21],
  ["capture-manual", "Producto histórico manual", "Sin selección", 2.5, 5, "manual", 29, 24, 2, 12, 20],
], "22 each historical weighing preserves its own snapshot identity, tare origin, measures, and CaptureId");
assert.match(view, /calculateWarehouseT2QaMovementHistorySummary/, "21 summary is model-derived");
assert.match(view, /No representa inventario, existencias ni saldo disponible/, "22 no stock is presented");
assert.match(view, /role="dialog"[\s\S]*aria-modal="true"/, "23 confirmation dialogs are accessible");
assert.match(view, /event\.key === "Escape"/, "24 Escape closes dialogs");
assert.equal(warehouseT2QaMovementLocations.length, 7, "25 uses only approved locations");

const validCapture: WarehouseT2PreviewCapture = { id: "capture-transition", scaleId: "BAL-01", pesoBruto: 100, taraUnitaria: 7, cantidadJabas: 4, taraTotal: 28, pesoNeto: 72, avesPorJaba: 8, avesTeoricas: 32, avesReales: 31, capturedAt: "2026-11-04T10:00:00.000Z", source: "simulator", product: { code: "M", description: "Macho", source: "qa_shortcut" }, container: { mode: "catalog", code: "M", tareKg: 7 } };
const newClosedTicket = (id: string) => {
  const made = createWarehouseT2QaTicket([], { id, code: `T-${id}`, position: 1, createdAt: "created" }); if (!("ticket" in made)) throw new Error("ticket fixture");
  const associated = associateWarehouseT2QaCapture(made.tickets, { ticketId: id, capture: { ...validCapture, id: `capture-${id}` }, associatedAt: "associated" }); if (!("ticket" in associated)) throw new Error("association fixture");
  const closed = closeWarehouseT2QaTicket(associated.tickets, { ticketId: id, closedAt: "closed" }); if (!("ticket" in closed)) throw new Error("closure fixture"); return closed.ticket;
};
const transitionDraft = (id: string, ticketId?: string) => ({ operation: "create" as const, requestId: `create:${id}`, input: { id, code: `M-${id}`, movementType: "RECEPTION" as const, originId: "TRANSITO_T1" as const, destinationId: "TEMPORAL_M1" as const, createdAt: "created", ...(ticketId ? { linkedTicketId: ticketId } : {}) } });
const ticketA = newClosedTicket("A");
let transition = reduceWarehouseT2QaMovementTransition(initialWarehouseT2QaMovementTransition, transitionDraft("one"));
transition = reduceWarehouseT2QaMovementTransition(transition, { operation: "link", requestId: "link:one", tickets: [ticketA], input: { movementId: "one", ticketId: ticketA.id } });
const beforeRegistration = transition;
transition = reduceWarehouseT2QaMovementTransition(transition, { operation: "register", requestId: "register:one", tickets: [ticketA], input: { movementId: "one", registeredAt: "registered" } });
assert.equal(transition.ok, true, "26 accepted registration is observable");
assert.equal(presentWarehouseT2QaMovementTransitionMessage(transition), "Movimiento registrado QA.", "27 success message follows accepted registration");
assert.equal(transition.movements.filter((movement) => movement.status === "REGISTERED_QA").length, 1, "28 exactly one registration");
const registeredSnapshot = transition.movements[0].ticketSnapshot;
const repeated = reduceWarehouseT2QaMovementTransition(transition, { operation: "register", requestId: "register:one-again", tickets: [ticketA], input: { movementId: "one", registeredAt: "again" } });
assert.equal(repeated.ok, false, "29 rapid repeated confirmation is rejected");
assert.equal(repeated.movements.filter((movement) => movement.status === "REGISTERED_QA").length, 1, "30 rapid confirmations cannot create a second registration");
assert.strictEqual(repeated.movements, transition.movements, "31 rejected registration preserves prior collection");
assert.strictEqual(repeated.movements[0].ticketSnapshot, registeredSnapshot, "32 registered snapshot is preserved");
const staleRegistration = reduceWarehouseT2QaMovementTransition(beforeRegistration, { operation: "cancel", requestId: "cancel:one", input: { movementId: "one", cancelledAt: "cancelled", reason: "Cambio intermedio" } });
const staleResult = reduceWarehouseT2QaMovementTransition(staleRegistration, { operation: "register", requestId: "register:stale", tickets: [ticketA], input: { movementId: "one", registeredAt: "late" } });
assert.equal(staleResult.ok, false, "33 intermediate state change rejects definitive registration");
assert.equal(presentWarehouseT2QaMovementTransitionMessage(staleResult), "Esta operación solo está permitida para borradores.", "34 rejected registration reports actual reason, never success");
assert.strictEqual(staleResult.movements, staleRegistration.movements, "35 intermediate rejection does not mutate collection");
const rejectedCancel = reduceWarehouseT2QaMovementTransition(transition, { operation: "cancel", requestId: "cancel:registered", input: { movementId: "one", cancelledAt: "late", reason: "No" } });
assert.equal(rejectedCancel.ok, false, "36 rejected cancellation is observable"); assert.notEqual(presentWarehouseT2QaMovementTransitionMessage(rejectedCancel), "Borrador cancelado QA.", "37 rejected cancellation never announces success");
const rejectedLink = reduceWarehouseT2QaMovementTransition(transition, { operation: "link", requestId: "link:registered", tickets: [ticketA], input: { movementId: "one", ticketId: ticketA.id } });
assert.equal(rejectedLink.ok, false, "38 rejected link is observable"); assert.notEqual(presentWarehouseT2QaMovementTransitionMessage(rejectedLink), "Ticket vinculado al borrador.", "39 rejected link never announces success");
const rejectedCreate = reduceWarehouseT2QaMovementTransition(transition, transitionDraft("one"));
assert.equal(rejectedCreate.ok, false, "40 rejected creation is observable"); assert.notEqual(presentWarehouseT2QaMovementTransitionMessage(rejectedCreate), "Borrador QA creado.", "41 rejected creation never announces success");

console.log("Warehouse T2 QA movements view passed: model-backed UI, shared session state, and isolated QA history.");
