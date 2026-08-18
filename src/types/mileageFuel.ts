export type TripDirection = "outbound" | "return" | "round_trip";
export type FuelUnit = "liter" | "gallon";

export interface FuelTypeOption {
  id: string;
  code: string;
  name: string;
}

// Resolved from the caller's own selected Routes - never trusted from the
// client. lastOdometerKm is a continuity hint only; the real block happens
// server-side in driver_create_mileage_fuel_log.
export interface MileageLogVehicleResolution {
  fleetUnitId: string;
  fleetUnitCode: string;
  fleetUnitPlate: string;
  vehicleType: string;
  fuelTypes: FuelTypeOption[];
  lastOdometerKm: number | null;
}

export interface CreateMileageLogRouteInput {
  routeId: string;
  tripDirection: TripDirection;
  odometerStartKm: number;
  odometerEndKm: number;
  fuelQuantity: number;
  fuelUnit: FuelUnit;
}

export interface CreateMileageLogInput {
  logDate: string;
  fuelTypeId: string;
  notes?: string | null;
  routes: CreateMileageLogRouteInput[];
}

// distanceKm/fuelQuantityLiters/efficiencyKmPerLiter always come from the
// backend (GENERATED columns) - never computed and trusted from the client
// beyond a local preview.
export interface MileageLogRouteDetail {
  id: string;
  routeId: string;
  routeCode: string;
  purchaseOrderCode: string | null;
  origin: string | null;
  destination: string | null;
  tripDirection: TripDirection;
  odometerStartKm: number;
  odometerEndKm: number;
  distanceKm: number;
  fuelQuantity: number;
  fuelUnit: FuelUnit;
  fuelQuantityLiters: number;
  efficiencyKmPerLiter: number | null;
}

export interface CreateMileageLogResult {
  id: string;
  logDate: string;
  fleetUnitId: string;
  fuelTypeId: string;
  notes: string | null;
  routes: MileageLogRouteDetail[];
}

export interface MyMileageLog {
  id: string;
  logDate: string;
  fleetUnitCode: string;
  fleetUnitPlate: string;
  vehicleType: string;
  fuelTypeName: string;
  notes: string | null;
  createdAt: string;
  routes: MileageLogRouteDetail[];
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
  detailId: string;
  logDate: string;
  routeId: string;
  routeCode: string;
  purchaseOrderCode: string | null;
  origin: string;
  destination: string;
  driverId: string;
  driverName: string;
  fleetUnitId: string;
  fleetUnitCode: string;
  fleetUnitPlate: string;
  tripDirection: TripDirection;
  odometerStartKm: number;
  odometerEndKm: number;
  distanceKm: number;
  fuelQuantity: number;
  fuelUnit: FuelUnit;
  fuelQuantityLiters: number;
  efficiencyKmPerLiter: number | null;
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
