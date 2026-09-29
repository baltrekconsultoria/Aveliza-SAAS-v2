import assert from "node:assert/strict";
import type { WarehouseT2ReceptionContext, WarehouseT2RouteContext } from "./types";
import { buildWarehouseT2T1Diagnostics } from "./warehouseT2T1Diagnostics";

const receptionContext: WarehouseT2ReceptionContext = {
  source: "t1_purchase_order",
  purchaseOrder: { id: "order-1", code: "PC-001", operationalStatus: "partial" },
  supplier: { id: "supplier-1", name: "Proveedor QA" },
  farm: { id: null, name: null },
  destination: "Planta QA",
  routeSummaries: [],
  lines: [
    { purchaseOrderItemId: "item-same", product: { id: "product-1", code: "P-1", name: "Nombre actual uno" }, requestedCrates: 24, birdsPerCrate: 10, configuredWeightRangeKg: { min: 1, max: 2 }, requestedWeightRangeKg: { min: 1, max: 2 }, displayOrder: 0 },
    { purchaseOrderItemId: "item-plus", product: { id: "product-2", code: "P-2", name: "Pollo Macho actual" }, requestedCrates: 1290, birdsPerCrate: 10, configuredWeightRangeKg: { min: 1, max: 2 }, requestedWeightRangeKg: { min: 1, max: 2 }, displayOrder: 1 },
    { purchaseOrderItemId: "item-minus", product: { id: "product-3", code: "P-3", name: "Nombre actual tres" }, requestedCrates: 800, birdsPerCrate: 10, configuredWeightRangeKg: { min: 1, max: 2 }, requestedWeightRangeKg: { min: 1, max: 2 }, displayOrder: 2 },
  ],
};

const routeContext: WarehouseT2RouteContext = {
  source: "t1_route",
  route: { id: "route-1", code: "R-001", status: "scheduled", routeDate: "2026-09-29", departureOrder: 1 },
  purchaseOrder: { id: "order-1", code: "PC-001" },
  supplier: { id: "supplier-1", name: "Proveedor QA" },
  farm: { id: "farm-1", name: "Granja QA" },
  origin: "Origen QA", destination: "Planta QA",
  logistics: { driverName: null, fleetUnitPlate: null, trailerPlate: null },
  lines: [
    { routeLineId: "route-line-1", purchaseOrderItemId: "item-same", product: { id: "product-1", code: "P-1", name: "Nombre de ruta distinto" }, orderedCratesSnapshot: 24, assignedCrates: 12, actualCrates: 4, birdsPerCrate: 10, displayOrder: 0 },
    { routeLineId: "route-line-2", purchaseOrderItemId: "item-plus", product: { id: "product-2", code: "P-2", name: "Pollo Macho snapshot" }, orderedCratesSnapshot: 990, assignedCrates: 500, actualCrates: 450, birdsPerCrate: 10, displayOrder: 1 },
    { routeLineId: "route-line-3", purchaseOrderItemId: "item-minus", product: { id: "product-3", code: "P-3", name: "Nombre de ruta tres" }, orderedCratesSnapshot: 990, assignedCrates: 400, actualCrates: 300, birdsPerCrate: 10, displayOrder: 2 },
    { routeLineId: "route-line-4", purchaseOrderItemId: "item-missing", product: { id: "product-4", code: "P-4", name: "Solo en Ruta" }, orderedCratesSnapshot: 18, assignedCrates: 9, actualCrates: 0, birdsPerCrate: 10, displayOrder: 3 },
  ],
};

const receptionBefore = structuredClone(receptionContext);
const routeBefore = structuredClone(routeContext);
const diagnostics = buildWarehouseT2T1Diagnostics(receptionContext, routeContext);

assert.equal(diagnostics.samePurchaseOrder, true);
assert.equal(diagnostics.routeLineCount, 4);
assert.equal(diagnostics.comparableLineCount, 3);
assert.equal(diagnostics.lines.length, 4);
assert.deepEqual(diagnostics.lines.map((line) => line.purchaseOrderItemId), ["item-same", "item-plus", "item-minus", "item-missing"]);

const same = diagnostics.lines[0];
assert.equal(same.currentRequestedCrates, 24);
assert.equal(same.currentVsSnapshotDelta, 0);
assert.equal(same.snapshotDiffersFromCurrent, false);
assert.equal(same.product.name, "Nombre de ruta distinto");

const plus = diagnostics.lines[1];
assert.equal(plus.currentRequestedCrates, 1290);
assert.equal(plus.currentVsSnapshotDelta, 300);
assert.equal(plus.snapshotDiffersFromCurrent, true);
assert.equal(plus.routeAssignedCrates, 500);
assert.equal(plus.routeActualCrates, 450);

const minus = diagnostics.lines[2];
assert.equal(minus.currentRequestedCrates, 800);
assert.equal(minus.currentVsSnapshotDelta, -190);
assert.equal(minus.snapshotDiffersFromCurrent, true);

const missing = diagnostics.lines[3];
assert.equal(missing.currentRequestedCrates, null);
assert.equal(missing.currentVsSnapshotDelta, null);
assert.equal(missing.snapshotDiffersFromCurrent, null);
assert.equal(missing.routeAssignedCrates, 9);
assert.equal(missing.routeActualCrates, 0);

const otherOrder = buildWarehouseT2T1Diagnostics(receptionContext, {
  ...routeContext,
  purchaseOrder: { ...routeContext.purchaseOrder, id: "order-2" },
});
assert.equal(otherOrder.samePurchaseOrder, false);

for (const model of [diagnostics, ...diagnostics.lines]) {
  for (const forbiddenField of ["eligibleForReception", "receptionReady", "progress", "error"]) {
    assert.equal(forbiddenField in model, false);
  }
}
assert.deepEqual(receptionContext, receptionBefore);
assert.deepEqual(routeContext, routeBefore);

console.log("warehouseT2T1Diagnostics QA passed");
