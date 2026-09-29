import type { RouteDetail } from "../../types/routesCloud";
import type { WarehouseT2RouteContext } from "./types";

/** Pure, deliberately narrow read model boundary for a Route T1 detail. */
export function adaptWarehouseT2RouteContext(detail: RouteDetail): WarehouseT2RouteContext {
  return {
    source: "t1_route",
    route: {
      id: detail.supabaseId,
      code: detail.code,
      status: detail.status,
      routeDate: detail.routeDate,
      departureOrder: detail.departureOrder,
    },
    purchaseOrder: { id: detail.purchaseOrderId, code: detail.purchaseOrderCode },
    supplier: { id: detail.supplierId, name: detail.supplierName },
    farm: { id: detail.farmId, name: detail.farmName },
    origin: detail.origin,
    destination: detail.destination,
    logistics: {
      driverName: detail.driverName,
      fleetUnitPlate: detail.fleetUnitPlate,
      trailerPlate: detail.trailerPlate,
    },
    lines: [...detail.lines]
      .sort((left, right) => left.displayOrder - right.displayOrder)
      .map((line) => ({
        routeLineId: line.supabaseId,
        purchaseOrderItemId: line.purchaseOrderItemId,
        product: { id: line.productId, code: line.productCode, name: line.productName },
        orderedCratesSnapshot: line.orderedCrates,
        assignedCrates: line.assignedCrates,
        actualCrates: line.actualCrates,
        birdsPerCrate: line.birdsPerCrate,
        displayOrder: line.displayOrder,
      })),
  };
}
