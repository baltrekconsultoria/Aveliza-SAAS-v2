import type {
  RouteDetail,
  RouteDetailEvent,
  RouteDetailLine,
  RouteOperationalListItem,
  RouteOperationalListResult,
  RouteOperationalStatus,
} from "../../types/routesCloud";

export type RouteRepositoryErrorCode =
  | "invalid_response"
  | "invalid_payload"
  | "not_found"
  | "unauthenticated"
  | "forbidden"
  | "connection"
  | "unavailable"
  | "unknown";

export class RouteRepositoryError extends Error {
  constructor(
    public readonly code: RouteRepositoryErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "RouteRepositoryError";
  }
}

const DOMAIN_CODES: ReadonlySet<string> = new Set<RouteRepositoryErrorCode>([
  "invalid_payload",
  "not_found",
  "unauthenticated",
  "forbidden",
]);

const ROUTE_STATUSES: ReadonlySet<string> = new Set([
  "scheduled",
  "moving",
  "at_farm",
  "loading",
  "completed",
  "cancelled",
  "annulled",
]);

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalidResponse(): never {
  throw new RouteRepositoryError(
    "invalid_response",
    "Rutas devolvió una respuesta con formato inválido.",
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

function nullableBoolean(
  record: Record<string, unknown>,
  key: string,
): boolean | null {
  const value = record[key];
  if (value === null) return null;
  if (typeof value === "boolean") return value;
  return invalidResponse();
}

function routeStatus(value: unknown): RouteOperationalStatus {
  if (typeof value !== "string" || !ROUTE_STATUSES.has(value)) {
    invalidResponse();
  }
  return value as RouteOperationalStatus;
}

export function parseRouteOperationalListItem(
  value: unknown,
): RouteOperationalListItem {
  if (!isRecord(value)) invalidResponse();
  return {
    supabaseId: stringValue(value, "id"),
    code: stringValue(value, "code"),
    status: routeStatus(value.status),
    version: numberValue(value, "version"),
    routeDate: stringValue(value, "route_date"),
    departureOrder: numberValue(value, "departure_order"),
    origin: stringValue(value, "origin"),
    destination: stringValue(value, "destination"),
    purchaseOrderId: stringValue(value, "purchase_order_id"),
    purchaseOrderCode: stringValue(value, "purchase_order_code"),
    supplierId: stringValue(value, "supplier_id"),
    supplierCode: stringValue(value, "supplier_code"),
    supplierName: stringValue(value, "supplier_name"),
    farmId: stringValue(value, "farm_id"),
    farmCode: stringValue(value, "farm_code"),
    farmName: stringValue(value, "farm_name"),
    farmZone: stringValue(value, "farm_zone"),
    carrierId: stringValue(value, "carrier_id"),
    carrierCode: stringValue(value, "carrier_code"),
    carrierName: stringValue(value, "carrier_name"),
    driverId: nullableString(value, "driver_id"),
    driverCode: nullableString(value, "driver_code"),
    driverName: nullableString(value, "driver_name"),
    fleetUnitId: nullableString(value, "fleet_unit_id"),
    fleetUnitPlate: nullableString(value, "fleet_unit_plate"),
    trailerId: nullableString(value, "trailer_id"),
    trailerPlate: nullableString(value, "trailer_plate"),
    trailerCapacityCrates: nullableNumber(value, "trailer_capacity_crates"),
    assignedCratesTotal: numberValue(value, "assigned_crates_total"),
    capacityExceeded: nullableBoolean(value, "capacity_exceeded"),
    createdAt: stringValue(value, "created_at"),
    updatedAt: stringValue(value, "updated_at"),
  };
}

export function parseRouteOperationalListResult(
  value: unknown,
): RouteOperationalListResult {
  if (!isRecord(value)) invalidResponse();
  const data = value.data;
  if (!isRecord(data)) invalidResponse();
  const items = data.items;
  if (!Array.isArray(items)) invalidResponse();
  const pagination = data.pagination;
  if (!isRecord(pagination)) invalidResponse();
  return {
    items: items.map(parseRouteOperationalListItem),
    pagination: {
      limit: numberValue(pagination, "limit"),
      offset: numberValue(pagination, "offset"),
      returned: numberValue(pagination, "returned"),
      hasMore: (() => {
        const value = pagination.has_more;
        if (typeof value !== "boolean") invalidResponse();
        return value;
      })(),
    },
  };
}

function parseRouteDetailLine(value: unknown): RouteDetailLine {
  if (!isRecord(value)) invalidResponse();
  return {
    supabaseId: stringValue(value, "id"),
    purchaseOrderItemId: stringValue(value, "purchase_order_item_id"),
    productId: stringValue(value, "product_id"),
    productCode: stringValue(value, "product_code"),
    productName: stringValue(value, "product_name"),
    orderedCrates: numberValue(value, "ordered_crates"),
    assignedCrates: numberValue(value, "assigned_crates"),
    actualCrates: numberValue(value, "actual_crates"),
    birdsPerCrate: numberValue(value, "birds_per_crate"),
    minimumWeightKg: numberValue(value, "minimum_weight_kg"),
    maximumWeightKg: numberValue(value, "maximum_weight_kg"),
    plannedAverageWeightKg: nullableNumber(value, "planned_average_weight_kg"),
    actualAverageWeightKg: nullableNumber(value, "actual_average_weight_kg"),
    pricePerKg: numberValue(value, "price_per_kg"),
    priceCategory: numberValue(value, "price_category"),
    observations: nullableString(value, "observations"),
    displayOrder: numberValue(value, "display_order"),
    createdAt: stringValue(value, "created_at"),
    updatedAt: stringValue(value, "updated_at"),
  };
}

function parseRouteDetailEvent(value: unknown): RouteDetailEvent {
  if (!isRecord(value)) invalidResponse();
  const payload = value.payload;
  if (!isRecord(payload)) invalidResponse();
  return {
    supabaseId: stringValue(value, "id"),
    eventType: stringValue(value, "event_type"),
    fromStatus: nullableString(value, "from_status"),
    toStatus: nullableString(value, "to_status"),
    actorProfileId: stringValue(value, "actor_profile_id"),
    occurredAt: stringValue(value, "occurred_at"),
    routeVersion: numberValue(value, "route_version"),
    payload,
    createdAt: stringValue(value, "created_at"),
  };
}

export function parseRouteDetail(value: unknown): RouteDetail {
  if (!isRecord(value)) invalidResponse();
  const data = value.data;
  if (!isRecord(data)) invalidResponse();
  const route = data.route;
  if (!isRecord(route)) invalidResponse();
  const lines = route.lines;
  const events = route.events;
  if (!Array.isArray(lines) || !Array.isArray(events)) invalidResponse();
  return {
    supabaseId: stringValue(route, "id"),
    code: stringValue(route, "code"),
    status: routeStatus(route.status),
    version: numberValue(route, "version"),
    purchaseOrderId: stringValue(route, "purchase_order_id"),
    purchaseOrderCode: stringValue(route, "purchase_order_code"),
    sourceCommercialVersion: numberValue(route, "source_commercial_version"),
    routeDate: stringValue(route, "route_date"),
    departureOrder: numberValue(route, "departure_order"),
    origin: stringValue(route, "origin"),
    destination: stringValue(route, "destination"),
    supplierId: stringValue(route, "supplier_id"),
    supplierCode: stringValue(route, "supplier_code"),
    supplierName: stringValue(route, "supplier_name"),
    farmId: stringValue(route, "farm_id"),
    farmCode: stringValue(route, "farm_code"),
    farmName: stringValue(route, "farm_name"),
    farmZone: stringValue(route, "farm_zone"),
    carrierId: stringValue(route, "carrier_id"),
    carrierCode: stringValue(route, "carrier_code"),
    carrierName: stringValue(route, "carrier_name"),
    defaultPriceCategory: numberValue(route, "default_price_category"),
    estimatedToFarmMinutes: nullableNumber(route, "estimated_to_farm_minutes"),
    estimatedToDestinationMinutes: nullableNumber(
      route,
      "estimated_to_destination_minutes",
    ),
    distanceKm: nullableNumber(route, "distance_km"),
    driverId: nullableString(route, "driver_id"),
    driverCode: nullableString(route, "driver_code"),
    driverName: nullableString(route, "driver_name"),
    fleetUnitId: nullableString(route, "fleet_unit_id"),
    fleetUnitCode: nullableString(route, "fleet_unit_code"),
    fleetUnitPlate: nullableString(route, "fleet_unit_plate"),
    trailerId: nullableString(route, "trailer_id"),
    trailerCode: nullableString(route, "trailer_code"),
    trailerPlate: nullableString(route, "trailer_plate"),
    trailerCapacityCrates: nullableNumber(route, "trailer_capacity_crates"),
    assignedCratesTotal: numberValue(route, "assigned_crates_total"),
    capacityExceeded: nullableBoolean(route, "capacity_exceeded"),
    observations: nullableString(route, "observations"),
    departedOriginAt: nullableString(route, "departed_origin_at"),
    startedBy: nullableString(route, "started_by"),
    arrivedFarmAt: nullableString(route, "arrived_farm_at"),
    arrivedFarmBy: nullableString(route, "arrived_farm_by"),
    loadingStartedAt: nullableString(route, "loading_started_at"),
    loadingStartedBy: nullableString(route, "loading_started_by"),
    loadingCompletedAt: nullableString(route, "loading_completed_at"),
    departedFarmAt: nullableString(route, "departed_farm_at"),
    departedFarmBy: nullableString(route, "departed_farm_by"),
    arrivedDestinationAt: nullableString(route, "arrived_destination_at"),
    completedAt: nullableString(route, "completed_at"),
    completedBy: nullableString(route, "completed_by"),
    cancelledAt: nullableString(route, "cancelled_at"),
    cancelledBy: nullableString(route, "cancelled_by"),
    cancelReason: nullableString(route, "cancel_reason"),
    annulledAt: nullableString(route, "annulled_at"),
    annulledBy: nullableString(route, "annulled_by"),
    annulReason: nullableString(route, "annul_reason"),
    createdAt: stringValue(route, "created_at"),
    updatedAt: stringValue(route, "updated_at"),
    lines: lines.map(parseRouteDetailLine),
    events: events.map(parseRouteDetailEvent),
  };
}

export function normalizeRouteId(value: string): string {
  const normalized = value.trim();
  if (!UUID_PATTERN.test(normalized)) {
    throw new RouteRepositoryError(
      "invalid_payload",
      "El identificador técnico de la Ruta no es válido.",
    );
  }
  return normalized;
}

export function normalizeRouteRepositoryError(
  error: unknown,
): RouteRepositoryError {
  if (error instanceof RouteRepositoryError) return error;
  const record = isRecord(error) ? error : null;
  const message =
    record && typeof record.message === "string" ? record.message : "";
  const databaseCode =
    record && typeof record.code === "string" ? record.code : "";
  const status =
    record && typeof record.status === "number" ? record.status : undefined;
  const match = /^route\.([a-z_]+)$/.exec(message);
  if (match && DOMAIN_CODES.has(match[1])) {
    const code = match[1] as RouteRepositoryErrorCode;
    return new RouteRepositoryError(
      code,
      "No fue posible completar la operación de Rutas.",
    );
  }
  if (status === 401 || /^PGRST30[1-3]$/.test(databaseCode)) {
    return new RouteRepositoryError(
      "unauthenticated",
      "Tu sesión no es válida o ha expirado.",
    );
  }
  if (databaseCode === "42501" || status === 403) {
    return new RouteRepositoryError(
      "forbidden",
      "No tienes permisos para realizar esta operación.",
    );
  }
  if (databaseCode === "PGRST202") {
    return new RouteRepositoryError(
      "unavailable",
      "La operación de Rutas no está disponible.",
    );
  }
  if (
    /^PGRST00[0-3]$/.test(databaseCode) ||
    /^(?:failed to fetch|fetch failed|network request failed|load failed)$/i.test(
      message,
    ) ||
    /^networkerror(?:\b|:)/i.test(message)
  ) {
    return new RouteRepositoryError(
      "connection",
      "No fue posible conectar con Rutas.",
    );
  }
  return new RouteRepositoryError(
    "unknown",
    "No fue posible completar la operación de Rutas.",
  );
}

export function isRoutesSupabaseMode(): boolean {
  return (
    import.meta.env.VITE_AUTH_MODE === "supabase" &&
    Boolean(import.meta.env.VITE_SUPABASE_URL) &&
    Boolean(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
  );
}
