import type { FarmReference } from "./farmReference";

export type DriverLoadLocation = {
  latitude: number;
  longitude: number;
  accuracy_m: number;
  captured_at: string;
  source: "device_geolocation";
};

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
  // Legacy per-line field, superseded by DriverRouteDetail.grossWeightKg
  // (a single value per Route/load, not per product). No longer collected
  // by the current Driver UI - kept only so historical Routes that already
  // have it keep displaying correctly.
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
  // Total weight of the loaded truck per the guía, registered once per
  // Route (never per line) by finish_loading_and_depart /
  // update_completed_route_actuals. NULL until the Driver registers a load.
  grossWeightKg: number | null;
  observations: string | null;
  departedOriginAt: string | null;
  arrivedFarmAt: string | null;
  loadingStartedAt: string | null;
  loadingCompletedAt: string | null;
  departedFarmAt: string | null;
  estimatedDestinationArrivalT1At: string | null;
  estimatedDestinationArrivalDriverAt: string | null;
  estimatedDestinationArrivalEffectiveAt: string | null;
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
  // Legacy - the current Driver UI always sends null (see
  // DriverRouteLine.actualAverageWeightKg above); Peso Bruto is submitted
  // once per Route via finishLoadingAndDepart/updateCompletedRouteActuals'
  // own grossWeightKg parameter, not per line.
  actualAverageWeightKg: number | null;
}
