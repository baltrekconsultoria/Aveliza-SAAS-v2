import type { FarmReference } from "./farmReference";

export type DriverRouteStatus =
  | "scheduled"
  | "moving"
  | "at_farm"
  | "loading"
  | "completed"
  | "cancelled"
  | "annulled";

export interface DriverRouteSummary {
  supabaseId: string;
  code: string;
  status: DriverRouteStatus;
  version: number;
  departedFarmAt: string | null;
  routeDate: string;
  departureOrder: number;
  origin: string;
  destination: string;
  purchaseOrderCode: string;
  supplierName: string;
  farmName: string;
  farmZone: string;
  driverName: string;
  fleetUnitCode: string | null;
  fleetUnitPlate: string | null;
  trailerCode: string | null;
  trailerPlate: string | null;
  assignedCratesTotal: number;
  observations: string | null;
}

export interface DriverRouteLine {
  supabaseId: string;
  purchaseOrderItemId: string;
  productCode: string;
  productName: string;
  assignedCrates: number;
  actualCrates: number;
  birdsPerCrate: number;
  plannedAverageWeightKg: number | null;
  actualAverageWeightKg: number | null;
  observations: string | null;
  displayOrder: number;
}

export interface DriverRouteDetail {
  supabaseId: string;
  code: string;
  status: DriverRouteStatus;
  version: number;
  routeDate: string;
  departureOrder: number;
  origin: string;
  destination: string;
  supplierName: string;
  farmId: string;
  farmName: string;
  farmZone: string;
  driverName: string;
  fleetUnitCode: string | null;
  fleetUnitPlate: string | null;
  trailerCode: string | null;
  trailerPlate: string | null;
  assignedCratesTotal: number;
  observations: string | null;
  estimatedToFarmMinutes: number | null;
  estimatedToDestinationMinutes: number | null;
  distanceKm: number | null;
  departedOriginAt: string | null;
  arrivedFarmAt: string | null;
  loadingStartedAt: string | null;
  loadingCompletedAt: string | null;
  departedFarmAt: string | null;
  arrivedDestinationAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  annulledAt: string | null;
  annulReason: string | null;
  lines: DriverRouteLine[];
  farmReference: FarmReference | null;
}

export interface DriverRouteTransitionResult {
  supabaseId: string;
  code: string;
  status: DriverRouteStatus;
  version: number;
}

export interface DriverRouteActualLineInput {
  purchaseOrderItemId: string;
  actualCrates: number;
  actualAverageWeightKg: number | null;
}
