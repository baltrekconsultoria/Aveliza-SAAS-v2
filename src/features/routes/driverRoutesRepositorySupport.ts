import type {
  DriverRouteDetail,
  DriverRouteLine,
  DriverRouteStatus,
  DriverRouteSummary,
  DriverRouteTransitionResult,
} from "../../types/driverRoutesCloud";
import type { FarmDriverNote, FarmReference, FarmReferenceMediaItem } from "../../types/farmReference";

export type DriverRouteRepositoryErrorCode =
  | "invalid_response"
  | "invalid_payload"
  | "not_found"
  | "unauthenticated"
  | "forbidden"
  | "profile_not_linked"
  | "connection"
  | "unavailable"
  | "invalid_transition"
  | "version_conflict"
  | "line_mismatch"
  | "already_annulled"
  | "resource_conflict"
  | "invalid_note"
  | "route_not_arrived"
  | "detail_unavailable_offline"
  | "unknown";

export class DriverRouteRepositoryError extends Error {
  constructor(
    public readonly code: DriverRouteRepositoryErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DriverRouteRepositoryError";
  }
}

const DOMAIN_ERROR_MESSAGES: Partial<Record<DriverRouteRepositoryErrorCode, string>> = {
  invalid_payload: "Los datos enviados no tienen un formato válido.",
  not_found: "La Ruta indicada no existe.",
  unauthenticated: "Tu sesión no es válida o ha expirado.",
  forbidden: "No tienes permisos para ver esta información.",
  profile_not_linked:
    "Tu usuario todavía no está vinculado a un chofer. Contacte a un administrador.",
  invalid_transition:
    "Esta Ruta ya no está en el estado esperado para esta acción. Actualice la pantalla e intente nuevamente.",
  version_conflict:
    "La Ruta fue modificada por otra acción. Actualice la pantalla e intente nuevamente.",
  line_mismatch:
    "Los datos de recojo real no coinciden con las líneas de la Ruta.",
  already_annulled: "Esta Ruta fue anulada y ya no admite acciones.",
  invalid_note: "La indicación debe tener entre 1 y 1000 caracteres.",
  route_not_arrived:
    "Solo puede dejar una indicación desde que llega a la granja en adelante.",
};

const ROUTE_STATUSES: ReadonlySet<string> = new Set([
  "scheduled",
  "moving",
  "at_farm",
  "loading",
  "completed",
  "cancelled",
  "annulled",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalidResponse(): never {
  throw new DriverRouteRepositoryError(
    "invalid_response",
    "Mi Carga devolvió una respuesta con formato inválido.",
  );
}

function stringValue(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== "string") invalidResponse();
  return value;
}

function nullableString(
  record: Record<string, unknown>,
  key: string,
): string | null {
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

function nullableNumber(
  record: Record<string, unknown>,
  key: string,
): number | null {
  const value = record[key];
  if (value === null) return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return invalidResponse();
}

function routeStatus(value: unknown): DriverRouteStatus {
  if (typeof value !== "string" || !ROUTE_STATUSES.has(value)) {
    invalidResponse();
  }
  return value as DriverRouteStatus;
}

export function parseDriverRouteSummary(value: unknown): DriverRouteSummary {
  if (!isRecord(value)) invalidResponse();
  return {
    supabaseId: stringValue(value, "id"),
    code: stringValue(value, "code"),
    status: routeStatus(value.status),
    version: numberValue(value, "version"),
    departedFarmAt: nullableString(value, "departed_farm_at"),
    routeDate: stringValue(value, "route_date"),
    departureOrder: numberValue(value, "departure_order"),
    origin: stringValue(value, "origin"),
    destination: stringValue(value, "destination"),
    purchaseOrderCode: stringValue(value, "purchase_order_code"),
    supplierName: stringValue(value, "supplier_name"),
    farmName: stringValue(value, "farm_name"),
    farmZone: stringValue(value, "farm_zone"),
    driverName: stringValue(value, "driver_name"),
    fleetUnitCode: nullableString(value, "fleet_unit_code"),
    fleetUnitPlate: nullableString(value, "fleet_unit_plate"),
    trailerCode: nullableString(value, "trailer_code"),
    trailerPlate: nullableString(value, "trailer_plate"),
    assignedCratesTotal: numberValue(value, "assigned_crates_total"),
    observations: nullableString(value, "observations"),
  };
}

export function parseDriverMyRoutesResult(
  value: unknown,
): DriverRouteSummary[] {
  if (!isRecord(value)) invalidResponse();
  const data = value.data;
  if (!isRecord(data)) invalidResponse();
  const items = data.items;
  if (!Array.isArray(items)) invalidResponse();
  return items.map(parseDriverRouteSummary);
}

function parseDriverRouteLine(value: unknown): DriverRouteLine {
  if (!isRecord(value)) invalidResponse();
  return {
    supabaseId: stringValue(value, "id"),
    purchaseOrderItemId: stringValue(value, "purchase_order_item_id"),
    productCode: stringValue(value, "product_code"),
    productName: stringValue(value, "product_name"),
    assignedCrates: numberValue(value, "assigned_crates"),
    actualCrates: numberValue(value, "actual_crates"),
    birdsPerCrate: numberValue(value, "birds_per_crate"),
    plannedAverageWeightKg: nullableNumber(value, "planned_average_weight_kg"),
    actualAverageWeightKg: nullableNumber(value, "actual_average_weight_kg"),
    observations: nullableString(value, "observations"),
    displayOrder: numberValue(value, "display_order"),
  };
}

export function parseDriverRouteDetail(value: unknown): DriverRouteDetail {
  if (!isRecord(value)) invalidResponse();
  const data = value.data;
  if (!isRecord(data)) invalidResponse();
  const route = data.route;
  if (!isRecord(route)) invalidResponse();
  const lines = route.lines;
  if (!Array.isArray(lines)) invalidResponse();
  return {
    supabaseId: stringValue(route, "id"),
    code: stringValue(route, "code"),
    status: routeStatus(route.status),
    version: numberValue(route, "version"),
    routeDate: stringValue(route, "route_date"),
    departureOrder: numberValue(route, "departure_order"),
    origin: stringValue(route, "origin"),
    destination: stringValue(route, "destination"),
    supplierName: stringValue(route, "supplier_name"),
    farmId: stringValue(route, "farm_id"),
    farmName: stringValue(route, "farm_name"),
    farmZone: stringValue(route, "farm_zone"),
    driverName: stringValue(route, "driver_name"),
    fleetUnitCode: nullableString(route, "fleet_unit_code"),
    fleetUnitPlate: nullableString(route, "fleet_unit_plate"),
    trailerCode: nullableString(route, "trailer_code"),
    trailerPlate: nullableString(route, "trailer_plate"),
    assignedCratesTotal: numberValue(route, "assigned_crates_total"),
    grossWeightKg: nullableNumber(route, "gross_weight_kg"),
    observations: nullableString(route, "observations"),
    departedOriginAt: nullableString(route, "departed_origin_at"),
    arrivedFarmAt: nullableString(route, "arrived_farm_at"),
    loadingStartedAt: nullableString(route, "loading_started_at"),
    loadingCompletedAt: nullableString(route, "loading_completed_at"),
    departedFarmAt: nullableString(route, "departed_farm_at"),
    estimatedDestinationArrivalT1At: nullableString(
      route,
      "estimated_destination_arrival_t1_at",
    ),
    estimatedDestinationArrivalDriverAt: nullableString(
      route,
      "estimated_destination_arrival_driver_at",
    ),
    estimatedDestinationArrivalEffectiveAt: nullableString(
      route,
      "estimated_destination_arrival_effective_at",
    ),
    arrivedDestinationAt: nullableString(route, "arrived_destination_at"),
    completedAt: nullableString(route, "completed_at"),
    cancelledAt: nullableString(route, "cancelled_at"),
    cancelReason: nullableString(route, "cancel_reason"),
    annulledAt: nullableString(route, "annulled_at"),
    annulReason: nullableString(route, "annul_reason"),
    lines: lines.map(parseDriverRouteLine),
    farmReference: parseFarmReference(route.farm_reference),
  };
}

function parseFarmDriverNote(value: unknown): FarmDriverNote {
  if (!isRecord(value)) invalidResponse();
  return {
    id: stringValue(value, "id"),
    driverName: stringValue(value, "driver_name"),
    note: stringValue(value, "note"),
    createdAt: stringValue(value, "created_at"),
  };
}

function parseFarmReferenceMediaItem(value: unknown): FarmReferenceMediaItem {
  if (!isRecord(value)) invalidResponse();
  const mediaType = value.media_type;
  if (mediaType !== "access" && mediaType !== "destination") invalidResponse();
  return {
    id: stringValue(value, "id"),
    mediaType,
    storageBucket: stringValue(value, "storage_bucket"),
    storagePath: stringValue(value, "storage_path"),
    caption: nullableString(value, "caption"),
    uploadedByName: nullableString(value, "uploaded_by_name"),
    createdAt: stringValue(value, "created_at"),
  };
}

function parseFarmReference(value: unknown): FarmReference | null {
  if (value === null) return null;
  if (!isRecord(value)) invalidResponse();
  const notes = value.notes;
  if (!Array.isArray(notes)) invalidResponse();
  const media = value.media;
  if (!Array.isArray(media)) invalidResponse();
  return {
    latitude: nullableNumber(value, "latitude"),
    longitude: nullableNumber(value, "longitude"),
    estimatedOutboundMinutes: nullableNumber(value, "estimated_outbound_minutes"),
    estimatedReturnMinutes: nullableNumber(value, "estimated_return_minutes"),
    outboundDistanceKm: nullableNumber(value, "outbound_distance_km"),
    returnDistanceKm: nullableNumber(value, "return_distance_km"),
    notes: notes.map(parseFarmDriverNote),
    media: media.map(parseFarmReferenceMediaItem),
  };
}

export interface AddFarmNoteResult {
  id: string;
  farmId: string;
  routeId: string;
  driverName: string;
  note: string;
  createdAt: string;
}

export function parseAddFarmNoteResult(value: unknown): AddFarmNoteResult {
  if (!isRecord(value)) invalidResponse();
  const data = value.data;
  if (!isRecord(data)) invalidResponse();
  return {
    id: stringValue(data, "id"),
    farmId: stringValue(data, "farm_id"),
    routeId: stringValue(data, "route_id"),
    driverName: stringValue(data, "driver_name"),
    note: stringValue(data, "note"),
    createdAt: stringValue(data, "created_at"),
  };
}

export function parseDriverRouteTransitionResult(
  value: unknown,
): DriverRouteTransitionResult {
  if (!isRecord(value)) invalidResponse();
  const data = value.data;
  if (!isRecord(data)) invalidResponse();
  const route = data.route;
  if (!isRecord(route)) invalidResponse();
  return {
    supabaseId: stringValue(route, "id"),
    code: stringValue(route, "code"),
    status: routeStatus(route.status),
    version: numberValue(route, "version"),
  };
}

export function normalizeDriverRouteRepositoryError(
  error: unknown,
): DriverRouteRepositoryError {
  if (error instanceof DriverRouteRepositoryError) return error;
  const record = isRecord(error) ? error : null;
  const message =
    record && typeof record.message === "string" ? record.message : "";
  const databaseCode =
    record && typeof record.code === "string" ? record.code : "";
  const status =
    record && typeof record.status === "number" ? record.status : undefined;

  if (message === "driver.profile_not_linked") {
    return new DriverRouteRepositoryError(
      "profile_not_linked",
      DOMAIN_ERROR_MESSAGES.profile_not_linked ?? "",
    );
  }
  if (message === "farm_note.invalid_note") {
    return new DriverRouteRepositoryError(
      "invalid_note",
      DOMAIN_ERROR_MESSAGES.invalid_note ?? "",
    );
  }
  if (message === "farm_note.route_not_arrived") {
    return new DriverRouteRepositoryError(
      "route_not_arrived",
      DOMAIN_ERROR_MESSAGES.route_not_arrived ?? "",
    );
  }
  const routeMatch =
    /^route\.(unauthenticated|forbidden|not_found|invalid_payload|invalid_transition|version_conflict|line_mismatch|already_annulled)$/.exec(
      message,
    );
  if (routeMatch) {
    const code = routeMatch[1] as DriverRouteRepositoryErrorCode;
    return new DriverRouteRepositoryError(
      code,
      DOMAIN_ERROR_MESSAGES[code] ?? "No fue posible completar la operación.",
    );
  }
  if (message === "route.driver_in_active_route") {
    return new DriverRouteRepositoryError(
      "resource_conflict",
      "Ya tienes otra Ruta activa en curso. Finalícela antes de iniciar esta.",
    );
  }
  if (message === "route.fleet_unit_in_active_route") {
    return new DriverRouteRepositoryError(
      "resource_conflict",
      "La unidad asignada ya está en otra Ruta activa.",
    );
  }
  if (message === "route.trailer_in_active_route") {
    return new DriverRouteRepositoryError(
      "resource_conflict",
      "El trailer asignado ya está en otra Ruta activa.",
    );
  }
  if (status === 401 || /^PGRST30[1-3]$/.test(databaseCode)) {
    return new DriverRouteRepositoryError(
      "unauthenticated",
      "Tu sesión no es válida o ha expirado.",
    );
  }
  if (databaseCode === "42501" || status === 403) {
    return new DriverRouteRepositoryError(
      "forbidden",
      "No tienes permisos para ver esta información.",
    );
  }
  if (databaseCode === "PGRST202") {
    return new DriverRouteRepositoryError(
      "unavailable",
      "Mi Carga no está disponible en este momento.",
    );
  }
  if (
    /^PGRST00[0-3]$/.test(databaseCode) ||
    // postgrest-js reports a real fetch/network failure as
    // `${error.name}: ${error.message}` (e.g. "TypeError: Failed to
    // fetch", "TypeError: NetworkError when attempting to fetch
    // resource.", "TypeError: Load failed" on Safari) - never the bare
    // "Failed to fetch" an anchored ^...$ match would require, so this
    // must search for the substring rather than match the whole string.
    /(?:failed to fetch|fetch failed|network request failed|load failed|networkerror)/i.test(
      message,
    )
  ) {
    return new DriverRouteRepositoryError(
      "connection",
      "No fue posible conectar con Mi Carga.",
    );
  }
  return new DriverRouteRepositoryError(
    "unknown",
    "No fue posible completar la operación.",
  );
}

export function isDriverRoutesSupabaseMode(): boolean {
  return (
    import.meta.env.VITE_AUTH_MODE === "supabase" &&
    Boolean(import.meta.env.VITE_SUPABASE_URL) &&
    Boolean(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
  );
}
