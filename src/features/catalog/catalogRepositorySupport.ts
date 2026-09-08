export type CatalogRepositoryErrorCode =
  | "duplicate_supplier_name"
  | "duplicate_farm_name"
  | "duplicate_carrier_name"
  | "duplicate_carrier_code"
  | "duplicate_destination_name"
  | "duplicate_destination_code"
  | "duplicate_origin_name"
  | "duplicate_origin_code"
  | "duplicate_driver_document"
  | "duplicate_driver_license"
  | "duplicate_driver_code"
  | "duplicate_fleet_unit_plate"
  | "duplicate_fleet_unit_code"
  | "duplicate_trailer_plate"
  | "duplicate_trailer_code"
  | "invalid_name"
  | "invalid_id"
  | "invalid_carrier"
  | "invalid_document_number"
  | "invalid_license_number"
  | "invalid_license_category"
  | "invalid_phone"
  | "invalid_email"
  | "invalid_observations"
  | "invalid_plate"
  | "invalid_description"
  | "invalid_asset_type"
  | "invalid_status"
  | "invalid_vehicle_type"
  | "invalid_capacity_crates"
  | "invalid_max_payload_kg"
  | "invalid_driver"
  | "invalid_fleet_unit"
  | "invalid_trailer"
  | "invalid_dates"
  | "driver_already_assigned"
  | "fleet_unit_already_assigned"
  | "trailer_already_assigned"
  | "unauthenticated"
  | "forbidden"
  | "connection"
  | "no_result"
  | "unavailable"
  | "code_sequence_exhausted"
  | "supplier_has_active_farms"
  | "supplier_inactive"
  | "supplier_not_found"
  | "media_too_large"
  | "media_invalid_type"
  | "media_upload_failed"
  | "media_invalid_caption"
  | "invalid_end_reason"
  | "invalid_response"
  | "fleet_assignment_not_found"
  | "fleet_assignment_historical_still_active"
  | "fleet_assignment_driver_inactive"
  | "fleet_assignment_unit_inactive"
  | "fleet_assignment_trailer_inactive"
  | "fleet_assignment_carrier_inactive"
  | "fleet_assignment_conflict"
  | "fleet_assignment_unauthorized"
  | "fleet_assignment_invalid_payload"
  | "fleet_unit_not_found"
  | "fleet_unit_fuel_empty_selection"
  | "fleet_unit_fuel_duplicate_fuel_type"
  | "fleet_unit_fuel_invalid_selection"
  | "fleet_unit_fuel_no_active_fuel"
  | "unknown";

export class CatalogRepositoryError extends Error {
  constructor(
    public readonly code: CatalogRepositoryErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "CatalogRepositoryError";
  }
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function assertTechnicalUuid(id: string, label: string): void {
  if (
    typeof id !== "string" ||
    id !== id.trim() ||
    !UUID_PATTERN.test(id)
  ) {
    throw new CatalogRepositoryError("invalid_id", `El identificador técnico de ${label} no es válido.`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function stringField(record: Record<string, unknown>, field: string): string | undefined {
  const value = record[field];
  return typeof value === "string" ? value : undefined;
}

function numberField(record: Record<string, unknown>, field: string): number | undefined {
  const value = record[field];
  return typeof value === "number" ? value : undefined;
}

export function normalizeCatalogRepositoryError(error: unknown): CatalogRepositoryError {
  if (error instanceof CatalogRepositoryError) return error;

  const record = isRecord(error) ? error : null;
  const databaseCode = record ? stringField(record, "code") : undefined;
  const databaseMessage = record ? stringField(record, "message") : undefined;
  const details = record ? stringField(record, "details") : undefined;
  const constraint = record ? stringField(record, "constraint") : undefined;
  const status = record ? numberField(record, "status") : undefined;
  const diagnostic = `${databaseMessage ?? ""} ${details ?? ""}`;

  // reactivate_driver_fleet_assignment() domain errors (errcode P0001,
  // message 'fleet_assignment.<code>') - never surfaced to the user as raw
  // SQL, always translated to a friendly Spanish message here.
  const fleetAssignmentMatch = /^fleet_assignment\.([a-z_]+)$/.exec(databaseMessage ?? "");
  if (fleetAssignmentMatch) {
    switch (fleetAssignmentMatch[1]) {
      case "not_found":
        return new CatalogRepositoryError(
          "fleet_assignment_not_found",
          "La asignación histórica seleccionada ya no existe.",
        );
      case "historical_still_active":
        return new CatalogRepositoryError(
          "fleet_assignment_historical_still_active",
          "Esa asignación todavía está activa; no es necesario reactivarla.",
        );
      case "driver_inactive":
        return new CatalogRepositoryError(
          "fleet_assignment_driver_inactive",
          "El chofer ya no está activo. No es posible reactivar el vínculo.",
        );
      case "unit_inactive":
        return new CatalogRepositoryError(
          "fleet_assignment_unit_inactive",
          "La unidad ya no está activa. No es posible reactivar el vínculo.",
        );
      case "trailer_inactive":
        return new CatalogRepositoryError(
          "fleet_assignment_trailer_inactive",
          "La carreta ya no está activa. No es posible reactivar el vínculo.",
        );
      case "carrier_inactive":
        return new CatalogRepositoryError(
          "fleet_assignment_carrier_inactive",
          "El transportista ya no está activo. No es posible reactivar el vínculo.",
        );
      case "conflict":
        return new CatalogRepositoryError(
          "fleet_assignment_conflict",
          "Existen asignaciones activas en conflicto con este vínculo.",
        );
      case "unauthorized":
        return new CatalogRepositoryError(
          "fleet_assignment_unauthorized",
          "No tienes permisos para realizar esta operación.",
        );
      case "invalid_payload":
        return new CatalogRepositoryError(
          "fleet_assignment_invalid_payload",
          "Los datos enviados para la reactivación no son válidos.",
        );
      default:
        break;
    }
  }

  // admin_fleet_unit_fuel_config/admin_set_fleet_unit_fuel_types (errcode
  // P0001) - the shared route.* gate every RPC in this backend uses, plus
  // this pair's own fleet_unit.*/fleet_unit_fuel.* domain codes. Never
  // surfaced to the user as raw SQL.
  const routeMatch = /^route\.(unauthenticated|forbidden|invalid_payload)$/.exec(databaseMessage ?? "");
  if (routeMatch) {
    switch (routeMatch[1]) {
      case "unauthenticated":
        return new CatalogRepositoryError("unauthenticated", "Tu sesión no es válida o ha expirado.");
      case "forbidden":
        return new CatalogRepositoryError("forbidden", "No tienes permisos para realizar esta operación.");
      case "invalid_payload":
        return new CatalogRepositoryError("invalid_response", "Los datos enviados no tienen un formato válido.");
      default:
        break;
    }
  }
  if (databaseMessage === "fleet_unit.not_found") {
    return new CatalogRepositoryError("fleet_unit_not_found", "La unidad seleccionada ya no existe.");
  }
  const fleetUnitFuelMatch = /^fleet_unit_fuel\.(empty_selection|duplicate_fuel_type|invalid_selection|no_active_fuel)$/.exec(
    databaseMessage ?? "",
  );
  if (fleetUnitFuelMatch) {
    switch (fleetUnitFuelMatch[1]) {
      case "empty_selection":
        return new CatalogRepositoryError(
          "fleet_unit_fuel_empty_selection",
          "Seleccione al menos un tipo de combustible.",
        );
      case "duplicate_fuel_type":
        return new CatalogRepositoryError(
          "fleet_unit_fuel_duplicate_fuel_type",
          "No puede seleccionar el mismo tipo de combustible más de una vez.",
        );
      case "invalid_selection":
        return new CatalogRepositoryError(
          "fleet_unit_fuel_invalid_selection",
          "Uno de los combustibles seleccionados no es válido para esta unidad.",
        );
      case "no_active_fuel":
        return new CatalogRepositoryError(
          "fleet_unit_fuel_no_active_fuel",
          "Debe seleccionar al menos un combustible activo.",
        );
      default:
        break;
    }
  }

  if (databaseCode === "23505") {
    if (constraint === "suppliers_name_normalized_key" || diagnostic.includes("suppliers_name_normalized_key")) {
      return new CatalogRepositoryError("duplicate_supplier_name", "Ya existe un proveedor con ese nombre.");
    }
    if (constraint === "farms_supplier_name_normalized_key" || diagnostic.includes("farms_supplier_name_normalized_key")) {
      return new CatalogRepositoryError("duplicate_farm_name", "Ya existe una granja con ese nombre para el proveedor.");
    }
    if (constraint === "carriers_name_normalized_key" || diagnostic.includes("carriers_name_normalized_key")) {
      return new CatalogRepositoryError("duplicate_carrier_name", "Ya existe un transportista con ese nombre.");
    }
    if (constraint === "carriers_code_key" || diagnostic.includes("carriers_code_key")) {
      return new CatalogRepositoryError("duplicate_carrier_code", "Ya existe un transportista con ese código.");
    }
    if (constraint === "destinations_name_normalized_key" || diagnostic.includes("destinations_name_normalized_key")) {
      return new CatalogRepositoryError("duplicate_destination_name", "Ya existe un destino con ese nombre.");
    }
    if (constraint === "destinations_code_key" || diagnostic.includes("destinations_code_key")) {
      return new CatalogRepositoryError("duplicate_destination_code", "Ya existe un destino con ese código.");
    }
    if (constraint === "origins_name_normalized_key" || diagnostic.includes("origins_name_normalized_key")) {
      return new CatalogRepositoryError("duplicate_origin_name", "Ya existe un origen con ese nombre.");
    }
    if (constraint === "origins_code_key" || diagnostic.includes("origins_code_key")) {
      return new CatalogRepositoryError("duplicate_origin_code", "Ya existe un origen con ese código.");
    }
    if (constraint === "drivers_document_number_key" || diagnostic.includes("drivers_document_number_key")) {
      return new CatalogRepositoryError("duplicate_driver_document", "Ya existe un chofer con ese documento.");
    }
    if (constraint === "drivers_license_number_key" || diagnostic.includes("drivers_license_number_key")) {
      return new CatalogRepositoryError("duplicate_driver_license", "Ya existe un chofer con esa licencia.");
    }
    if (constraint === "drivers_code_key" || diagnostic.includes("drivers_code_key")) {
      return new CatalogRepositoryError("duplicate_driver_code", "Ya existe un chofer con ese código.");
    }
    if (constraint === "fleet_units_plate_key" || diagnostic.includes("fleet_units_plate_key")) {
      return new CatalogRepositoryError("duplicate_fleet_unit_plate", "Ya existe una unidad con esa placa.");
    }
    if (constraint === "fleet_units_code_key" || diagnostic.includes("fleet_units_code_key")) {
      return new CatalogRepositoryError("duplicate_fleet_unit_code", "Ya existe una unidad con ese código.");
    }
    if (constraint === "trailers_plate_key" || diagnostic.includes("trailers_plate_key")) {
      return new CatalogRepositoryError("duplicate_trailer_plate", "Ya existe una carreta con esa placa.");
    }
    if (constraint === "trailers_code_key" || diagnostic.includes("trailers_code_key")) {
      return new CatalogRepositoryError("duplicate_trailer_code", "Ya existe una carreta con ese código.");
    }
    if (
      constraint === "driver_fleet_assignments_driver_active_excl" ||
      diagnostic.includes("driver_fleet_assignments_driver_active_excl")
    ) {
      return new CatalogRepositoryError("driver_already_assigned", "El chofer ya tiene una asignación activa.");
    }
    if (
      constraint === "driver_fleet_assignments_fleet_unit_active_excl" ||
      diagnostic.includes("driver_fleet_assignments_fleet_unit_active_excl")
    ) {
      return new CatalogRepositoryError("fleet_unit_already_assigned", "La unidad ya tiene una asignación activa.");
    }
    if (
      constraint === "driver_fleet_assignments_trailer_active_excl" ||
      diagnostic.includes("driver_fleet_assignments_trailer_active_excl")
    ) {
      return new CatalogRepositoryError("trailer_already_assigned", "La carreta ya tiene una asignación activa.");
    }
  }
  if (databaseCode === "23514" && (constraint === "driver_fleet_assignments_dates_check" || diagnostic.includes("driver_fleet_assignments_dates_check"))) {
    return new CatalogRepositoryError("invalid_dates", "La fecha de fin debe ser posterior o igual a la fecha de inicio.");
  }
  if (
    databaseCode === "23503" &&
    (constraint === "driver_fleet_assignments_driver_id_fkey" || diagnostic.includes("driver_fleet_assignments_driver_id_fkey"))
  ) {
    return new CatalogRepositoryError("invalid_driver", "El chofer seleccionado no existe.");
  }
  if (
    databaseCode === "23503" &&
    (constraint === "driver_fleet_assignments_fleet_unit_id_fkey" || diagnostic.includes("driver_fleet_assignments_fleet_unit_id_fkey"))
  ) {
    return new CatalogRepositoryError("invalid_fleet_unit", "La unidad seleccionada no existe.");
  }
  if (
    databaseCode === "23503" &&
    (constraint === "driver_fleet_assignments_trailer_id_fkey" || diagnostic.includes("driver_fleet_assignments_trailer_id_fkey"))
  ) {
    return new CatalogRepositoryError("invalid_trailer", "La carreta seleccionada no existe.");
  }
  if (databaseCode === "PAV01") {
    return new CatalogRepositoryError("supplier_has_active_farms", "El proveedor tiene granjas activas.");
  }
  if (databaseCode === "PAV02") {
    return new CatalogRepositoryError("supplier_inactive", "El proveedor está inactivo.");
  }
  if (databaseCode === "23503" && (constraint === "farms_supplier_id_fkey" || diagnostic.includes("farms_supplier_id_fkey"))) {
    return new CatalogRepositoryError("supplier_not_found", "El proveedor seleccionado no existe.");
  }
  if (
    databaseCode === "23503" &&
    (
      constraint === "drivers_carrier_id_fkey" ||
      constraint === "fleet_units_carrier_id_fkey" ||
      constraint === "trailers_carrier_id_fkey" ||
      constraint === "driver_fleet_assignments_carrier_id_fkey" ||
      diagnostic.includes("drivers_carrier_id_fkey") ||
      diagnostic.includes("fleet_units_carrier_id_fkey") ||
      diagnostic.includes("trailers_carrier_id_fkey") ||
      diagnostic.includes("driver_fleet_assignments_carrier_id_fkey")
    )
  ) {
    return new CatalogRepositoryError("invalid_carrier", "El transportista seleccionado no existe.");
  }
  if (databaseCode === "2200H") {
    return new CatalogRepositoryError("code_sequence_exhausted", "No hay más códigos disponibles en el catálogo.");
  }
  if (databaseCode === "PGRST116") {
    return new CatalogRepositoryError("no_result", "La operación no devolvió un registro.");
  }
  if (status === 401 || /^PGRST30[1-3]$/.test(databaseCode ?? "")) {
    return new CatalogRepositoryError("unauthenticated", "Tu sesión no es válida o ha expirado.");
  }
  if (databaseCode === "42501" || status === 403) {
    return new CatalogRepositoryError("forbidden", "No tienes permisos para realizar esta operación.");
  }
  if (
    error instanceof TypeError ||
    /^PGRST00[0-3]$/.test(databaseCode ?? "") ||
    /network|fetch|connection/i.test(databaseMessage ?? "")
  ) {
    return new CatalogRepositoryError("connection", "No fue posible conectar con el catálogo.");
  }
  return new CatalogRepositoryError("unknown", "No fue posible completar la operación del catálogo.");
}

export function isCatalogSupabaseMode(): boolean {
  return (
    import.meta.env.VITE_AUTH_MODE === "supabase" &&
    Boolean(import.meta.env.VITE_SUPABASE_URL) &&
    Boolean(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
  );
}
