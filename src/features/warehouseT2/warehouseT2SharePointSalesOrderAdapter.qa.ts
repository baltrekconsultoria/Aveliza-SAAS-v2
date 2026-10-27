import assert from "node:assert/strict";
import {
  adaptWarehouseT2GraphPayload,
  readGraphFiniteNumber,
  toWarehouseT2RawHeader,
  toWarehouseT2RawLine,
} from "./warehouseT2SharePointSalesOrderAdapter";
import { mapWarehouseT2SalesOrders } from "./warehouseT2SalesOrderMapping";

const uuidTitle = "c7d4d37b-3c24-45f2-9300-8fd76bdf1f19";
const vendorLookingTitle = "900001-vendedor-qa";
const headerItem = { id: "header-opaque-1", fields: { Title: uuidTitle, cliente: "Cliente QA", ignored: "unchanged" } };
const detailItem = { id: "line-opaque-1", fields: { Title: uuidTitle, cliente: "Cliente QA", Producto0: "Producto actual", Ave: "Ave actual", Proveedor: "Proveedor actual", unidades: "jabas", ignored: true } };
const originalHeader = structuredClone(headerItem);
const originalDetail = structuredClone(detailItem);
const header = toWarehouseT2RawHeader(headerItem);
const detail = toWarehouseT2RawLine(detailItem);
assert.equal(header.raw?.externalId, "header-opaque-1");
assert.equal(header.raw?.displayLabel, uuidTitle);
assert.equal(header.raw?.customerName, "Cliente QA");
assert.equal(detail.raw?.externalLineId, "line-opaque-1");
assert.equal(detail.raw?.displayLabel, uuidTitle);
assert.deepEqual({ customerName: detail.raw?.customerName, productName: detail.raw?.productName, birdType: detail.raw?.birdType, supplierName: detail.raw?.supplierName, unit: detail.raw?.unit }, { customerName: "Cliente QA", productName: "Producto actual", birdType: "Ave actual", supplierName: "Proveedor actual", unit: "jabas" });
assert.deepEqual(headerItem, originalHeader, "adapter must not mutate Graph payload");
assert.deepEqual(detailItem, originalDetail, "adapter must not mutate Graph payload");
assert.equal(toWarehouseT2RawHeader({ id: "header-vendor", fields: { Title: vendorLookingTitle } }).raw?.displayLabel, vendorLookingTitle);
assert.equal(toWarehouseT2RawHeader({ id: "header-blank", fields: { Title: "" } }).raw?.displayLabel, "");
assert.equal(toWarehouseT2RawHeader({ id: "header-null", fields: { Title: null } }).raw?.displayLabel, null);
const sixQuantities = {
  cantidad: 101,
  cantidadhembra: 202,
  cantidadmacho: 303,
  Cantidad_confirmada: 404,
  Hembra_Confirmado: 505,
  Macho_confirmado: 606,
};
const quantityRaw = toWarehouseT2RawLine({ id: "line-quantities", fields: { Title: "order", ...sixQuantities } });
assert.deepEqual(
  {
    quantity: quantityRaw.raw?.quantity,
    femaleQuantity: quantityRaw.raw?.femaleQuantity,
    maleQuantity: quantityRaw.raw?.maleQuantity,
    presaleQuantity: quantityRaw.raw?.presaleQuantity,
    presaleFemaleQuantity: quantityRaw.raw?.presaleFemaleQuantity,
    presaleMaleQuantity: quantityRaw.raw?.presaleMaleQuantity,
  },
  { quantity: 101, femaleQuantity: 202, maleQuantity: 303, presaleQuantity: 404, presaleFemaleQuantity: 505, presaleMaleQuantity: 606 },
  "confirmed and presale DataCard families must not be inverted",
);
assert.deepEqual(quantityRaw.issues, []);
const decimalQuantities = toWarehouseT2RawLine({ id: "line-decimals", fields: { Title: "order", cantidad: 0, cantidadhembra: 1.25, cantidadmacho: -2.5, Cantidad_confirmada: 3.75, Hembra_Confirmado: null } });
assert.deepEqual(
  decimalQuantities.raw,
  { externalLineId: "line-decimals", displayLabel: "order", customerName: null, productName: null, birdType: null, supplierName: null, unit: null, quantity: 0, femaleQuantity: 1.25, maleQuantity: -2.5, presaleQuantity: 3.75, presaleFemaleQuantity: null, presaleMaleQuantity: null },
  "finite quantities preserve zero, decimals, negatives, null and absent fields literally",
);
const invalidQuantities = toWarehouseT2RawLine({ id: "line-invalid-quantities", fields: { Title: "order", Producto0: true, cantidad: "12", cantidadhembra: true, cantidadmacho: [], Cantidad_confirmada: {}, Hembra_Confirmado: Number.NaN, Macho_confirmado: Infinity } });
assert.deepEqual(
  { quantity: invalidQuantities.raw?.quantity, femaleQuantity: invalidQuantities.raw?.femaleQuantity, maleQuantity: invalidQuantities.raw?.maleQuantity, presaleQuantity: invalidQuantities.raw?.presaleQuantity, presaleFemaleQuantity: invalidQuantities.raw?.presaleFemaleQuantity, presaleMaleQuantity: invalidQuantities.raw?.presaleMaleQuantity },
  { quantity: null, femaleQuantity: null, maleQuantity: null, presaleQuantity: null, presaleFemaleQuantity: null, presaleMaleQuantity: null },
);
for (const field of ["Producto0", "cantidad", "cantidadhembra", "cantidadmacho", "Cantidad_confirmada", "Hembra_Confirmado", "Macho_confirmado"]) {
  assert.ok(invalidQuantities.issues.some((issue) => issue.field === field && issue.code === "invalid_graph_field_type"), `invalid ${field} must retain its exact diagnostic`);
}
assert.equal(readGraphFiniteNumber(12.5, "cantidad").raw, 12.5, "a real finite number remains a number");
assert.equal(readGraphFiniteNumber("12", "cantidad").raw, null, "a numeric string is never coerced");
assert.equal(readGraphFiniteNumber(Number.NaN, "cantidad").raw, null, "NaN is rejected");
assert.equal(readGraphFiniteNumber(Infinity, "cantidad").raw, null, "Infinity is rejected");
const legacyOnly = toWarehouseT2RawLine({ id: "line-legacy", fields: { Title: "order", producto: "producto histórico", granja: "granja histórica" } }).raw;
assert.equal(legacyOnly?.productName, null, "producto is never a fallback for Producto0");
assert.equal(legacyOnly?.supplierName, null, "granja is never a fallback for Proveedor");
const invalidCurrentField = toWarehouseT2RawLine({ id: "line-invalid-current", fields: { Title: "order", Producto0: true } });
assert.equal(invalidCurrentField.raw?.productName, null, "unexpected current-field types are not coerced");
assert.ok(invalidCurrentField.issues.some((issue) => issue.field === "Producto0" && issue.code === "invalid_graph_field_type"));
assert.equal(toWarehouseT2RawHeader({ fields: { Title: "order" } }).raw, null);
assert.ok(toWarehouseT2RawHeader({ fields: { Title: "order" } }).issues.some((issue) => issue.code === "missing_graph_item_id"));
assert.ok(toWarehouseT2RawHeader({ id: 12, fields: { Title: "order" } }).issues.some((issue) => issue.code === "invalid_graph_item_id_type"));
assert.ok(toWarehouseT2RawHeader({ id: "header", fields: { Title: 12 } }).issues.some((issue) => issue.code === "invalid_graph_field_type"));

// Deterministic Graph-shaped fixtures exercise the existing mapper; live pages need not share a Title.
const mapped = adaptWarehouseT2GraphPayload(
  [
    { id: "header-a", fields: { Title: "join-a", cliente: "same" } },
    { id: "header-duplicate-a", fields: { Title: "join-a", cliente: "same" } },
    { id: "header-b", fields: { Title: "join-b", cliente: "same" } },
  ],
  [
    { id: "line-a", fields: { Title: "join-a", cliente: "same" } },
    { id: "line-mismatch", fields: { Title: "join-b", cliente: "different" } },
    { id: "line-orphan", fields: { Title: "orphan", cliente: "same" } },
    { id: "line-blank", fields: { Title: "", cliente: "same" } },
  ],
);
const mapperResult = mapWarehouseT2SalesOrders(mapped.headers, mapped.details);
assert.ok(mapperResult.issues.some((issue) => issue.code === "duplicate_header_title"));
assert.ok(mapperResult.issues.some((issue) => issue.code === "orphan_detail_title"));
assert.ok(mapperResult.issues.some((issue) => issue.code === "blank_detail_title"));
assert.ok(mapperResult.issues.some((issue) => issue.code === "customer_mismatch"));
assert.equal(mapperResult.orders.length, 3, "no dedupe");
assert.equal(mapperResult.orders[0].lines.length, 0, "duplicate Title is not repaired");
assert.ok(mapperResult.orders.every((order) => order.lines.every((line) => line.quantity === null && line.unit === null)), "null units/quantities are retained");

const quantityPassthrough = adaptWarehouseT2GraphPayload(
  [{ id: "header-quantity", fields: { Title: "quantity-join", cliente: "same" } }],
  [{ id: "line-quantity", fields: { Title: "quantity-join", cliente: "same", ...sixQuantities } }],
);
assert.deepEqual(mapWarehouseT2SalesOrders(quantityPassthrough.headers, quantityPassthrough.details).orders[0].lines[0], {
  externalLineId: "line-quantity", productName: null, birdType: null, supplierName: null, unit: null,
  quantity: 101, femaleQuantity: 202, maleQuantity: 303,
  presaleQuantity: 404, presaleFemaleQuantity: 505, presaleMaleQuantity: 606,
}, "mapper passes through each independently mapped raw quantity");

// 4A.6: two independent Graph reads of the same mutable SharePoint items.
// The adapter is snapshot-based: B is derived only from B, with technical IDs
// retained and no content-based identity, cache, or inference.
const snapshotA = adaptWarehouseT2GraphPayload(
  [{ id: "header-mutable-x", fields: { Title: "PV-MUTABLE", cliente: "Cliente A", Estado_venta: "Pre-venta", tipo: "Inicial" } }],
  [{ id: "detail-mutable-y", fields: { Title: "PV-MUTABLE", cliente: "Cliente A", Producto0: "Producto A", Ave: "Ave A", Proveedor: "Proveedor A", unidades: "JABAS", cantidad: 1, Cantidad_confirmada: 2 } }],
);
const snapshotB = adaptWarehouseT2GraphPayload(
  [{ id: "header-mutable-x", fields: { Title: "PV-MUTABLE", cliente: "Cliente B", Estado_venta: "Confirmado", tipo: "Modificado" } }],
  [{ id: "detail-mutable-y", fields: { Title: "PV-MUTABLE", cliente: "Cliente B", Producto0: "Producto B", Ave: "Ave B", Proveedor: "Proveedor B", unidades: "KG", cantidad: 10, Cantidad_confirmada: 20 } }],
);
assert.deepEqual(snapshotA.headers.map(({ externalId, displayLabel, customerName }) => ({ externalId, displayLabel, customerName })), [{ externalId: "header-mutable-x", displayLabel: "PV-MUTABLE", customerName: "Cliente A" }]);
assert.deepEqual(snapshotB.headers.map(({ externalId, displayLabel, customerName }) => ({ externalId, displayLabel, customerName })), [{ externalId: "header-mutable-x", displayLabel: "PV-MUTABLE", customerName: "Cliente B" }]);
assert.deepEqual(snapshotB.details.map(({ externalLineId, displayLabel, customerName, productName, birdType, supplierName, unit }) => ({ externalLineId, displayLabel, customerName, productName, birdType, supplierName, unit })), [{ externalLineId: "detail-mutable-y", displayLabel: "PV-MUTABLE", customerName: "Cliente B", productName: "Producto B", birdType: "Ave B", supplierName: "Proveedor B", unit: "KG" }]);
assert.equal(snapshotB.headers.length, 1, "an updated header does not create a second identity");
assert.equal(snapshotB.details.length, 1, "an updated detail does not create a second identity");
assert.deepEqual(snapshotA.details.map(({ quantity, presaleQuantity }) => ({ quantity, presaleQuantity })), [{ quantity: 1, presaleQuantity: 2 }]);
assert.deepEqual(snapshotB.details.map(({ quantity, presaleQuantity }) => ({ quantity, presaleQuantity })), [{ quantity: 10, presaleQuantity: 20 }], "each snapshot retains only its own quantity values");

// An item absent from B is simply absent from this stateless read. Deletion and
// reconciliation policy belong to a future production sync, not this boundary.
const snapshotBWithoutItems = adaptWarehouseT2GraphPayload([], []);
assert.deepEqual(snapshotBWithoutItems, { headers: [], details: [], adapterIssues: [] });

// DEFENSIVE / NO BUSINESS ASSUMPTION: a changed Title stays literal. A stale
// detail Title exposes the join impact as an orphan; neither adapter nor mapper repairs it.
const titleChanged = adaptWarehouseT2GraphPayload(
  [{ id: "header-mutable-x", fields: { Title: "PV-MUTABLE-RENAMED", cliente: "Cliente B" } }],
  [{ id: "detail-mutable-y", fields: { Title: "PV-MUTABLE", cliente: "Cliente B", Producto0: "Producto B" } }],
);
const titleChangedMapping = mapWarehouseT2SalesOrders(titleChanged.headers, titleChanged.details);
assert.equal(titleChangedMapping.orders[0].externalId, "header-mutable-x");
assert.equal(titleChangedMapping.orders[0].displayLabel, "PV-MUTABLE-RENAMED");
assert.ok(titleChangedMapping.issues.some((issue) => issue.code === "orphan_detail_title" && issue.detailExternalId === "detail-mutable-y"));

console.log("warehouse T2 SharePoint sales order adapter QA: PASS");
