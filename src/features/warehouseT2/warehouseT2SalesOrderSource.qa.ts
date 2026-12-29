import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { MockWarehouseT2SalesOrderSource } from "./warehouseT2SalesOrderSource";

const source = new MockWarehouseT2SalesOrderSource();
const salesOrders = await source.listAvailableSalesOrders();

assert.equal(salesOrders.length, 2);
assert.ok(salesOrders.every((item) => item.externalId.length > 0));
assert.ok(salesOrders.every((item) => item.displayLabel.length > 0));
assert.ok(salesOrders.every((item) => item.customerName.length > 0));
assert.ok(salesOrders.every((item) => !("lines" in item)));

const salesOrder = await source.getSalesOrder("SALES-MOCK-001");
assert.deepEqual(salesOrder, {
  externalId: "SALES-MOCK-001",
  displayLabel: "Pedido Venta QA 001",
  customerName: "Cliente QA Norte",
  lines: [
    {
      externalLineId: "SALES-MOCK-001-LINE-001",
      productName: "Producto QA A",
      birdType: null,
      supplierName: null,
      unit: "UND",
      quantity: 12,
      femaleQuantity: null,
      maleQuantity: null,
      presaleQuantity: null,
      presaleFemaleQuantity: null,
      presaleMaleQuantity: null,
    },
  ],
});

await assert.rejects(
  source.getSalesOrder("SALES-MOCK-404"),
  /Pedido de Venta simulado no existe/,
);

for (const forbiddenField of ["price", "routeId", "purchaseOrderId"]) {
  assert.equal(forbiddenField in salesOrder, false, `${forbiddenField} must not be in the boundary`);
}

const sourcePath = fileURLToPath(new URL("./warehouseT2SalesOrderSource.ts", import.meta.url));
const sourceText = await readFile(sourcePath, "utf8");
for (const forbiddenDependency of ["localStorage", "supabase", "fetch(", "XMLHttpRequest"]) {
  assert.equal(sourceText.includes(forbiddenDependency), false, `mock must not depend on ${forbiddenDependency}`);
}

console.log("warehouseT2 sales order source QA: PASS");
