import type {
  CreateMileageLogResult,
  FuelTypeOption,
  FuelUnit,
  MileageFuelMonthlyPoint,
  MileageFuelReportDetailRow,
  MileageFuelReportSummary,
  MileageFuelVehicleSummary,
  MileageLogRouteDetail,
  MileageLogVehicleResolution,
  MonthlyMileageFuelReport,
  MyMileageLog,
  TripDirection,
} from "../../types/mileageFuel";

export type MileageFuelRepositoryErrorCode =
  | "invalid_response"
  | "invalid_payload"
  | "unauthenticated"
  | "forbidden"
  | "profile_not_linked"
  | "connection"
  | "unavailable"
  | "no_routes_selected"
  | "duplicate_route"
  | "invalid_trip_direction"
  | "invalid_odometer"
  | "invalid_fuel_quantity"
  | "invalid_notes"
  | "future_date"
  | "vehicle_mismatch"
  | "vehicle_not_assigned"
  | "fuel_type_incompatible"
  | "odometer_continuity_violation"
  | "unknown";

export class MileageFuelRepositoryError extends Error {
  constructor(
    public readonly code: MileageFuelRepositoryErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "MileageFuelRepositoryError";
  }
}

const DOMAIN_ERROR_MESSAGES: Partial<Record<MileageFuelRepositoryErrorCode, string>> = {
  invalid_payload: "Los datos enviados no tienen un formato válido.",
  unauthenticated: "Tu sesión no es válida o ha expirado.",
  forbidden: "No tienes permisos para realizar esta operación.",
  profile_not_linked: "Tu usuario todavía no está vinculado a un chofer. Contacte a un administrador.",
  no_routes_selected: "Selecciona al menos una Ruta.",
  duplicate_route: "No puedes seleccionar la misma Ruta más de una vez.",
  invalid_trip_direction: "Selecciona un tipo de recorrido válido.",
  invalid_odometer: "El odómetro final debe ser mayor o igual al odómetro inicial, y ninguno puede ser negativo.",
  invalid_fuel_quantity: "La cantidad de combustible debe ser mayor a cero.",
  invalid_notes: "Las notas no pueden superar los 1000 caracteres.",
  future_date: "La fecha no puede ser posterior a hoy.",
  vehicle_mismatch: "Las rutas seleccionadas utilizan unidades diferentes. Regístrelas por separado.",
  vehicle_not_assigned: "Una de las rutas seleccionadas no tiene una unidad asignada.",
  fuel_type_incompatible: "Esta unidad no tiene un tipo de combustible configurado, o el seleccionado no es compatible. Solicite al administrador actualizar la unidad.",
  odometer_continuity_violation: "El odómetro inicial es menor al último registrado para esta unidad. Verifica los valores.",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalidResponse(): never {
  throw new MileageFuelRepositoryError(
    "invalid_response",
    "Kilometraje y combustible devolvió una respuesta con formato inválido.",
  );
}

function stringValue(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== "string") invalidResponse();
  return value;
}

function nullableString(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  if (value === null) return null;
  if (typeof value === "string") return value;
  return invalidResponse();
}

function numberValue(record: Record<string, unknown>, key: string): number {
  const value = record[key];
  if (typeof value !== "number" || !Number.isFinite(value)) invalidResponse();
  return value;
}

function nullableNumber(record: Record<string, unknown>, key: string): number | null {
  const value = record[key];
  if (value === null) return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return invalidResponse();
}

function tripDirection(value: unknown): TripDirection {
  if (value !== "outbound" && value !== "return" && value !== "round_trip") invalidResponse();
  return value;
}

function fuelUnit(value: unknown): FuelUnit {
  if (value !== "liter" && value !== "gallon") invalidResponse();
  return value;
}

function parseFuelTypeOption(value: unknown): FuelTypeOption {
  if (!isRecord(value)) invalidResponse();
  return {
    id: stringValue(value, "id"),
    code: stringValue(value, "code"),
    name: stringValue(value, "name"),
  };
}

export function parseMileageLogVehicleResolution(value: unknown): MileageLogVehicleResolution {
  if (!isRecord(value)) invalidResponse();
  const data = value.data;
  if (!isRecord(data)) invalidResponse();
  const fuelTypes = data.fuel_types;
  if (!Array.isArray(fuelTypes)) invalidResponse();
  return {
    fleetUnitId: stringValue(data, "fleet_unit_id"),
    fleetUnitCode: stringValue(data, "fleet_unit_code"),
    fleetUnitPlate: stringValue(data, "fleet_unit_plate"),
    vehicleType: stringValue(data, "vehicle_type"),
    fuelTypes: fuelTypes.map(parseFuelTypeOption),
    lastOdometerKm: nullableNumber(data, "last_odometer_km"),
  };
}

function parseMileageLogRouteDetail(value: unknown): MileageLogRouteDetail {
  if (!isRecord(value)) invalidResponse();
  return {
    id: stringValue(value, "id"),
    routeId: stringValue(value, "route_id"),
    routeCode: stringValue(value, "route_code"),
    purchaseOrderCode: "purchase_order_code" in value ? nullableString(value, "purchase_order_code") : null,
    origin: "origin" in value ? nullableString(value, "origin") : null,
    destination: "destination" in value ? nullableString(value, "destination") : null,
    tripDirection: tripDirection(value.trip_direction),
    odometerStartKm: numberValue(value, "odometer_start_km"),
    odometerEndKm: numberValue(value, "odometer_end_km"),
    distanceKm: numberValue(value, "distance_km"),
    fuelQuantity: numberValue(value, "fuel_quantity"),
    fuelUnit: fuelUnit(value.fuel_unit),
    fuelQuantityLiters: numberValue(value, "fuel_quantity_liters"),
    efficiencyKmPerLiter: nullableNumber(value, "efficiency_km_per_liter"),
  };
}

export function parseCreateMileageLogResult(value: unknown): CreateMileageLogResult {
  if (!isRecord(value)) invalidResponse();
  const data = value.data;
  if (!isRecord(data)) invalidResponse();
  const log = data.log;
  if (!isRecord(log)) invalidResponse();
  const routes = log.routes;
  if (!Array.isArray(routes)) invalidResponse();
  return {
    id: stringValue(log, "id"),
    logDate: stringValue(log, "log_date"),
    fleetUnitId: stringValue(log, "fleet_unit_id"),
    fuelTypeId: stringValue(log, "fuel_type_id"),
    notes: nullableString(log, "notes"),
    routes: routes.map(parseMileageLogRouteDetail),
  };
}

function parseMyMileageLog(value: unknown): MyMileageLog {
  if (!isRecord(value)) invalidResponse();
  const routes = value.routes;
  if (!Array.isArray(routes)) invalidResponse();
  return {
    id: stringValue(value, "id"),
    logDate: stringValue(value, "log_date"),
    fleetUnitCode: stringValue(value, "fleet_unit_code"),
    fleetUnitPlate: stringValue(value, "fleet_unit_plate"),
    vehicleType: stringValue(value, "vehicle_type"),
    fuelTypeName: stringValue(value, "fuel_type_name"),
    notes: nullableString(value, "notes"),
    createdAt: stringValue(value, "created_at"),
    routes: routes.map(parseMileageLogRouteDetail),
  };
}

export function parseMyMileageLogsResult(value: unknown): MyMileageLog[] {
  if (!isRecord(value)) invalidResponse();
  const data = value.data;
  if (!isRecord(data)) invalidResponse();
  const items = data.items;
  if (!Array.isArray(items)) invalidResponse();
  return items.map(parseMyMileageLog);
}

function parseSummary(value: unknown): MileageFuelReportSummary {
  if (!isRecord(value)) invalidResponse();
  return {
    distanceTotalKm: numberValue(value, "distance_total_km"),
    fuelTotalLiters: numberValue(value, "fuel_total_liters"),
    efficiencyKmPerLiter: nullableNumber(value, "efficiency_km_per_liter"),
  };
}

function parseMonthlyPoint(value: unknown): MileageFuelMonthlyPoint {
  if (!isRecord(value)) invalidResponse();
  return {
    month: numberValue(value, "month"),
    distanceTotalKm: numberValue(value, "distance_total_km"),
    fuelTotalLiters: numberValue(value, "fuel_total_liters"),
  };
}

function parseDetailRow(value: unknown): MileageFuelReportDetailRow {
  if (!isRecord(value)) invalidResponse();
  return {
    logId: stringValue(value, "log_id"),
    detailId: stringValue(value, "detail_id"),
    logDate: stringValue(value, "log_date"),
    routeId: stringValue(value, "route_id"),
    routeCode: stringValue(value, "route_code"),
    purchaseOrderCode: nullableString(value, "purchase_order_code"),
    origin: stringValue(value, "origin"),
    destination: stringValue(value, "destination"),
    driverId: stringValue(value, "driver_id"),
    driverName: stringValue(value, "driver_name"),
    fleetUnitId: stringValue(value, "fleet_unit_id"),
    fleetUnitCode: stringValue(value, "fleet_unit_code"),
    fleetUnitPlate: stringValue(value, "fleet_unit_plate"),
    tripDirection: tripDirection(value.trip_direction),
    odometerStartKm: numberValue(value, "odometer_start_km"),
    odometerEndKm: numberValue(value, "odometer_end_km"),
    distanceKm: numberValue(value, "distance_km"),
    fuelQuantity: numberValue(value, "fuel_quantity"),
    fuelUnit: fuelUnit(value.fuel_unit),
    fuelQuantityLiters: numberValue(value, "fuel_quantity_liters"),
    efficiencyKmPerLiter: nullableNumber(value, "efficiency_km_per_liter"),
  };
}

function parseVehicleSummary(value: unknown): MileageFuelVehicleSummary | null {
  if (value === null) return null;
  if (!isRecord(value)) invalidResponse();
  const fuelTypes = value.fuel_types;
  if (!Array.isArray(fuelTypes)) invalidResponse();
  return {
    fleetUnitCode: stringValue(value, "fleet_unit_code"),
    fleetUnitPlate: stringValue(value, "fleet_unit_plate"),
    vehicleType: stringValue(value, "vehicle_type"),
    fuelTypes: fuelTypes.map(parseFuelTypeOption),
    mostRecentDriverName: nullableString(value, "most_recent_driver_name"),
  };
}

export function parseMonthlyMileageFuelReport(value: unknown): MonthlyMileageFuelReport {
  if (!isRecord(value)) invalidResponse();
  const data = value.data;
  if (!isRecord(data)) invalidResponse();
  const monthlySeries = data.monthly_series;
  const details = data.details;
  if (!Array.isArray(monthlySeries) || !Array.isArray(details)) invalidResponse();
  return {
    summary: parseSummary(data.summary),
    monthlySeries: monthlySeries.map(parseMonthlyPoint),
    details: details.map(parseDetailRow),
    vehicleSummary: parseVehicleSummary(data.vehicle_summary ?? null),
  };
}

export function normalizeMileageFuelRepositoryError(error: unknown): MileageFuelRepositoryError {
  if (error instanceof MileageFuelRepositoryError) return error;
  const record = isRecord(error) ? error : null;
  const message = record && typeof record.message === "string" ? record.message : "";
  const databaseCode = record && typeof record.code === "string" ? record.code : "";
  const status = record && typeof record.status === "number" ? record.status : undefined;

  if (message === "driver.profile_not_linked") {
    return new MileageFuelRepositoryError("profile_not_linked", DOMAIN_ERROR_MESSAGES.profile_not_linked ?? "");
  }
  const routeMatch = /^route\.(unauthenticated|forbidden|invalid_payload)$/.exec(message);
  if (routeMatch) {
    const code = routeMatch[1] as MileageFuelRepositoryErrorCode;
    return new MileageFuelRepositoryError(code, DOMAIN_ERROR_MESSAGES[code] ?? "No fue posible completar la operación.");
  }
  const mileageMatch =
    /^mileage_log\.(no_routes_selected|duplicate_route|invalid_trip_direction|invalid_odometer|invalid_fuel_quantity|invalid_notes|future_date|vehicle_mismatch|vehicle_not_assigned|fuel_type_incompatible|odometer_continuity_violation)$/.exec(
      message,
    );
  if (mileageMatch) {
    const code = mileageMatch[1] as MileageFuelRepositoryErrorCode;
    return new MileageFuelRepositoryError(code, DOMAIN_ERROR_MESSAGES[code] ?? "No fue posible completar la operación.");
  }
  if (status === 401 || /^PGRST30[1-3]$/.test(databaseCode)) {
    return new MileageFuelRepositoryError("unauthenticated", "Tu sesión no es válida o ha expirado.");
  }
  if (databaseCode === "42501" || status === 403) {
    return new MileageFuelRepositoryError("forbidden", "No tienes permisos para realizar esta operación.");
  }
  if (
    error instanceof TypeError ||
    /^PGRST00[0-3]$/.test(databaseCode) ||
    /network|fetch|connection/i.test(message)
  ) {
    return new MileageFuelRepositoryError("connection", "No fue posible conectar con Kilometraje y combustible.");
  }
  return new MileageFuelRepositoryError("unknown", "No fue posible completar la operación.");
}

export function isMileageFuelSupabaseMode(): boolean {
  return (
    import.meta.env.VITE_AUTH_MODE === "supabase" &&
    Boolean(import.meta.env.VITE_SUPABASE_URL) &&
    Boolean(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
  );
}
