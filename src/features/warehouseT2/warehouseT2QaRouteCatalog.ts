/**
 * Pure QA route-catalog validation. The caller supplies every location, route,
 * and movement type; this module deliberately contains no operational routes.
 *
 * Functional observation A: one internal-transfer or direct T1-to-mobile
 * weighing may evidence both sides of that same transfer. That is a weighing
 * concern, not a reason to duplicate a route or a weighing in this catalog.
 *
 * Functional observation B: the legacy continuity getChain() can select a
 * cancelled event before a registered one according to collection order. This
 * isolated module does not consume or correct that prototype.
 */

export type WarehouseT2QaLocationId = string;
export type WarehouseT2QaRouteId = string;
export type WarehouseT2QaMovementType = string;

export interface WarehouseT2QaLocation {
  id: WarehouseT2QaLocationId;
  label: string;
  active: boolean;
}

export interface WarehouseT2QaRoute {
  id: WarehouseT2QaRouteId;
  originId: WarehouseT2QaLocationId;
  destinationId: WarehouseT2QaLocationId;
  movementType: WarehouseT2QaMovementType;
  active: boolean;
}

export interface WarehouseT2QaRouteCatalog {
  locations: readonly WarehouseT2QaLocation[];
  routes: readonly WarehouseT2QaRoute[];
}

export interface WarehouseT2QaRouteValidationRequest {
  originId: WarehouseT2QaLocationId;
  destinationId: WarehouseT2QaLocationId;
  movementType: WarehouseT2QaMovementType;
}

export type WarehouseT2QaRouteCatalogRejectReason =
  | "invalid_location_id"
  | "duplicate_location_id"
  | "invalid_route_id"
  | "duplicate_route_id"
  | "invalid_route_configuration"
  | "duplicate_route_configuration"
  | "route_origin_not_found"
  | "route_destination_not_found"
  | "origin_not_found"
  | "destination_not_found"
  | "origin_inactive"
  | "destination_inactive"
  | "origin_equals_destination"
  | "route_not_configured"
  | "route_inactive"
  | "movement_type_not_compatible";

export type WarehouseT2QaRouteCatalogValidationResult =
  | { ok: true }
  | { ok: false; reason: WarehouseT2QaRouteCatalogRejectReason };

export type WarehouseT2QaRouteValidationResult =
  | { ok: true; route: WarehouseT2QaRoute }
  | { ok: false; reason: WarehouseT2QaRouteCatalogRejectReason };

const hasText = (value: string): boolean => value.trim().length > 0;
const routeConfigurationKey = (route: WarehouseT2QaRoute): string =>
  JSON.stringify([route.originId, route.destinationId, route.movementType]);

/** Validates integrity before an individual route request can be evaluated. */
export function validateWarehouseT2QaRouteCatalog(catalog: WarehouseT2QaRouteCatalog): WarehouseT2QaRouteCatalogValidationResult {
  const locationIds = new Set<string>();
  for (const location of catalog.locations) {
    if (!hasText(location.id)) return { ok: false, reason: "invalid_location_id" };
    if (locationIds.has(location.id)) return { ok: false, reason: "duplicate_location_id" };
    locationIds.add(location.id);
  }

  const routeIds = new Set<string>();
  const configurations = new Set<string>();
  for (const route of catalog.routes) {
    if (!hasText(route.id)) return { ok: false, reason: "invalid_route_id" };
    if (routeIds.has(route.id)) return { ok: false, reason: "duplicate_route_id" };
    routeIds.add(route.id);
    if (!hasText(route.originId) || !hasText(route.destinationId) || !hasText(route.movementType) || route.originId === route.destinationId) return { ok: false, reason: "invalid_route_configuration" };
    if (!locationIds.has(route.originId)) return { ok: false, reason: "route_origin_not_found" };
    if (!locationIds.has(route.destinationId)) return { ok: false, reason: "route_destination_not_found" };
    const key = routeConfigurationKey(route);
    if (configurations.has(key)) return { ok: false, reason: "duplicate_route_configuration" };
    configurations.add(key);
  }
  return { ok: true };
}

/**
 * Deterministic, read-only validation of one configured route. It neither
 * changes the catalog nor models stock, availability, quantities, or weighing.
 */
export function validateWarehouseT2QaRoute(catalog: WarehouseT2QaRouteCatalog, request: WarehouseT2QaRouteValidationRequest): WarehouseT2QaRouteValidationResult {
  const catalogResult = validateWarehouseT2QaRouteCatalog(catalog);
  if (catalogResult.ok === false) return catalogResult;

  const origin = catalog.locations.find((location) => location.id === request.originId);
  if (!origin) return { ok: false, reason: "origin_not_found" };
  const destination = catalog.locations.find((location) => location.id === request.destinationId);
  if (!destination) return { ok: false, reason: "destination_not_found" };
  if (!origin.active) return { ok: false, reason: "origin_inactive" };
  if (!destination.active) return { ok: false, reason: "destination_inactive" };
  if (origin.id === destination.id) return { ok: false, reason: "origin_equals_destination" };

  const sameEndpoints = catalog.routes.filter((route) => route.originId === origin.id && route.destinationId === destination.id);
  if (!sameEndpoints.length) return { ok: false, reason: "route_not_configured" };
  const matchingRoute = sameEndpoints.find((route) => route.movementType === request.movementType);
  if (!matchingRoute) return { ok: false, reason: "movement_type_not_compatible" };
  if (!matchingRoute.active) return { ok: false, reason: "route_inactive" };
  return { ok: true, route: matchingRoute };
}
