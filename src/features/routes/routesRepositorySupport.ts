import type {
  CreateRouteResult,
  NextRouteDepartureOrderResult,
  PreviewRouteAllocationResult,
  RouteAllocationCapacity,
  RouteAllocationData,
  RouteAllocationLine,
  RouteAllocationWarning,
  RouteAllocationWeightCapacity,
  RouteDetail,
  RouteDetailEvent,
  RouteDetailLine,
  RouteOperationalListItem,
  RouteOperationalListResult,
  RouteOperationalStatus,
  RouteTerminalTransitionResult,
  RouteVehicleType,
  UpdateRouteResult,
} from "../../types/routesCloud";
import type { FarmDriverNote, FarmReference, FarmReferenceMediaItem } from "../../types/farmReference";

export type RouteRepositoryErrorCode =
  | "invalid_response"
  | "invalid_payload"
  | "not_found"
  | "unauthenticated"
  | "forbidden"
  | "connection"
  | "unavailable"
  | "unknown"
  | "purchase_order_not_found"
  | "purchase_order_not_eligible"
  | "purchase_order_changed"
  | "logistics_incomplete"
  | "immutable_source_logistics"
  | "version_conflict"
  | "invalid_transition"
  | "already_cancelled"
  | "already_completed"
  | "already_annulled"
  | "cannot_annul_after_loading"
  | "cannot_annul_with_actual_load"
  | "departure_order_conflict"
  | "driver_in_active_route"
  | "fleet_unit_in_active_route"
  | "trailer_in_active_route"
  | "request_id_reused"
  | "line_mismatch"
  | "catalog_not_found"
  | "catalog_inactive"
  | "driver_carrier_mismatch"
  | "farm_supplier_mismatch"
  | "line_referenced_delete_forbidden"
  | "item_product_immutable"
  | "purchase_order_in_past"
  | "route_date_in_past"
  | "route_date_before_dispatch_date"
  | "tractor_requires_trailer"
  | "actual_line_immutable"
  | "line_immutable"
  | "cancel_reason_required"
  | "annul_reason_required";

export class RouteRepositoryError extends Error {
  constructor(
    public readonly code: RouteRepositoryErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "RouteRepositoryError";
  }
}

const DOMAIN_ERROR_MESSAGES: Partial<Record<RouteRepositoryErrorCode, string>> = {
  invalid_payload: "Los datos enviados no tienen un formato válido.",
  not_found: "La Ruta indicada no existe.",
  unauthenticated: "Tu sesión no es válida o ha expirado.",
  forbidden: "No tienes permisos para realizar esta operación.",
  purchase_order_not_found: "El Pedido de Compra indicado no existe.",
  purchase_order_not_eligible:
    "Este Pedido no admite crear una Ruta en su estado actual.",
  purchase_order_changed:
    "El Pedido cambió desde que se cargó. Actualice la lista e inténtelo de nuevo.",
  logistics_incomplete:
    "El Pedido debe tener Granja y Destino asignados antes de crear una Ruta.",
  immutable_source_logistics:
    "El pedido de origen, el proveedor y los datos internos de sincronización de una Ruta no se pueden modificar.",
  version_conflict:
    "La Ruta cambió desde que se cargó. Actualice y vuelva a intentarlo.",
  invalid_transition: "La Ruta no admite esta operación en su estado actual.",
  already_cancelled: "La Ruta ya está cancelada.",
  already_completed: "La Ruta ya está completada.",
  already_annulled: "La Ruta ya está anulada.",
  cannot_annul_after_loading:
    "No se puede anular una Ruta que ya inició carga.",
  cannot_annul_with_actual_load:
    "No se puede anular una Ruta con carga real registrada.",
  departure_order_conflict:
    "Ya existe una Ruta con esa fecha y orden de salida.",
  driver_in_active_route: "El chofer seleccionado ya está en una Ruta activa.",
  fleet_unit_in_active_route:
    "La unidad seleccionada ya está en una Ruta activa.",
  trailer_in_active_route: "El trailer seleccionado ya está en una Ruta activa.",
  request_id_reused:
    "La operación ya fue procesada con datos distintos. Vuelva a intentarlo.",
  line_mismatch:
    "Alguna línea de la Ruta tiene datos inválidos o no corresponde al Pedido.",
  catalog_not_found: "Alguno de los recursos seleccionados no existe.",
  catalog_inactive: "Alguno de los recursos seleccionados no está activo.",
  driver_carrier_mismatch:
    "El chofer seleccionado pertenece a otro transportista distinto al de la Ruta.",
  farm_supplier_mismatch:
    "La granja seleccionada no pertenece al proveedor del Pedido.",
  line_referenced_delete_forbidden:
    "No se puede eliminar una línea que ya está referenciada.",
  item_product_immutable: "El producto de una línea no se puede modificar.",
  purchase_order_in_past: "La fecha de despacho del Pedido ya pasó.",
  route_date_in_past: "La fecha de la Ruta no puede ser anterior a hoy.",
  route_date_before_dispatch_date:
    "La fecha de la Ruta no puede ser anterior a la fecha de despacho del Pedido.",
  tractor_requires_trailer:
    "El tracto seleccionado no tiene una carreta asignada y no dispone de capacidad de carga.",
  actual_line_immutable:
    "No se puede quitar una línea que ya tiene recojo real registrado por el Chofer.",
  line_immutable:
    "La planificación de esta Ruta ya no puede modificarse en su estado actual.",
  cancel_reason_required: "Debe indicar un motivo de cancelación.",
  annul_reason_required: "Debe indicar un motivo de anulación.",
};

const DOMAIN_CODES: ReadonlySet<string> = new Set<RouteRepositoryErrorCode>(
  Object.keys(DOMAIN_ERROR_MESSAGES) as RouteRepositoryErrorCode[],
);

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

function nullableVehicleType(
  record: Record<string, unknown>,
  key: string,
): RouteVehicleType | null {
  const value = record[key];
  if (value === null) return null;
  if (value === "truck" || value === "tractor") return value;
  return invalidResponse();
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
    carrierId: nullableString(value, "carrier_id"),
    carrierCode: nullableString(value, "carrier_code"),
    carrierName: nullableString(value, "carrier_name"),
    driverId: nullableString(value, "driver_id"),
    driverCode: nullableString(value, "driver_code"),
    driverName: nullableString(value, "driver_name"),
    fleetUnitId: nullableString(value, "fleet_unit_id"),
    fleetUnitPlate: nullableString(value, "fleet_unit_plate"),
    vehicleType: nullableVehicleType(value, "fleet_unit_type"),
    fleetUnitCapacityCrates: nullableNumber(value, "fleet_unit_capacity_crates"),
    fleetUnitMaxPayloadKg: nullableNumber(value, "fleet_unit_max_payload_kg"),
    trailerId: nullableString(value, "trailer_id"),
    trailerPlate: nullableString(value, "trailer_plate"),
    trailerCapacityCrates: nullableNumber(value, "trailer_capacity_crates"),
    trailerMaxPayloadKg: nullableNumber(value, "trailer_max_payload_kg"),
    effectiveCapacityCrates: nullableNumber(value, "effective_capacity_crates"),
    effectiveMaxPayloadKg: nullableNumber(value, "effective_max_payload_kg"),
    plannedLoadWeightKg: nullableNumber(value, "planned_load_weight_kg"),
    assignedCratesTotal: numberValue(value, "assigned_crates_total"),
    capacityExceeded: nullableBoolean(value, "capacity_exceeded"),
    capacityCratesExceeded: nullableBoolean(value, "capacity_crates_exceeded"),
    capacityWeightExceeded: nullableBoolean(value, "capacity_weight_exceeded"),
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
    pricePerKg: nullableNumber(value, "price_per_kg"),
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
    originId: nullableString(route, "origin_id"),
    destination: stringValue(route, "destination"),
    destinationId: nullableString(route, "destination_id"),
    supplierId: stringValue(route, "supplier_id"),
    supplierCode: stringValue(route, "supplier_code"),
    supplierName: stringValue(route, "supplier_name"),
    farmId: stringValue(route, "farm_id"),
    farmCode: stringValue(route, "farm_code"),
    farmName: stringValue(route, "farm_name"),
    farmZone: stringValue(route, "farm_zone"),
    carrierId: nullableString(route, "carrier_id"),
    carrierCode: nullableString(route, "carrier_code"),
    carrierName: nullableString(route, "carrier_name"),
    defaultPriceCategory: numberValue(route, "default_price_category"),
    driverId: nullableString(route, "driver_id"),
    driverCode: nullableString(route, "driver_code"),
    driverName: nullableString(route, "driver_name"),
    fleetUnitId: nullableString(route, "fleet_unit_id"),
    fleetUnitCode: nullableString(route, "fleet_unit_code"),
    fleetUnitPlate: nullableString(route, "fleet_unit_plate"),
    vehicleType: nullableVehicleType(route, "fleet_unit_type"),
    fleetUnitCapacityCrates: nullableNumber(route, "fleet_unit_capacity_crates"),
    fleetUnitMaxPayloadKg: nullableNumber(route, "fleet_unit_max_payload_kg"),
    trailerId: nullableString(route, "trailer_id"),
    trailerCode: nullableString(route, "trailer_code"),
    trailerPlate: nullableString(route, "trailer_plate"),
    trailerCapacityCrates: nullableNumber(route, "trailer_capacity_crates"),
    trailerMaxPayloadKg: nullableNumber(route, "trailer_max_payload_kg"),
    effectiveCapacityCrates: nullableNumber(route, "effective_capacity_crates"),
    effectiveMaxPayloadKg: nullableNumber(route, "effective_max_payload_kg"),
    plannedLoadWeightKg: nullableNumber(route, "planned_load_weight_kg"),
    assignedCratesTotal: numberValue(route, "assigned_crates_total"),
    capacityExceeded: nullableBoolean(route, "capacity_exceeded"),
    capacityCratesExceeded: nullableBoolean(route, "capacity_crates_exceeded"),
    capacityWeightExceeded: nullableBoolean(route, "capacity_weight_exceeded"),
    observations: nullableString(route, "observations"),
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

function parseRouteAllocationLine(value: unknown): RouteAllocationLine {
  if (!isRecord(value)) invalidResponse();
  return {
    purchaseOrderItemId: stringValue(value, "purchase_order_item_id"),
    orderedCrates: numberValue(value, "ordered_crates"),
    assignedElsewhere: numberValue(value, "assigned_elsewhere"),
    actualCovered: numberValue(value, "actual_covered"),
    proposedAssignedCrates: numberValue(value, "proposed_assigned_crates"),
    remainingCrates: numberValue(value, "remaining_crates"),
    excessCrates: numberValue(value, "excess_crates"),
    overallocated: (() => {
      const flag = value.overallocated;
      if (typeof flag !== "boolean") invalidResponse();
      return flag;
    })(),
  };
}

function parseRouteAllocationCapacity(value: unknown): RouteAllocationCapacity {
  if (!isRecord(value)) invalidResponse();
  return {
    evaluated: (() => {
      const flag = value.evaluated;
      if (typeof flag !== "boolean") invalidResponse();
      return flag;
    })(),
    capacityCrates: nullableNumber(value, "capacity_crates"),
    proposedTotalCrates: numberValue(value, "proposed_total_crates"),
    exceeded: (() => {
      const flag = value.exceeded;
      if (typeof flag !== "boolean") invalidResponse();
      return flag;
    })(),
  };
}

function parseRouteAllocationWeightCapacity(
  value: unknown,
): RouteAllocationWeightCapacity {
  if (!isRecord(value)) invalidResponse();
  return {
    evaluated: (() => {
      const flag = value.evaluated;
      if (typeof flag !== "boolean") invalidResponse();
      return flag;
    })(),
    capacityKg: nullableNumber(value, "capacity_kg"),
    proposedTotalKg: numberValue(value, "proposed_total_kg"),
    exceeded: (() => {
      const flag = value.exceeded;
      if (typeof flag !== "boolean") invalidResponse();
      return flag;
    })(),
  };
}

function parseRouteAllocationWarning(value: unknown): RouteAllocationWarning {
  if (!isRecord(value)) invalidResponse();
  const code = value.code;
  if (typeof code !== "string") invalidResponse();
  return { ...value, code };
}

function parseRouteAllocationData(value: unknown): RouteAllocationData {
  if (!isRecord(value)) invalidResponse();
  const capacity = value.capacity;
  const weightCapacity = value.weight_capacity;
  const lines = value.lines;
  if (!Array.isArray(lines)) invalidResponse();
  return {
    purchaseOrderId: stringValue(value, "purchase_order_id"),
    routeId: nullableString(value, "route_id"),
    fleetUnitId: nullableString(value, "fleet_unit_id"),
    trailerId: nullableString(value, "trailer_id"),
    vehicleType: nullableVehicleType(value, "vehicle_type"),
    proposedTotalCrates: numberValue(value, "proposed_total_crates"),
    plannedLoadWeightKg: numberValue(value, "planned_load_weight_kg"),
    capacity: parseRouteAllocationCapacity(capacity),
    weightCapacity: parseRouteAllocationWeightCapacity(weightCapacity),
    lines: lines.map(parseRouteAllocationLine),
  };
}

function parseAllocationStatus(
  value: unknown,
): "ok" | "requires_confirmation" {
  if (value !== "ok" && value !== "requires_confirmation") invalidResponse();
  return value;
}

function parseAllocationWarnings(value: unknown): RouteAllocationWarning[] {
  if (!Array.isArray(value)) invalidResponse();
  return value.map(parseRouteAllocationWarning);
}

export function parsePreviewRouteAllocationResult(
  value: unknown,
): PreviewRouteAllocationResult {
  if (!isRecord(value)) invalidResponse();
  const data = value.data;
  return {
    status: parseAllocationStatus(value.status),
    allocation: parseRouteAllocationData(data),
    warnings: parseAllocationWarnings(value.warnings),
  };
}

export function parseCreateRouteResult(value: unknown): CreateRouteResult {
  if (!isRecord(value)) invalidResponse();
  const data = value.data;
  if (!isRecord(data)) invalidResponse();
  const routeValue = data.route;
  return {
    status: parseAllocationStatus(value.status),
    route: routeValue === null
      ? null
      : (() => {
          if (!isRecord(routeValue)) invalidResponse();
          return {
            supabaseId: stringValue(routeValue, "id"),
            code: stringValue(routeValue, "code"),
            status: routeStatus(routeValue.status),
            departureOrder: numberValue(routeValue, "departure_order"),
          };
        })(),
    allocation: parseRouteAllocationData(data.allocation),
    warnings: parseAllocationWarnings(value.warnings),
  };
}

export function parseNextRouteDepartureOrderResult(
  value: unknown,
): NextRouteDepartureOrderResult {
  if (!isRecord(value)) invalidResponse();
  return {
    routeDate: stringValue(value, "route_date"),
    nextDepartureOrder: numberValue(value, "next_departure_order"),
    checkedDepartureOrder: nullableNumber(value, "checked_departure_order"),
    checkedDepartureOrderAvailable: (() => {
      const flag = value.checked_departure_order_available;
      if (flag === null) return null;
      if (typeof flag !== "boolean") invalidResponse();
      return flag;
    })(),
  };
}

export function parseUpdateRouteResult(value: unknown): UpdateRouteResult {
  if (!isRecord(value)) invalidResponse();
  const data = value.data;
  if (!isRecord(data)) invalidResponse();
  const routeValue = data.route;
  return {
    status: parseAllocationStatus(value.status),
    route: routeValue === null
      ? null
      : (() => {
          if (!isRecord(routeValue)) invalidResponse();
          return {
            supabaseId: stringValue(routeValue, "id"),
            code: stringValue(routeValue, "code"),
            status: routeStatus(routeValue.status),
            version: numberValue(routeValue, "version"),
          };
        })(),
    allocation: parseRouteAllocationData(data.allocation),
    warnings: parseAllocationWarnings(value.warnings),
  };
}

export function parseRouteTerminalTransitionResult(
  value: unknown,
): RouteTerminalTransitionResult {
  if (!isRecord(value)) invalidResponse();
  const data = value.data;
  if (!isRecord(data)) invalidResponse();
  const routeValue = data.route;
  if (!isRecord(routeValue)) invalidResponse();
  return {
    route: {
      supabaseId: stringValue(routeValue, "id"),
      code: stringValue(routeValue, "code"),
      status: routeStatus(routeValue.status),
      version: numberValue(routeValue, "version"),
    },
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
      DOMAIN_ERROR_MESSAGES[code] ??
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
