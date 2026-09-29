import assert from "node:assert/strict";
import type { OperationalPurchaseOrder } from "../../types/purchaseOrdersCloud";
import type { RouteOperationalListItem } from "../../types/routesCloud";
import { adaptWarehouseT2ReceptionContext } from "./warehouseT2ReceptionContextAdapter";
import { createWarehouseT2ReceptionContextSource } from "./warehouseT2ReceptionContextSource";

const order: OperationalPurchaseOrder = {
  supabaseId: "order-1", code: "PC-001", dispatchDate: "2026-09-29",
  supplierId: "supplier-1", supplierCode: "PROV-001", supplierName: "Proveedor Uno",
  purchasingCompanyId: null, purchasingCompanyCode: null, purchasingCompanyName: null,
  currencyCode: "PEN", operationalStatus: "partial", commercialVersion: 2, syncedCommercialVersion: 2,
  syncStatus: "synchronized", cancellationReason: null, cancelledAt: null, createdAt: "2026-09-29T00:00:00.000Z",
  createdBy: null, updatedAt: "2026-09-29T00:00:00.000Z", updatedBy: null,
  items: [
    { id: "item-late", productId: "product-2", productCode: "PROD-002", productName: "Producto Dos", configuredMinWeight: 2, configuredMaxWeight: 3, crates: 7, birdsPerCrate: 9, requestedMinWeight: 2.1, requestedMaxWeight: 2.9, pricePerKg: 12.5, referenceAmount: 87.5, displayOrder: 4 },
    { id: "item-first", productId: "product-1", productCode: "PROD-001", productName: "Producto Uno", configuredMinWeight: 1, configuredMaxWeight: 2, crates: 6, birdsPerCrate: 10, requestedMinWeight: 1.1, requestedMaxWeight: 1.9, pricePerKg: 11.5, referenceAmount: 69, displayOrder: 1 },
  ], totalCrates: 13, referenceTotal: 156.5, itemCount: 2, hasRoutes: true,
  farmId: null, farmCode: null, farmName: null, farmZone: null, carrierId: null, carrierCode: null, carrierName: null,
  destination: null, synchronizedAt: null, synchronizedBy: null, cancelledBy: null, itemCoverage: [],
  effectiveCoveredCratesTotal: 0, pendingEffectiveCratesTotal: 13, confirmedAssignedCratesTotal: 0,
  confirmedActualCratesTotal: 0, collectionVarianceCratesTotal: 0,
};

function route(id: string, code: string): RouteOperationalListItem {
  return {
    supabaseId: id, code, status: "scheduled", version: 1, routeDate: "2026-09-29", departureOrder: 1,
    origin: "Origen", destination: "Destino", purchaseOrderId: order.supabaseId, purchaseOrderCode: order.code,
    supplierId: order.supplierId, supplierCode: order.supplierCode, supplierName: order.supplierName,
    farmId: "farm-1", farmCode: "GRAN-001", farmName: "Granja", farmZone: "Zona", carrierId: null, carrierCode: null, carrierName: null,
    driverId: null, driverCode: null, driverName: null, fleetUnitId: null, fleetUnitPlate: null, vehicleType: null,
    fleetUnitCapacityCrates: null, fleetUnitMaxPayloadKg: null, trailerId: null, trailerPlate: null,
    trailerCapacityCrates: null, trailerMaxPayloadKg: null, effectiveCapacityCrates: null, effectiveMaxPayloadKg: null,
    plannedLoadWeightKg: null, assignedCratesTotal: 13, capacityExceeded: null, capacityCratesExceeded: null,
    capacityWeightExceeded: null, createdAt: "2026-09-29T00:00:00.000Z", updatedAt: "2026-09-29T00:00:00.000Z",
  };
}

const context = adaptWarehouseT2ReceptionContext(order, [route("route-1", "R-001"), route("route-2", "R-002")]);
assert.equal(context.source, "t1_purchase_order");
assert.deepEqual(context.purchaseOrder, { id: "order-1", code: "PC-001", operationalStatus: "partial" });
assert.deepEqual(context.supplier, { id: "supplier-1", name: "Proveedor Uno" });
assert.deepEqual(context.farm, { id: null, name: null });
assert.equal(context.destination, null);
assert.equal(context.lines.length, 2);
assert.equal(context.lines[0].purchaseOrderItemId, "item-first");
assert.equal(context.lines[0].displayOrder, 1);
assert.equal(context.lines[0].requestedCrates, 6);
assert.equal(context.lines[0].birdsPerCrate, 10);
assert.deepEqual(context.lines[0].configuredWeightRangeKg, { min: 1, max: 2 });
assert.deepEqual(context.lines[0].requestedWeightRangeKg, { min: 1.1, max: 1.9 });
assert.equal("pricePerKg" in context.lines[0], false);
assert.equal("referenceAmount" in context.lines[0], false);
assert.equal(context.routeSummaries.length, 2);
assert.deepEqual(context.routeSummaries.map((item) => item.assignedCratesTotal), [13, 13]);
assert.equal("purchaseOrderT2" in context, false);

const empty = adaptWarehouseT2ReceptionContext({ ...order, items: [] }, []);
assert.deepEqual(empty.lines, []);
assert.deepEqual(empty.routeSummaries, []);

// VITE_AUTH_MODE is unset for this tsx QA invocation, so the factory uses its
// explicit mock implementation. It still reaches the same pure adapter.
const mockSource = createWarehouseT2ReceptionContextSource();
const options = await mockSource.listAvailableContexts();
assert.equal(options.length, 2);
const mockContext = await mockSource.getContext(options[0].id);
assert.equal(mockContext.source, "t1_purchase_order");
assert.ok(mockContext.routeSummaries.length > 1);

console.log("warehouseT2ReceptionContextAdapter QA passed");
