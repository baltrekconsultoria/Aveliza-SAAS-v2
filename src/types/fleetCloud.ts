export type DriverMasterStatus =
  | "active"
  | "inactive"
  | "suspended";

export type FleetAssetStatus =
  | "active"
  | "inactive"
  | "maintenance";

export type TrailerAssetType =
  | "trailer"
  | "container"
  | "other";

export type FleetUnitVehicleType =
  | "truck"
  | "tractor";

export interface DriverMaster {
  supabaseId: string;
  codigo: string;
  carrierId: string | null;
  nombreCompleto: string;
  numeroDocumento: string;
  numeroLicencia: string;
  categoriaLicencia: string;
  telefono: string | null;
  correo: string | null;
  estado: DriverMasterStatus;
  observaciones: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDriverInput {
  carrierId: string | null;
  nombreCompleto: string;
  numeroDocumento: string;
  numeroLicencia: string;
  categoriaLicencia: string;
  telefono: string | null;
  correo: string | null;
  estado: DriverMasterStatus;
  observaciones: string | null;
}

export interface UpdateDriverInput extends CreateDriverInput {}

export interface FleetUnitMaster {
  supabaseId: string;
  codigo: string;
  carrierId: string | null;
  placa: string;
  descripcion: string | null;
  estado: FleetAssetStatus;
  tipoVehiculo: FleetUnitVehicleType;
  capacidadJabas: number | null;
  capacidadMaximaKg: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFleetUnitInput {
  carrierId: string | null;
  placa: string;
  descripcion: string | null;
  estado: FleetAssetStatus;
  tipoVehiculo: FleetUnitVehicleType;
  capacidadJabas: number | null;
  capacidadMaximaKg: number | null;
}

export interface UpdateFleetUnitInput extends CreateFleetUnitInput {}

// Loaded on-demand only when the Admin opens Editar unidad - never as part
// of FleetUnitMaster/listFleetUnits, to avoid weighing down the fleet list.
export interface FleetUnitFuelTypeOption {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  selected: boolean;
}

export interface FleetUnitFuelConfig {
  fleetUnitId: string;
  fuelTypes: FleetUnitFuelTypeOption[];
}

export interface TrailerMaster {
  supabaseId: string;
  codigo: string;
  carrierId: string | null;
  placa: string | null;
  tipoActivo: TrailerAssetType;
  descripcion: string | null;
  estado: FleetAssetStatus;
  capacidadJabas: number | null;
  capacidadMaximaKg: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTrailerInput {
  carrierId: string | null;
  placa: string | null;
  tipoActivo: TrailerAssetType;
  descripcion: string | null;
  estado: FleetAssetStatus;
  capacidadJabas: number | null;
  capacidadMaximaKg: number | null;
}

export interface UpdateTrailerInput extends CreateTrailerInput {}

export type FleetAssignmentEndReason =
  | "vacation"
  | "unit_change"
  | "temporary_replacement"
  | "assignment_ended"
  | "other";

export interface DriverFleetAssignment {
  supabaseId: string;
  driverId: string;
  carrierId: string;
  fleetUnitId: string;
  trailerId: string | null;
  startDate: string;
  endDate: string | null;
  observations: string | null;
  endReason: FleetAssignmentEndReason | null;
  reactivatedFromAssignmentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDriverFleetAssignmentInput {
  driverId: string;
  carrierId: string;
  fleetUnitId: string;
  trailerId: string | null;
  startDate: string;
  observations: string | null;
}

export interface EndDriverFleetAssignmentInput {
  endDate: string;
  endReason?: FleetAssignmentEndReason | null;
  observations?: string | null;
}

/** One currently-active assignment blocking a reactivation, as returned by reactivate_driver_fleet_assignment. */
export interface FleetAssignmentConflict {
  resource: "driver" | "fleet_unit" | "trailer";
  assignmentId: string;
  driverId: string;
  driverName: string;
  driverCode: string;
  fleetUnitId: string;
  fleetUnitCode: string;
  fleetUnitPlate: string;
  trailerId: string | null;
  trailerCode: string | null;
  trailerPlate: string | null;
}

export interface ReactivateDriverFleetAssignmentInput {
  historicalAssignmentId: string;
  observations?: string | null;
  finalizeConflicting?: boolean;
  endReason?: FleetAssignmentEndReason | null;
}

export type ReactivateDriverFleetAssignmentResult =
  | {
      status: "ok";
      assignment: DriverFleetAssignment;
      finalizedConflictingAssignmentIds: string[];
    }
  | { status: "conflict"; conflicts: FleetAssignmentConflict[] };
