import type { FarmReference } from "./farmReference";

export type RouteOperationalStatus =
  | "scheduled"
  | "moving"
  | "at_farm"
  | "loading"
  | "completed"
  | "cancelled"
  | "annulled";

export type RouteVehicleType = "truck" | "tractor";

export interface RouteOperationalListItem {
  supabaseId: string;
  code: string;
  status: RouteOperationalStatus;
  version: number;
  routeDate: string;
  departureOrder: number;
  origin: string;
  destination: string;
  purchaseOrderId: string;
  purchaseOrderCode: string;
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  farmId: string;
  farmCode: string;
  farmName: string;
  farmZone: string;
  carrierId: string | null;
  carrierCode: string | null;
  carrierName: string | null;
  driverId: string | null;
  driverCode: string | null;
  driverName: string | null;
  fleetUnitId: string | null;
  fleetUnitPlate: string | null;
  vehicleType: RouteVehicleType | null;
  fleetUnitCapacityCrates: number | null;
  fleetUnitMaxPayloadKg: number | null;
  trailerId: string | null;
  trailerPlate: string | null;
  trailerCapacityCrates: number | null;
  trailerMaxPayloadKg: number | null;
  effectiveCapacityCrates: number | null;
  effectiveMaxPayloadKg: number | null;
  plannedLoadWeightKg: number | null;
  assignedCratesTotal: number;
  capacityExceeded: boolean | null;
  capacityCratesExceeded: boolean | null;
  capacityWeightExceeded: boolean | null;
  createdAt: string;
  updatedAt: string;
}

export interface RouteOperationalListPagination {
  limit: number;
  offset: number;
  returned: number;
  hasMore: boolean;
}

export interface RouteOperationalListResult {
  items: RouteOperationalListItem[];
  pagination: RouteOperationalListPagination;
}

export interface RouteDetailLine {
  supabaseId: string;
  purchaseOrderItemId: string;
  productId: string;
  productCode: string;
  productName: string;
  orderedCrates: number;
  assignedCrates: number;
  actualCrates: number;
  birdsPerCrate: number;
  minimumWeightKg: number;
  maximumWeightKg: number;
  plannedAverageWeightKg: number | null;
  actualAverageWeightKg: number | null;
  pricePerKg: number | null;
  priceCategory: number;
  observations: string | null;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface RouteDetailEvent {
  supabaseId: string;
  eventType: string;
  fromStatus: string | null;
  toStatus: string | null;
  actorProfileId: string;
  occurredAt: string;
  routeVersion: number;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface RouteDetail {
  supabaseId: string;
  code: string;
  status: RouteOperationalStatus;
  version: number;
  purchaseOrderId: string;
  purchaseOrderCode: string;
  sourceCommercialVersion: number;
  routeDate: string;
  departureOrder: number;
  origin: string;
  originId: string | null;
  destination: string;
  destinationId: string | null;
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  farmId: string;
  farmCode: string;
  farmName: string;
  farmZone: string;
  carrierId: string | null;
  carrierCode: string | null;
  carrierName: string | null;
  defaultPriceCategory: number;
  driverId: string | null;
  driverCode: string | null;
  driverName: string | null;
  fleetUnitId: string | null;
  fleetUnitCode: string | null;
  fleetUnitPlate: string | null;
  vehicleType: RouteVehicleType | null;
  fleetUnitCapacityCrates: number | null;
  fleetUnitMaxPayloadKg: number | null;
  trailerId: string | null;
  trailerCode: string | null;
  trailerPlate: string | null;
  trailerCapacityCrates: number | null;
  trailerMaxPayloadKg: number | null;
  effectiveCapacityCrates: number | null;
  effectiveMaxPayloadKg: number | null;
  plannedLoadWeightKg: number | null;
  assignedCratesTotal: number;
  capacityExceeded: boolean | null;
  capacityCratesExceeded: boolean | null;
  capacityWeightExceeded: boolean | null;
  observations: string | null;
  estimatedDestinationArrivalT1At: string | null;
  estimatedDestinationArrivalDriverAt: string | null;
  estimatedDestinationArrivalEffectiveAt: string | null;
  departedOriginAt: string | null;
  startedBy: string | null;
  arrivedFarmAt: string | null;
  arrivedFarmBy: string | null;
  loadingStartedAt: string | null;
  loadingStartedBy: string | null;
  loadingCompletedAt: string | null;
  departedFarmAt: string | null;
  departedFarmBy: string | null;
  arrivedDestinationAt: string | null;
  completedAt: string | null;
  completedBy: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  annulledAt: string | null;
  annulledBy: string | null;
  annulReason: string | null;
  createdAt: string;
  updatedAt: string;
  lines: RouteDetailLine[];
  events: RouteDetailEvent[];
  farmReference: FarmReference | null;
}

export interface RouteAllocationLineInput {
  purchaseOrderItemId: string;
  assignedCrates: number;
  // Optional: only used to estimate planned_load_weight_kg before the
  // Route's lines actually exist. Never persisted by preview_route_allocation.
  plannedAverageWeightKg?: number | null;
}

export interface PreviewRouteAllocationParams {
  purchaseOrderId: string;
  routeId?: string | null;
  fleetUnitId?: string | null;
  trailerId?: string | null;
  lines: RouteAllocationLineInput[];
}

export interface RouteAllocationLine {
  purchaseOrderItemId: string;
  orderedCrates: number;
  assignedElsewhere: number;
  actualCovered: number;
  proposedAssignedCrates: number;
  remainingCrates: number;
  excessCrates: number;
  overallocated: boolean;
}

export interface RouteAllocationCapacity {
  evaluated: boolean;
  capacityCrates: number | null;
  proposedTotalCrates: number;
  exceeded: boolean;
}

export interface RouteAllocationWeightCapacity {
  evaluated: boolean;
  capacityKg: number | null;
  proposedTotalKg: number;
  exceeded: boolean;
}

export interface RouteAllocationWarning {
  code: string;
  [key: string]: unknown;
}

export interface RouteAllocationData {
  purchaseOrderId: string;
  routeId: string | null;
  fleetUnitId: string | null;
  trailerId: string | null;
  vehicleType: RouteVehicleType | null;
  proposedTotalCrates: number;
  plannedLoadWeightKg: number;
  capacity: RouteAllocationCapacity;
  weightCapacity: RouteAllocationWeightCapacity;
  lines: RouteAllocationLine[];
}

export interface PreviewRouteAllocationResult {
  status: "ok" | "requires_confirmation";
  allocation: RouteAllocationData;
  warnings: RouteAllocationWarning[];
}

export interface CreateRouteLineInput {
  purchaseOrderItemId: string;
  assignedCrates: number;
  plannedAverageWeightKg: number;
  priceCategory: number | null;
  observations: string | null;
  displayOrder: number;
}

export interface CreateRouteParams {
  requestId: string;
  purchaseOrderId: string;
  expectedCommercialVersion: number;
  // Catalog-backed origin (public.origins). REQUIRED - unlike destinationId,
  // origin_id has no legacy free-text/Pedido fallback on the backend.
  originId: string;
  routeDate: string;
  // null requests auto mode: create_route assigns the next available
  // departure_order for routeDate atomically, under a per-date lock.
  departureOrder: number | null;
  defaultPriceCategory: number;
  driverId: string | null;
  fleetUnitId: string | null;
  trailerId: string | null;
  // This Route's own logistics. Always sent by the current frontend
  // (AssignRouteModal); create_route falls back to the Purchase Order's
  // legacy farm_id/carrier_id/destination only for callers that omit them.
  farmId: string | null;
  carrierId: string | null;
  // Catalog-backed destination (public.destinations). Always sent by the
  // current frontend; destination (free text) is kept only as the legacy
  // fallback path for callers that omit destinationId.
  destinationId: string | null;
  destination: string | null;
  observations: string | null;
  estimatedDestinationArrivalT1At: string | null;
  confirmOverallocation: boolean;
  lines: CreateRouteLineInput[];
}

export interface CreateRouteResult {
  status: "ok" | "requires_confirmation";
  route: {
    supabaseId: string;
    code: string;
    status: RouteOperationalStatus;
    departureOrder: number;
  } | null;
  allocation: RouteAllocationData;
  warnings: RouteAllocationWarning[];
}

export interface NextRouteDepartureOrderResult {
  routeDate: string;
  nextDepartureOrder: number;
  checkedDepartureOrder: number | null;
  checkedDepartureOrderAvailable: boolean | null;
}

export interface UpdateRouteParams {
  requestId: string;
  routeId: string;
  expectedRouteVersion: number;
  routeDate: string;
  departureOrder: number;
  defaultPriceCategory: number;
  driverId: string | null;
  fleetUnitId: string | null;
  trailerId: string | null;
  // Editable while the Route is still eligible (same rule as driver/unit/
  // trailer above); required every call, matching update_route's payload.
  farmId: string;
  carrierId: string | null;
  // Catalog-backed destination (public.destinations); always sent by the
  // current frontend, which requires a selection even for a historical Route
  // with a null destinationId. destination (free text) is sent as null in
  // that case - it is kept only as update_route's legacy fallback path.
  destinationId: string | null;
  destination: string | null;
  // Catalog-backed origin (public.origins); always sent by the current
  // frontend, which requires a selection even for a historical Route with a
  // null originId. origin (free text) is sent as null in that case - it is
  // kept only as update_route's legacy fallback path.
  originId: string | null;
  origin: string | null;
  observations: string | null;
  // Omitted preserves the ETA; null explicitly clears it.
  estimatedDestinationArrivalT1At?: string | null;
  confirmOverallocation: boolean;
  // Omit entirely (not an empty array - that means "delete every line") for
  // a header-only edit that never touched jabas/peso/categoría/observaciones
  // de línea. update_route (20260902150000_update_route_partial_lines.sql)
  // then leaves route_lines completely untouched - no DELETE, no UPDATE -
  // which also sidesteps the line-immutability trigger entirely for this
  // call, since it never fires without a route_lines write.
  lines?: CreateRouteLineInput[];
}

export interface UpdateRouteResult {
  status: "ok" | "requires_confirmation";
  route: {
    supabaseId: string;
    code: string;
    status: RouteOperationalStatus;
    version: number;
  } | null;
  allocation: RouteAllocationData;
  warnings: RouteAllocationWarning[];
}

export interface CancelRouteParams {
  requestId: string;
  routeId: string;
  expectedRouteVersion: number;
  cancelReason: string;
}

export interface AnnulRouteParams {
  requestId: string;
  routeId: string;
  expectedRouteVersion: number;
  annulReason: string;
}

export interface RouteTerminalTransitionResult {
  route: {
    supabaseId: string;
    code: string;
    status: RouteOperationalStatus;
    version: number;
  };
}
