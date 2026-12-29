import type { OperationalPurchaseOrder } from "../../types/purchaseOrdersCloud";
import type { RouteOperationalListItem } from "../../types/routesCloud";
import type {
  WarehouseT2ReceptionContext,
  WarehouseT2ReceptionContextOption,
} from "./types";

/** Pure boundary from T1 domain projections into the Warehouse T2 read model. */
export function adaptWarehouseT2ReceptionContext(
  order: OperationalPurchaseOrder,
  routes: readonly RouteOperationalListItem[],
): WarehouseT2ReceptionContext {
  return {
    source: "t1_purchase_order",
    purchaseOrder: {
      id: order.supabaseId,
      code: order.code,
      operationalStatus: order.operationalStatus,
    },
    supplier: { id: order.supplierId, name: order.supplierName },
    farm: { id: order.farmId, name: order.farmName },
    destination: order.destination,
    lines: [...order.items]
      .sort((left, right) => left.displayOrder - right.displayOrder)
      .map((item) => ({
        purchaseOrderItemId: item.id,
        product: { id: item.productId, code: item.productCode, name: item.productName },
        requestedCrates: item.crates,
        birdsPerCrate: item.birdsPerCrate,
        configuredWeightRangeKg: { min: item.configuredMinWeight, max: item.configuredMaxWeight },
        requestedWeightRangeKg: { min: item.requestedMinWeight, max: item.requestedMaxWeight },
        displayOrder: item.displayOrder,
      })),
    routeSummaries: routes.map((route) => ({
      id: route.supabaseId,
      code: route.code,
      status: route.status,
      assignedCratesTotal: route.assignedCratesTotal,
    })),
  };
}

export function adaptWarehouseT2ReceptionContextOption(
  order: OperationalPurchaseOrder,
): WarehouseT2ReceptionContextOption {
  return {
    id: order.supabaseId,
    code: order.code,
    supplierName: order.supplierName,
    farmName: order.farmName,
    operationalStatus: order.operationalStatus,
  };
}
