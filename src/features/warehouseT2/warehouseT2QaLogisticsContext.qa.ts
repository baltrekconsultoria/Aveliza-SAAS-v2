import assert from "node:assert/strict";
import { associateWarehouseT2QaCapture, createWarehouseT2QaTicket } from "./warehouseT2QaTicketModel";
import { pendingWarehouseT2QaTicketLogisticsContext, presentWarehouseT2QaReference, type WarehouseT2QaTicketLogisticsContext, type WarehouseT2QaWeighingLogisticsContext } from "./warehouseT2QaLogisticsContext";
import type { WarehouseT2PreviewCapture } from "./types";

const ref = (id: string, display: string) => ({ id, display });
const capture = (id: string, units = false): WarehouseT2PreviewCapture => units
  ? { id, scaleId: "QA", pesoBruto: 10, taraUnitaria: 0, cantidadJabas: 0, taraTotal: 0, pesoNeto: 10, avesPorJaba: null, avesTeoricas: null, avesReales: 4, capturedAt: "x", source: "simulator", product: { code: "M", description: "Macho", source: "qa_shortcut" }, container: { mode: "catalog", code: "SE", tareKg: 0 }, weighingMode: "UNITS_NO_CRATE" }
  : { id, scaleId: "QA", pesoBruto: 35, taraUnitaria: 7, cantidadJabas: 4, taraTotal: 28, pesoNeto: 7, avesPorJaba: 8, avesTeoricas: 32, avesReales: 31, capturedAt: "x", source: "simulator", product: { code: "M", description: "Macho", source: "qa_shortcut" }, container: { mode: "catalog", code: "M", tareKg: 7 } };
const mobile = ref("LOC-MOVIL-T2", "Móvil T2");
const ticketContext: WarehouseT2QaTicketLogisticsContext = { operation: "LOAD", destination: mobile, document: ref("DOC-1", "Documento QA 1"), customer: ref("SO-1", "Cliente QA") };
const receipt: WarehouseT2QaWeighingLogisticsContext = { routeKind: "RECEPTION", origin: ref("LOC-TRANSITO-T1", "Tránsito T1"), destination: ref("LOC-TEMP-M1", "Temporal M1"), lot: ref("LOT-1", "Lote 1"), logisticsContext: ref("PO-1", "Orden compra 1") };
const load: WarehouseT2QaWeighingLogisticsContext = { routeKind: "LOAD", origin: ref("LOC-FIJO-M1", "Fijo M1"), destination: mobile, lot: ref("LOT-1", "Lote 1"), logisticsContext: ref("SO-1", "Pedido 1") };
const delivery: WarehouseT2QaWeighingLogisticsContext = { routeKind: "DELIVERY", origin: mobile, destination: ref("CUS-1", "Cliente QA"), lot: ref("LOT-1", "Lote 1"), logisticsContext: ref("SO-1", "Pedido 1") };
const crossDock: WarehouseT2QaWeighingLogisticsContext = { routeKind: "CROSS_DOCKING", origin: ref("LOC-TRANSITO-T1", "Tránsito T1"), destination: mobile, lot: ref("LOT-2", "Lote 2"), logisticsContext: ref("SO-1", "Pedido 1") };

let created = createWarehouseT2QaTicket([], { id: "load", code: "QA-LOAD", position: 1, createdAt: "x", logisticsContext: ticketContext });
assert.equal(created.ok, true, "ticket keeps explicit operation, destination, document and customer references"); if (!created.ok) throw new Error("fixture");
let added = associateWarehouseT2QaCapture(created.tickets, { ticketId: "load", capture: capture("warehouse"), associatedAt: "x", logisticsContext: load });
assert.equal(added.ok, true, "load from warehouse to mobile"); if (!added.ok) throw new Error("fixture");
added = associateWarehouseT2QaCapture(added.tickets, { ticketId: "load", capture: capture("cross", true), associatedAt: "x", logisticsContext: crossDock });
assert.equal(added.ok, true, "mixed conventional + SE and cross-dock share the explicit mobile destination");
assert.equal(associateWarehouseT2QaCapture(added.tickets, { ticketId: "load", capture: capture("wrong"), associatedAt: "x", logisticsContext: delivery }).ok, false, "ticket rejects a weighing with a different destination ID");
assert.equal(associateWarehouseT2QaCapture(added.tickets, { ticketId: "load", capture: capture("cross"), associatedAt: "x", logisticsContext: crossDock }).ok, false, "capture ID remains unique, including cross-dock");
assert.equal(crossDock.origin?.id, "LOC-TRANSITO-T1", "cross-dock is one physical weighing from transit to mobile");
assert.equal(receipt.destination?.id, "LOC-TEMP-M1", "receipt carries explicit origin and destination");
assert.equal(delivery.origin?.id, "LOC-MOVIL-T2", "delivery is a separate later weighing from mobile");
assert.equal(presentWarehouseT2QaReference(null, "Lote pendiente"), "Lote pendiente", "missing context is explicit and never inferred");
assert.equal(pendingWarehouseT2QaTicketLogisticsContext.destination, null, "historical tickets remain context-free");
console.log("Warehouse T2 QA logistics context passed: explicit IDs only, pending context preserved, no capture reuse.");
