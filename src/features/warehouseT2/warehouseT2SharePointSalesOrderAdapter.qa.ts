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
assert.equal(toWarehouseT2RawLine({ id: "line-numeric", fields: { Title: "order", cantidad: 12 } }).raw?.quantity, null, "unresolved quantity must not be inferred");
assert.equal(toWarehouseT2RawLine({ id: "line-string-numeric", fields: { Title: "order", cantidad: "12" } }).raw?.quantity, null, "numeric strings must not be coerced");
assert.equal(readGraphFiniteNumber(12.5, "cantidad").raw, 12.5, "a real finite number remains a number");
assert.equal(readGraphFiniteNumber("12", "cantidad").raw, null, "a numeric string is never coerced");
const legacyOnly = toWarehouseT2RawLine({ id: "line-legacy", fields: { Title: "order", producto: "producto histórico", granja: "granja histórica" } }).raw;
assert.equal(legacyOnly?.productName, null, "producto is never a fallback for Producto0");
assert.equal(legacyOnly?.supplierName, null, "granja is never a fallback for Proveedor");
const invalidCurrentField = toWarehouseT2RawLine({ id: "line-invalid-current", fields: { Title: "order", Producto0: true } });
assert.equal(invalidCurrentField.raw?.productName, null, "unexpected current-field types are not coerced");
assert.ok(invalidCurrentField.issues.some((issue) => issue.field === "Producto0" && issue.code === "invalid_graph_field_type"));
const quantitiesBlocked = toWarehouseT2RawLine({ id: "line-quantities", fields: { Title: "order", cantidad: 1, Cantidad_confirmada: 2, cantidadhembra: 3, Hembra_Confirmado: 4, cantidadmacho: 5, Macho_confirmado: 6 } }).raw;
assert.deepEqual({ quantity: quantitiesBlocked?.quantity, femaleQuantity: quantitiesBlocked?.femaleQuantity, maleQuantity: quantitiesBlocked?.maleQuantity, presaleQuantity: quantitiesBlocked?.presaleQuantity, presaleFemaleQuantity: quantitiesBlocked?.presaleFemaleQuantity, presaleMaleQuantity: quantitiesBlocked?.presaleMaleQuantity }, { quantity: null, femaleQuantity: null, maleQuantity: null, presaleQuantity: null, presaleFemaleQuantity: null, presaleMaleQuantity: null }, "all six semantic quantities remain blocked until 4A.7");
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

console.log("warehouse T2 SharePoint sales order adapter QA: PASS");
