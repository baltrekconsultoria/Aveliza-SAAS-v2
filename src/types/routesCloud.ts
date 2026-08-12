export type RouteOperationalStatus =
  | "scheduled"
  | "moving"
  | "at_farm"
  | "loading"
  | "completed"
  | "cancelled"
  | "annulled";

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
  carrierId: string;
  carrierCode: string;
  carrierName: string;
  driverId: string | null;
  driverCode: string | null;
  driverName: string | null;
  fleetUnitId: string | null;
  fleetUnitPlate: string | null;
  trailerId: string | null;
  trailerPlate: string | null;
  trailerCapacityCrates: number | null;
  assignedCratesTotal: number;
  capacityExceeded: boolean | null;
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
  pricePerKg: number;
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
  destination: string;
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  farmId: string;
  farmCode: string;
  farmName: string;
  farmZone: string;
  carrierId: string;
  carrierCode: string;
  carrierName: string;
  defaultPriceCategory: number;
  estimatedToFarmMinutes: number | null;
  estimatedToDestinationMinutes: number | null;
  distanceKm: number | null;
  driverId: string | null;
  driverCode: string | null;
  driverName: string | null;
  fleetUnitId: string | null;
  fleetUnitCode: string | null;
  fleetUnitPlate: string | null;
  trailerId: string | null;
  trailerCode: string | null;
  trailerPlate: string | null;
  trailerCapacityCrates: number | null;
  assignedCratesTotal: number;
  capacityExceeded: boolean | null;
  observations: string | null;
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
}

export interface RouteAllocationLineInput {
  purchaseOrderItemId: string;
  assignedCrates: number;
}

export interface PreviewRouteAllocationParams {
  purchaseOrderId: string;
  routeId?: string | null;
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

export interface RouteAllocationWarning {
  code: string;
  [key: string]: unknown;
}

export interface RouteAllocationData {
  purchaseOrderId: string;
  routeId: string | null;
  trailerId: string | null;
  proposedTotalCrates: number;
  capacity: RouteAllocationCapacity;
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
  origin: string;
  routeDate: string;
  departureOrder: number;
  estimatedToFarmMinutes: number | null;
  estimatedToDestinationMinutes: number | null;
  distanceKm: number | null;
  defaultPriceCategory: number;
  driverId: string | null;
  fleetUnitId: string | null;
  trailerId: string | null;
  observations: string | null;
  confirmOverallocation: boolean;
  lines: CreateRouteLineInput[];
}

export interface CreateRouteResult {
  status: "ok" | "requires_confirmation";
  route: { supabaseId: string; code: string; status: RouteOperationalStatus } | null;
  allocation: RouteAllocationData;
  warnings: RouteAllocationWarning[];
}
