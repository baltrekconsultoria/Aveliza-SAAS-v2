import assert from "node:assert/strict";
import { projectWarehouseT2SalesOrdersForQa } from "./warehouseT2SalesOrderQaProjection";

const sixQuantities = {
  cantidad: 101, cantidadhembra: 202, cantidadmacho: 303,
  Cantidad_confirmada: 404, Hembra_Confirmado: 505, Macho_confirmado: 606,
};

const headers = [
  { id: "confirmed", fields: { Title: "Mismo Title", cliente: "A", Estado_venta: "Confirmado" } },
  { id: "presale", fields: { Title: "Mismo Title", cliente: "B", Estado_venta: "Pre-venta" } },
  { id: "unknown", fields: { Title: "Desconocido", cliente: "C", Estado_venta: "Pendiente" } },
  { id: "missing-status", fields: { Title: "Ausente", cliente: "D" } },
  { id: "customer-mismatch", fields: { Title: "Cliente distinto", cliente: "Cliente cabecera", Estado_venta: "Confirmado" } },
  { id: 99, fields: { Title: "ID inválido", cliente: "E", Estado_venta: "Confirmado" } },
  { id: "duplicate-id", fields: { Title: "Dup A", cliente: "F", Estado_venta: "Confirmado" } },
  { id: "duplicate-id", fields: { Title: "Dup B", cliente: "G", Estado_venta: "Pre-venta" } },
  { fields: { Title: "Sin ID", cliente: "H", Estado_venta: "Confirmado" } },
];
const details = [
  { id: "confirmed-1", fields: { Title: "Mismo Title", cliente: "A", ...sixQuantities } },
  { id: "confirmed-2", fields: { Title: "Mismo Title", cliente: "A" } },
  { id: "customer-mismatch-detail", fields: { Title: "Cliente distinto", cliente: "Cliente detalle" } },
  { id: "orphan", fields: { Title: "No existe", cliente: "Z" } },
];
const before = structuredClone({ headers, details });
const projection = projectWarehouseT2SalesOrdersForQa(headers, details);

assert.deepEqual({ headers, details }, before, "projection must not mutate inputs");
assert.equal(projection.orders.length, 7, "invalid technical Graph IDs are diagnosed, not normalized into orders");
assert.equal(projection.orders.filter((order) => order.associationStatus === "matched").length, 5);
assert.deepEqual(
  projection.orders.filter((order) => order.associationStatus === "matched").map((order) => [order.technicalIdentity.externalId, order.status?.classification, order.status?.eligibleByStatus]),
  [["confirmed", "eligible_by_status", true], ["presale", "ineligible_presale", false], ["unknown", "unresolved_unrecognized", false], ["missing-status", "unresolved_missing", false], ["customer-mismatch", "eligible_by_status", true]],
);
assert.equal(projection.orders.find((order) => order.technicalIdentity.externalId === "missing-status")?.status?.classification, "unresolved_missing");
assert.equal(projection.orders.find((order) => order.technicalIdentity.externalId === "duplicate-id")?.associationStatus, "ambiguous_header_identity");
assert.ok(projection.unassociatedStatusEvaluations.some((item) => item.associationStatus === "invalid_technical_id"));
assert.ok(projection.unassociatedStatusEvaluations.some((item) => item.associationStatus === "missing_technical_id"));
assert.equal(projection.unassociatedStatusEvaluations.filter((item) => item.associationStatus === "ambiguous_header_identity").length, 2);
assert.ok(projection.adapterDiagnostics.some((issue) => issue.code === "invalid_graph_item_id_type"));
assert.ok(projection.adapterDiagnostics.some((issue) => issue.code === "missing_graph_item_id"));
assert.ok(projection.mappingDiagnostics.some((issue) => issue.code === "duplicate_header_title"));
assert.ok(projection.mappingDiagnostics.some((issue) => issue.code === "orphan_detail_title"));
assert.ok(projection.mappingDiagnostics.some((issue) => issue.code === "customer_mismatch"));
assert.ok(projection.orders.find((order) => order.technicalIdentity.externalId === "customer-mismatch")?.mappingDiagnostics.some((issue) => issue.code === "customer_mismatch"));

const confirmed = projection.orders.find((order) => order.technicalIdentity.externalId === "confirmed");
assert.equal(confirmed?.lines.length, 0, "same Title headers must not arbitrarily receive details");
assert.ok(projection.orders.every((order) => order.technicalIdentity.externalId !== "presale" || order.status?.eligibleByStatus === false), "Pre-venta stays visible");

const quantityProjection = projectWarehouseT2SalesOrdersForQa(
  [{ id: "quantities", fields: { Title: "Q", cliente: "Q", Estado_venta: "Confirmado" } }],
  [
    { id: "quantity-line", fields: { Title: "Q", cliente: "Q", ...sixQuantities } },
    { id: "quantity-line-2", fields: { Title: "Q", cliente: "Q" } },
  ],
);
assert.equal(quantityProjection.orders[0].lines.length, 2, "multiple valid details remain visible");
assert.deepEqual(quantityProjection.orders[0].lines[0], {
  externalLineId: "quantity-line", productName: null, birdType: null, supplierName: null, unit: null,
  quantity: 101, femaleQuantity: 202, maleQuantity: 303,
  presaleQuantity: 404, presaleFemaleQuantity: 505, presaleMaleQuantity: 606,
}, "the six quantity fields remain independent");

const snapshotA = projectWarehouseT2SalesOrdersForQa([{ id: "same", fields: { Title: "A", Estado_venta: "Pre-venta" } }], []);
const snapshotB = projectWarehouseT2SalesOrdersForQa([{ id: "same", fields: { Title: "B", Estado_venta: "Confirmado" } }], []);
assert.equal(snapshotA.orders[0].status?.classification, "ineligible_presale");
assert.equal(snapshotB.orders[0].status?.classification, "eligible_by_status", "each snapshot is independent");
assert.equal(projection.orders.length, 7, "projection applies no eligibility filtering");

console.log("warehouse T2 sales order QA projection: PASS");
