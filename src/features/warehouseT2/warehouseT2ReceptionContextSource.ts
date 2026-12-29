import {
  getOperationalPurchaseOrder,
  listOperationalPurchaseOrders,
} from "../purchaseOrders/purchaseOrdersRepository";
import { listRoutesOperational } from "../routes/routesRepository";
import type { OperationalPurchaseOrder } from "../../types/purchaseOrdersCloud";
import type { RouteOperationalListItem } from "../../types/routesCloud";
import type { WarehouseT2ReceptionContextSource } from "./types";
import {
  adaptWarehouseT2ReceptionContext,
  adaptWarehouseT2ReceptionContextOption,
} from "./warehouseT2ReceptionContextAdapter";
import { createWarehouseT2QaReceptionContextSource } from "./warehouseT2QaSupabaseSource";

function mockOrder(overrides: Partial<OperationalPurchaseOrder>): OperationalPurchaseOrder {
  return {
    supabaseId: "00000000-0000-4000-8000-000000000001",
    code: "PC-T1-MOCK-001", dispatchDate: "2026-09-29",
    supplierId: "00000000-0000-4000-8000-000000000101", supplierCode: "PROV-MOCK-01", supplierName: "Proveedor QA Norte",
    purchasingCompanyId: null, purchasingCompanyCode: null, purchasingCompanyName: null,
    currencyCode: "PEN", operationalStatus: "partial", commercialVersion: 1, syncedCommercialVersion: 1,
    syncStatus: "synchronized", cancellationReason: null, cancelledAt: null, createdAt: "2026-09-29T00:00:00.000Z",
    createdBy: null, updatedAt: "2026-09-29T00:00:00.000Z", updatedBy: null,
    items: [], totalCrates: 0, referenceTotal: null, itemCount: 0, hasRoutes: false,
    farmId: "00000000-0000-4000-8000-000000000201", farmCode: "GRAN-MOCK-01", farmName: "Granja QA Norte", farmZone: "Norte",
    carrierId: null, carrierCode: null, carrierName: null, destination: "Planta T1 QA",
    synchronizedAt: null, synchronizedBy: null, cancelledBy: null, itemCoverage: [],
    effectiveCoveredCratesTotal: 0, pendingEffectiveCratesTotal: 0, confirmedAssignedCratesTotal: 0,
    confirmedActualCratesTotal: 0, collectionVarianceCratesTotal: 0,
    ...overrides,
  };
}

const mockOrders: OperationalPurchaseOrder[] = [
  mockOrder({
    items: [
      { id: "00000000-0000-4000-8000-000000000301", productId: "00000000-0000-4000-8000-000000000401", productCode: "PROD-MOCK-01", productName: "Pollo Macho QA", configuredMinWeight: 2.1, configuredMaxWeight: 2.8, crates: 24, birdsPerCrate: 10, requestedMinWeight: 2.2, requestedMaxWeight: 2.7, pricePerKg: null, referenceAmount: null, displayOrder: 0 },
      { id: "00000000-0000-4000-8000-000000000302", productId: "00000000-0000-4000-8000-000000000402", productCode: "PROD-MOCK-02", productName: "Pollo Hembra QA", configuredMinWeight: 1.7, configuredMaxWeight: 2.3, crates: 18, birdsPerCrate: 11, requestedMinWeight: 1.8, requestedMaxWeight: 2.2, pricePerKg: null, referenceAmount: null, displayOrder: 1 },
    ], totalCrates: 42, itemCount: 2, hasRoutes: true,
  }),
  mockOrder({
    supabaseId: "00000000-0000-4000-8000-000000000002", code: "PC-T1-MOCK-002",
    supplierId: "00000000-0000-4000-8000-000000000102", supplierCode: "PROV-MOCK-02", supplierName: "Proveedor QA Sur",
    operationalStatus: "unrouted", farmId: null, farmCode: null, farmName: null, farmZone: null, destination: null,
  }),
];

function mockRoute(overrides: Partial<RouteOperationalListItem>): RouteOperationalListItem {
  return {
    supabaseId: "00000000-0000-4000-8000-000000000501", code: "R-T1-MOCK-001", status: "scheduled", version: 1,
    routeDate: "2026-09-29", departureOrder: 1, origin: "Origen QA", destination: "Planta T1 QA",
    purchaseOrderId: mockOrders[0].supabaseId, purchaseOrderCode: mockOrders[0].code,
    supplierId: mockOrders[0].supplierId, supplierCode: mockOrders[0].supplierCode, supplierName: mockOrders[0].supplierName,
    farmId: mockOrders[0].farmId!, farmCode: mockOrders[0].farmCode!, farmName: mockOrders[0].farmName!, farmZone: mockOrders[0].farmZone!,
    carrierId: null, carrierCode: null, carrierName: null, driverId: null, driverCode: null, driverName: null,
    fleetUnitId: null, fleetUnitPlate: null, vehicleType: null, fleetUnitCapacityCrates: null, fleetUnitMaxPayloadKg: null,
    trailerId: null, trailerPlate: null, trailerCapacityCrates: null, trailerMaxPayloadKg: null,
    effectiveCapacityCrates: null, effectiveMaxPayloadKg: null, plannedLoadWeightKg: null,
    assignedCratesTotal: 21, capacityExceeded: null, capacityCratesExceeded: null, capacityWeightExceeded: null,
    createdAt: "2026-09-29T00:00:00.000Z", updatedAt: "2026-09-29T00:00:00.000Z", ...overrides,
  };
}

const mockRoutes = [
  mockRoute({ assignedCratesTotal: 21 }),
  mockRoute({ supabaseId: "00000000-0000-4000-8000-000000000502", code: "R-T1-MOCK-002", status: "loading", departureOrder: 2, assignedCratesTotal: 21 }),
];

function createMockSource(): WarehouseT2ReceptionContextSource {
  return {
    async listAvailableContexts() {
      return mockOrders.map(adaptWarehouseT2ReceptionContextOption);
    },
    async getContext(purchaseOrderId) {
      const order = mockOrders.find((item) => item.supabaseId === purchaseOrderId);
      if (!order) throw new Error("El contexto T1 simulado no existe.");
      return adaptWarehouseT2ReceptionContext(order, mockRoutes.filter((route) => route.purchaseOrderId === order.supabaseId));
    },
  };
}

function createSupabaseReadOnlySource(): WarehouseT2ReceptionContextSource {
  return {
    async listAvailableContexts() {
      return (await listOperationalPurchaseOrders()).map(adaptWarehouseT2ReceptionContextOption);
    },
    async getContext(purchaseOrderId) {
      const [order, routeResult] = await Promise.all([
        getOperationalPurchaseOrder(purchaseOrderId),
        listRoutesOperational({ purchaseOrderId }),
      ]);
      return adaptWarehouseT2ReceptionContext(order, routeResult.items);
    },
  };
}

/** Selects read-only T1 repositories in Supabase mode, explicit QA fixtures otherwise. */
export function createWarehouseT2ReceptionContextSource(): WarehouseT2ReceptionContextSource {
  // `import.meta.env` is supplied by Vite. The explicit fallback also lets the
  // pure tsx QA exercise the mock source without a browser build environment.
  const authMode = typeof import.meta.env === "undefined"
    ? undefined
    : import.meta.env.VITE_AUTH_MODE;
  const qaMode = typeof import.meta.env !== "undefined" && import.meta.env.VITE_QA_MODE === "true";
  if (qaMode && authMode === "supabase") return createWarehouseT2QaReceptionContextSource();
  return authMode === "supabase"
    ? createSupabaseReadOnlySource()
    : createMockSource();
}
