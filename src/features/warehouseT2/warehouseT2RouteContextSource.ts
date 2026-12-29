import { getRouteDetail } from "../routes/routesRepository";
import type { RouteDetail, RouteDetailLine } from "../../types/routesCloud";
import type { WarehouseT2RouteContextSource } from "./types";
import { adaptWarehouseT2RouteContext } from "./warehouseT2RouteContextAdapter";
import { createWarehouseT2QaRouteContextSource } from "./warehouseT2QaSupabaseSource";

const mockTimestamp = "2026-09-29T00:00:00.000Z";

function mockLine(overrides: Partial<RouteDetailLine>): RouteDetailLine {
  return {
    supabaseId: "00000000-0000-4000-8000-000000000601",
    purchaseOrderItemId: "00000000-0000-4000-8000-000000000301",
    productId: "00000000-0000-4000-8000-000000000401",
    productCode: "PROD-MOCK-01", productName: "Pollo Macho QA",
    orderedCrates: 24, assignedCrates: 12, actualCrates: 0, birdsPerCrate: 10,
    minimumWeightKg: 2.1, maximumWeightKg: 2.8, plannedAverageWeightKg: null,
    actualAverageWeightKg: null, pricePerKg: null, priceCategory: 1,
    observations: null, displayOrder: 0, createdAt: mockTimestamp, updatedAt: mockTimestamp,
    ...overrides,
  };
}

function mockRouteDetail(overrides: Partial<RouteDetail>): RouteDetail {
  return {
    supabaseId: "00000000-0000-4000-8000-000000000501", code: "R-T1-MOCK-001", status: "scheduled", version: 1,
    purchaseOrderId: "00000000-0000-4000-8000-000000000001", purchaseOrderCode: "PC-T1-MOCK-001", sourceCommercialVersion: 1,
    routeDate: "2026-09-29", departureOrder: 1, origin: "Origen QA", originId: null, destination: "Planta T1 QA", destinationId: null,
    supplierId: "00000000-0000-4000-8000-000000000101", supplierCode: "PROV-MOCK-01", supplierName: "Proveedor QA Norte",
    farmId: "00000000-0000-4000-8000-000000000201", farmCode: "GRAN-MOCK-01", farmName: "Granja QA Norte", farmZone: "Norte",
    carrierId: null, carrierCode: null, carrierName: null, defaultPriceCategory: 1,
    driverId: null, driverCode: null, driverName: null,
    fleetUnitId: null, fleetUnitCode: null, fleetUnitPlate: null, vehicleType: null, fleetUnitCapacityCrates: null, fleetUnitMaxPayloadKg: null,
    trailerId: null, trailerCode: null, trailerPlate: null, trailerCapacityCrates: null, trailerMaxPayloadKg: null,
    effectiveCapacityCrates: null, effectiveMaxPayloadKg: null, plannedLoadWeightKg: null, assignedCratesTotal: 21,
    capacityExceeded: null, capacityCratesExceeded: null, capacityWeightExceeded: null, observations: null,
    estimatedDestinationArrivalT1At: null, estimatedDestinationArrivalDriverAt: null, estimatedDestinationArrivalEffectiveAt: null,
    departedOriginAt: null, startedBy: null, arrivedFarmAt: null, arrivedFarmBy: null, loadingStartedAt: null, loadingStartedBy: null,
    loadingCompletedAt: null, departedFarmAt: null, departedFarmBy: null, arrivedDestinationAt: null, completedAt: null, completedBy: null,
    cancelledAt: null, cancelledBy: null, cancelReason: null, annulledAt: null, annulledBy: null, annulReason: null,
    createdAt: mockTimestamp, updatedAt: mockTimestamp, lines: [], events: [], farmReference: null,
    ...overrides,
  };
}

const mockRouteDetails: RouteDetail[] = [
  mockRouteDetail({
    lines: [
      mockLine({ supabaseId: "00000000-0000-4000-8000-000000000602", purchaseOrderItemId: "00000000-0000-4000-8000-000000000302", productId: "00000000-0000-4000-8000-000000000402", productCode: "PROD-MOCK-02", productName: "Pollo Hembra QA", orderedCrates: 18, assignedCrates: 9, actualCrates: 0, birdsPerCrate: 11, displayOrder: 1 }),
      mockLine({ supabaseId: "00000000-0000-4000-8000-000000000601", assignedCrates: 12, actualCrates: 4, displayOrder: 0 }),
    ],
  }),
  mockRouteDetail({
    supabaseId: "00000000-0000-4000-8000-000000000502", code: "R-T1-MOCK-002", status: "loading", departureOrder: 2,
    driverId: "00000000-0000-4000-8000-000000000701", driverCode: "CHO-MOCK-01", driverName: "Chofer QA",
    fleetUnitId: "00000000-0000-4000-8000-000000000801", fleetUnitCode: "UNI-MOCK-01", fleetUnitPlate: "QA-123",
    trailerId: "00000000-0000-4000-8000-000000000901", trailerCode: "CAR-MOCK-01", trailerPlate: "QA-456",
    lines: [mockLine({ supabaseId: "00000000-0000-4000-8000-000000000603", orderedCrates: 18, assignedCrates: 15, actualCrates: 7, birdsPerCrate: 11 })],
  }),
];

function createMockSource(): WarehouseT2RouteContextSource {
  return {
    async getRouteContext(routeId) {
      const detail = mockRouteDetails.find((item) => item.supabaseId === routeId);
      if (!detail) throw new Error("El detalle de Ruta T1 simulado no existe.");
      return adaptWarehouseT2RouteContext(detail);
    },
  };
}

function createSupabaseReadOnlySource(): WarehouseT2RouteContextSource {
  return {
    async getRouteContext(routeId) {
      return adaptWarehouseT2RouteContext(await getRouteDetail(routeId));
    },
  };
}

/** Uses only the existing Route detail repository call in Supabase mode. */
export function createWarehouseT2RouteContextSource(): WarehouseT2RouteContextSource {
  const authMode = typeof import.meta.env === "undefined" ? undefined : import.meta.env.VITE_AUTH_MODE;
  const qaMode = typeof import.meta.env !== "undefined" && import.meta.env.VITE_QA_MODE === "true";
  if (qaMode && authMode === "supabase") return createWarehouseT2QaRouteContextSource();
  return authMode === "supabase" ? createSupabaseReadOnlySource() : createMockSource();
}
