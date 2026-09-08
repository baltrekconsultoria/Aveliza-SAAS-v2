export type TripDirection = "outbound" | "return" | "round_trip";
export type FuelUnit = "liter" | "gallon";

export interface FuelTypeOption {
  id: string;
  code: string;
  name: string;
}

// Resolved from the caller's active driver_fleet_assignments - never
// accepted from the client. lastOdometerKm is a continuity hint only; the
// real block happens server-side in driver_create_mileage_fuel_log.
export interface MileageLogVehicleOption {
  fleetUnitId: string;
  fleetUnitCode: string;
  fleetUnitPlate: string;
  vehicleType: string;
  fuelTypes: FuelTypeOption[];
  lastOdometerKm: number | null;
}

export interface MileageLogRouteLink {
  routeId: string;
  routeCode: string;
}

export interface CreateMileageLogInput {
  fleetUnitId: string;
  odometerKm: number;
  fuelTypeId: string;
  fuelQuantity: number;
  fuelUnit: FuelUnit;
  tripDirection?: TripDirection | null;
  routeIds?: string[];
  notes?: string | null;
}

// previousOdometerKm/distanceKm/efficiencyKmPerLiter always come from the
// backend (trigger-computed) - never trusted from the client beyond a local
// preview. distanceKm/efficiencyKmPerLiter are null exactly when this is
// the vehicle's baseline (no previous reading) - never 0.
export interface CreateMileageLogResult {
  id: string;
  logDate: string;
  recordedAt: string;
  fleetUnitId: string;
  odometerKm: number;
  previousOdometerKm: number | null;
  distanceKm: number | null;
  fuelTypeId: string;
  fuelQuantity: number;
  fuelUnit: FuelUnit;
  fuelQuantityLiters: number;
  efficiencyKmPerLiter: number | null;
  tripDirection: TripDirection | null;
  notes: string | null;
  routes: MileageLogRouteLink[];
  warnings: string[];
}

export interface MyMileageLog {
  id: string;
  logDate: string;
  recordedAt: string;
  fleetUnitCode: string;
  fleetUnitPlate: string;
  vehicleType: string;
  odometerKm: number;
  previousOdometerKm: number | null;
  distanceKm: number | null;
  fuelTypeName: string;
  fuelQuantity: number;
  fuelUnit: FuelUnit;
  fuelQuantityLiters: number;
  efficiencyKmPerLiter: number | null;
  tripDirection: TripDirection | null;
  notes: string | null;
  odometerPhotoBucket: string | null;
  odometerPhotoPath: string | null;
  routes: MileageLogRouteLink[];
}

export interface MileageFuelReportSummary {
  distanceTotalKm: number;
  fuelTotalLiters: number;
  efficiencyKmPerLiter: number | null;
}

export interface MileageFuelMonthlyPoint {
  month: number;
  distanceTotalKm: number;
  fuelTotalLiters: number;
}

export interface MileageFuelReportDetailRow {
  logId: string;
  logDate: string;
  recordedAt: string;
  driverId: string;
  driverName: string;
  fleetUnitId: string;
  fleetUnitCode: string;
  fleetUnitPlate: string;
  tripDirection: TripDirection | null;
  odometerKm: number;
  previousOdometerKm: number | null;
  distanceKm: number | null;
  fuelQuantity: number;
  fuelUnit: FuelUnit;
  fuelQuantityLiters: number;
  efficiencyKmPerLiter: number | null;
  odometerPhotoBucket: string | null;
  odometerPhotoPath: string | null;
  odometerFileId: string | null;
  fuelReceiptFileId: string | null;
  routes: MileageLogRouteLink[];
}

export interface MileageFuelVehicleSummary {
  fleetUnitCode: string;
  fleetUnitPlate: string;
  vehicleType: string;
  fuelTypes: FuelTypeOption[];
  mostRecentDriverName: string | null;
}

export interface MonthlyMileageFuelReport {
  summary: MileageFuelReportSummary;
  monthlySeries: MileageFuelMonthlyPoint[];
  details: MileageFuelReportDetailRow[];
  vehicleSummary: MileageFuelVehicleSummary | null;
}

export interface MonthlyMileageFuelReportParams {
  year: number;
  month?: number | null;
  fleetUnitId?: string | null;
  driverId?: string | null;
}
