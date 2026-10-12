import assert from "node:assert/strict";
import {
  mapWarehouseT2SalesOrders,
  type WarehouseT2RawSalesOrderHeader,
  type WarehouseT2RawSalesOrderLine,
} from "./warehouseT2SalesOrderMapping";

const header = (
  externalId: string,
  displayLabel: string | null,
  customerName = "Cliente QA",
): WarehouseT2RawSalesOrderHeader => ({ externalId, displayLabel, customerName });

const line = (
  externalLineId: string,
  displayLabel: string | null,
  customerName = "Cliente QA",
  overrides: Partial<WarehouseT2RawSalesOrderLine> = {},
): WarehouseT2RawSalesOrderLine => ({
  externalLineId,
  displayLabel,
  customerName,
  productName: null,
  birdType: null,
  supplierName: null,
  unit: null,
  quantity: null,
  femaleQuantity: null,
  maleQuantity: null,
  presaleQuantity: null,
  presaleFemaleQuantity: null,
  presaleMaleQuantity: null,
  ...overrides,
});

// A: exact 1:N mapping.
const caseA = mapWarehouseT2SalesOrders(
  [header("HEADER-A", "PV-QA-A")],
  [line("LINE-A1", "PV-QA-A"), line("LINE-A2", "PV-QA-A"), line("LINE-A3", "PV-QA-A")],
);
assert.equal(caseA.orders.length, 1);
assert.equal(caseA.orders[0].lines.length, 3);
assert.deepEqual(caseA.issues, []);

// B: independent headers remain independent.
const caseB = mapWarehouseT2SalesOrders(
  [header("HEADER-B1", "PV-QA-B1"), header("HEADER-B2", "PV-QA-B2")],
  [line("LINE-B1", "PV-QA-B1"), line("LINE-B2", "PV-QA-B2")],
);
assert.equal(caseB.orders.length, 2);
assert.equal(caseB.orders.find((order) => order.externalId === "HEADER-B1")?.lines.length, 1);
assert.equal(caseB.orders.find((order) => order.externalId === "HEADER-B2")?.lines.length, 1);

// C: duplicate titles are reported and never receive an arbitrary detail assignment.
const caseC = mapWarehouseT2SalesOrders(
  [header("HEADER-C1", "PV-DUP"), header("HEADER-C2", "PV-DUP")],
  [line("LINE-C1", "PV-DUP")],
);
assert.ok(caseC.issues.some((issue) => issue.code === "duplicate_header_title"));
assert.ok(caseC.orders.every((order) => order.lines.length === 0));

// D and E: blank and orphan detail titles are diagnosed separately.
const caseDE = mapWarehouseT2SalesOrders(
  [header("HEADER-DE", "PV-QA-DE")],
  [line("LINE-D", ""), line("LINE-E", "PV-NOT-FOUND")],
);
assert.ok(caseDE.issues.some((issue) => issue.code === "blank_detail_title" && issue.detailExternalId === "LINE-D"));
assert.ok(caseDE.issues.some((issue) => issue.code === "orphan_detail_title" && issue.detailExternalId === "LINE-E"));

// F: customer comparisons occur only for a uniquely matched header.
const caseF = mapWarehouseT2SalesOrders(
  [header("HEADER-F", "PV-QA-F", "Cliente Cabecera")],
  [line("LINE-F", "PV-QA-F", "Cliente Detalle")],
);
assert.ok(caseF.issues.some((issue) => issue.code === "customer_mismatch"));

// Header quality checks remain visible rather than being silently discarded.
const headerQuality = mapWarehouseT2SalesOrders([header("HEADER-BLANK", null, "")], []);
assert.ok(headerQuality.issues.some((issue) => issue.code === "blank_header_title"));
assert.ok(headerQuality.issues.some((issue) => issue.code === "blank_header_customer"));
assert.equal(headerQuality.orders.length, 1);

// G and H: units and null quantities are preserved exactly, without conversion or coercion.
const caseGH = mapWarehouseT2SalesOrders(
  [header("HEADER-GH", "PV-QA-GH")],
  [
    line("LINE-KG", "PV-QA-GH", "Cliente QA", { unit: "KG", quantity: 12.5 }),
    line("LINE-JABAS", "PV-QA-GH", "Cliente QA", { unit: "JABAS", quantity: 3 }),
    line("LINE-UND", "PV-QA-GH", "Cliente QA", { unit: "UND", quantity: null, femaleQuantity: null }),
  ],
);
assert.deepEqual(
  caseGH.orders[0].lines.map(({ externalLineId, unit, quantity }) => ({ externalLineId, unit, quantity })),
  [
    { externalLineId: "LINE-KG", unit: "KG", quantity: 12.5 },
    { externalLineId: "LINE-JABAS", unit: "JABAS", quantity: 3 },
    { externalLineId: "LINE-UND", unit: "UND", quantity: null },
  ],
);
assert.equal(caseGH.orders[0].lines[2].femaleQuantity, null);

// I and J: supplied titles are opaque external values, including UUID and ID-vendor-looking strings.
const uuidTitle = "c7d4d37b-3c24-45f2-9300-8fd76bdf1f19";
const idVendorTitle = "900001-vendedor-qa";
const caseIJ = mapWarehouseT2SalesOrders(
  [header("HEADER-I", uuidTitle), header("HEADER-J", idVendorTitle)],
  [line("LINE-I", uuidTitle), line("LINE-J", idVendorTitle)],
);
assert.equal(caseIJ.orders.find((order) => order.externalId === "HEADER-I")?.displayLabel, uuidTitle);
assert.equal(caseIJ.orders.find((order) => order.externalId === "HEADER-J")?.displayLabel, idVendorTitle);
assert.equal(caseIJ.orders.find((order) => order.externalId === "HEADER-I")?.lines[0].externalLineId, "LINE-I");
assert.equal(caseIJ.orders.find((order) => order.externalId === "HEADER-J")?.lines[0].externalLineId, "LINE-J");
assert.deepEqual(caseIJ.issues, []);

// 4A.6: mapper snapshots have no memory. The same stable technical IDs accept
// changed source values, and every one of the six raw quantities is retained literally.
const mappingSnapshotA = mapWarehouseT2SalesOrders(
  [header("HEADER-MUTABLE-X", "PV-MUTABLE", "Cliente A")],
  [line("LINE-MUTABLE-Y", "PV-MUTABLE", "Cliente A", {
    productName: "Producto A", supplierName: "Proveedor A",
    quantity: null, femaleQuantity: 0, maleQuantity: 1,
    presaleQuantity: 2, presaleFemaleQuantity: 3, presaleMaleQuantity: 4,
  })],
);
const mappingSnapshotB = mapWarehouseT2SalesOrders(
  [header("HEADER-MUTABLE-X", "PV-MUTABLE", "Cliente B")],
  [line("LINE-MUTABLE-Y", "PV-MUTABLE", "Cliente B", {
    productName: "Producto B", supplierName: "Proveedor B",
    quantity: null, femaleQuantity: 0, maleQuantity: 10.5,
    presaleQuantity: 20, presaleFemaleQuantity: 30.25, presaleMaleQuantity: 40,
  })],
);
assert.equal(mappingSnapshotB.orders.length, 1, "the updated header is not a second identity");
assert.equal(mappingSnapshotB.orders[0].externalId, "HEADER-MUTABLE-X");
assert.equal(mappingSnapshotB.orders[0].displayLabel, "PV-MUTABLE");
assert.deepEqual(mappingSnapshotA.orders[0].lines.map(({ externalLineId, productName, supplierName }) => ({ externalLineId, productName, supplierName })), [{ externalLineId: "LINE-MUTABLE-Y", productName: "Producto A", supplierName: "Proveedor A" }]);
assert.deepEqual(mappingSnapshotB.orders[0].lines.map(({ externalLineId, productName, supplierName, quantity, femaleQuantity, maleQuantity, presaleQuantity, presaleFemaleQuantity, presaleMaleQuantity }) => ({ externalLineId, productName, supplierName, quantity, femaleQuantity, maleQuantity, presaleQuantity, presaleFemaleQuantity, presaleMaleQuantity })), [{ externalLineId: "LINE-MUTABLE-Y", productName: "Producto B", supplierName: "Proveedor B", quantity: null, femaleQuantity: 0, maleQuantity: 10.5, presaleQuantity: 20, presaleFemaleQuantity: 30.25, presaleMaleQuantity: 40 }]);

// The next call receives only B: missing A records are neither retained nor
// represented as tombstones or soft deletes.
const mappingSnapshotBWithoutItems = mapWarehouseT2SalesOrders([], []);
assert.deepEqual(mappingSnapshotBWithoutItems, { orders: [], issues: [] });

console.log("warehouseT2 sales order mapping QA: PASS");
