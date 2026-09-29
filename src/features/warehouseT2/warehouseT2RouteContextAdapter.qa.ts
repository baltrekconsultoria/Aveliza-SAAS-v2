import assert from "node:assert/strict";
import { createWarehouseT2RouteContextSource } from "./warehouseT2RouteContextSource";
import {
  warehouseT2PurchaseOrderStatusLabel,
  warehouseT2RouteStatusLabel,
} from "./warehouseT2StatusLabels";

// VITE_AUTH_MODE is unset under tsx, so this exercises the explicit RouteDetail
// fixtures through the same pure adapter used by the Supabase implementation.
const source = createWarehouseT2RouteContextSource();
const context = await source.getRouteContext("00000000-0000-4000-8000-000000000501");

assert.equal(context.source, "t1_route");
assert.equal(context.route.code, "R-T1-MOCK-001");
assert.equal(context.route.status, "scheduled");
assert.deepEqual(context.purchaseOrder, { id: "00000000-0000-4000-8000-000000000001", code: "PC-T1-MOCK-001" });
assert.deepEqual(context.supplier, { id: "00000000-0000-4000-8000-000000000101", name: "Proveedor QA Norte" });
assert.deepEqual(context.farm, { id: "00000000-0000-4000-8000-000000000201", name: "Granja QA Norte" });
assert.equal(context.origin, "Origen QA");
assert.equal(context.destination, "Planta T1 QA");
assert.equal(context.logistics.driverName, null);
assert.equal(context.logistics.fleetUnitPlate, null);
assert.equal(context.logistics.trailerPlate, null);
assert.equal(context.lines.length, 2);
assert.deepEqual(context.lines.map((line) => line.displayOrder), [0, 1]);
assert.deepEqual(context.lines.map((line) => line.orderedCratesSnapshot), [24, 18]);
assert.deepEqual(context.lines.map((line) => line.assignedCrates), [12, 9]);
assert.deepEqual(context.lines.map((line) => line.actualCrates), [4, 0]);
assert.equal("orderedCrates" in context.lines[0], false);
assert.deepEqual(context.lines.map((line) => line.birdsPerCrate), [10, 11]);
assert.equal("pricePerKg" in context.lines[0], false);
assert.equal("priceCategory" in context.lines[0], false);
assert.equal("actualAverageWeightKg" in context.lines[0], false);
assert.equal("plannedAverageWeightKg" in context.lines[0], false);
assert.equal("defaultPriceCategory" in context, false);
assert.equal("grossWeightKg" in context, false);

const loadingRoute = await source.getRouteContext("00000000-0000-4000-8000-000000000502");
assert.equal(loadingRoute.route.code, "R-T1-MOCK-002");
assert.equal(loadingRoute.route.status, "loading");
assert.equal(loadingRoute.logistics.driverName, "Chofer QA");
assert.equal(loadingRoute.logistics.fleetUnitPlate, "QA-123");
assert.equal(loadingRoute.logistics.trailerPlate, "QA-456");

assert.equal(warehouseT2PurchaseOrderStatusLabel("unrouted"), "Sin ruta");
assert.equal(warehouseT2PurchaseOrderStatusLabel("scheduled"), "Programado");
assert.equal(warehouseT2PurchaseOrderStatusLabel("partial"), "Parcial");
assert.equal(warehouseT2PurchaseOrderStatusLabel("completed"), "Completado");
assert.equal(warehouseT2PurchaseOrderStatusLabel("cancelled"), "Cancelado");
assert.equal(warehouseT2RouteStatusLabel("scheduled"), "Programada");
assert.equal(warehouseT2RouteStatusLabel("moving"), "En movimiento");
assert.equal(warehouseT2RouteStatusLabel("at_farm"), "En granja");
assert.equal(warehouseT2RouteStatusLabel("loading"), "En carga");
assert.equal(warehouseT2RouteStatusLabel("completed"), "Completada");
assert.equal(warehouseT2RouteStatusLabel("cancelled"), "Cancelada");
assert.equal(warehouseT2RouteStatusLabel("annulled"), "Anulada");

console.log("warehouseT2RouteContextAdapter QA passed");
