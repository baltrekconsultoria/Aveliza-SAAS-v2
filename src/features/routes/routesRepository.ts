import type { Json } from "../../types/database";
import type {
  CreateRouteParams,
  CreateRouteResult,
  NextRouteDepartureOrderResult,
  PreviewRouteAllocationParams,
  PreviewRouteAllocationResult,
  RouteDetail,
  RouteOperationalListResult,
  UpdateRouteParams,
  UpdateRouteResult,
} from "../../types/routesCloud";
import {
  isRoutesSupabaseMode,
  normalizeRouteId,
  normalizeRouteRepositoryError,
  parseCreateRouteResult,
  parseNextRouteDepartureOrderResult,
  parsePreviewRouteAllocationResult,
  parseRouteDetail,
  parseRouteOperationalListResult,
  parseUpdateRouteResult,
  RouteRepositoryError,
} from "./routesRepositorySupport";

type SupabaseClient = typeof import("../../lib/supabase").supabase;

let clientPromise: Promise<SupabaseClient> | null = null;

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!isRoutesSupabaseMode()) {
    throw new RouteRepositoryError(
      "unavailable",
      "Rutas Cloud solo está disponible en modo Supabase.",
    );
  }
  if (!clientPromise) {
    clientPromise = import("../../lib/supabase")
      .then(({ supabase }) => supabase)
      .catch((error: unknown) => {
        clientPromise = null;
        throw error;
      });
  }
  return clientPromise;
}

export interface ListRoutesOperationalParams {
  routeDateFrom?: string | null;
  routeDateTo?: string | null;
  statuses?: string[] | null;
  purchaseOrderId?: string | null;
  limit?: number;
  offset?: number;
}

function listPayload(params: ListRoutesOperationalParams): Json {
  const payload: Record<string, Json> = {};
  if (params.routeDateFrom) payload.route_date_from = params.routeDateFrom;
  if (params.routeDateTo) payload.route_date_to = params.routeDateTo;
  if (params.statuses && params.statuses.length > 0) {
    payload.statuses = params.statuses;
  }
  if (params.purchaseOrderId) {
    payload.purchase_order_id = normalizeRouteId(params.purchaseOrderId);
  }
  if (params.limit !== undefined) payload.limit = params.limit;
  if (params.offset !== undefined) payload.offset = params.offset;
  return payload;
}

export async function listRoutesOperational(
  params: ListRoutesOperationalParams = {},
): Promise<RouteOperationalListResult> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc("list_routes_operational", {
      p_payload: listPayload(params),
    });
    if (error) throw error;
    return parseRouteOperationalListResult(data);
  } catch (error) {
    throw normalizeRouteRepositoryError(error);
  }
}

export async function getRouteDetail(routeId: string): Promise<RouteDetail> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc("route_detail", {
      p_payload: { route_id: normalizeRouteId(routeId) },
    });
    if (error) throw error;
    return parseRouteDetail(data);
  } catch (error) {
    throw normalizeRouteRepositoryError(error);
  }
}

function allocationLinesPayload(
  lines: PreviewRouteAllocationParams["lines"],
): Json {
  return lines.map((line) => ({
    purchase_order_item_id: normalizeRouteId(line.purchaseOrderItemId),
    assigned_crates: line.assignedCrates,
    planned_average_weight_kg: line.plannedAverageWeightKg ?? null,
  }));
}

export async function previewRouteAllocation(
  params: PreviewRouteAllocationParams,
): Promise<PreviewRouteAllocationResult> {
  try {
    const supabase = await getSupabaseClient();
    const payload: Json = {
      purchase_order_id: normalizeRouteId(params.purchaseOrderId),
      route_id: params.routeId ? normalizeRouteId(params.routeId) : null,
      fleet_unit_id: params.fleetUnitId
        ? normalizeRouteId(params.fleetUnitId)
        : null,
      trailer_id: params.trailerId ? normalizeRouteId(params.trailerId) : null,
      lines: allocationLinesPayload(params.lines),
    };
    const { data, error } = await supabase.rpc("preview_route_allocation", {
      p_payload: payload,
    });
    if (error) throw error;
    return parsePreviewRouteAllocationResult(data);
  } catch (error) {
    throw normalizeRouteRepositoryError(error);
  }
}

function createRouteLinesPayload(lines: CreateRouteParams["lines"]): Json {
  return lines.map((line) => ({
    purchase_order_item_id: normalizeRouteId(line.purchaseOrderItemId),
    assigned_crates: line.assignedCrates,
    planned_average_weight_kg: line.plannedAverageWeightKg,
    price_category: line.priceCategory,
    observations: line.observations,
    display_order: line.displayOrder,
  }));
}

export async function createRoute(
  params: CreateRouteParams,
): Promise<CreateRouteResult> {
  try {
    const supabase = await getSupabaseClient();
    const payload: Json = {
      request_id: normalizeRouteId(params.requestId),
      purchase_order_id: normalizeRouteId(params.purchaseOrderId),
      expected_commercial_version: params.expectedCommercialVersion,
      origin: params.origin,
      route_date: params.routeDate,
      departure_order: params.departureOrder,
      estimated_to_farm_minutes: params.estimatedToFarmMinutes,
      estimated_to_destination_minutes: params.estimatedToDestinationMinutes,
      distance_km: params.distanceKm,
      default_price_category: params.defaultPriceCategory,
      driver_id: params.driverId ? normalizeRouteId(params.driverId) : null,
      fleet_unit_id: params.fleetUnitId
        ? normalizeRouteId(params.fleetUnitId)
        : null,
      trailer_id: params.trailerId ? normalizeRouteId(params.trailerId) : null,
      farm_id: params.farmId ? normalizeRouteId(params.farmId) : null,
      carrier_id: params.carrierId ? normalizeRouteId(params.carrierId) : null,
      destination: params.destination,
      observations: params.observations,
      confirm_overallocation: params.confirmOverallocation,
      lines: createRouteLinesPayload(params.lines),
    };
    const { data, error } = await supabase.rpc("create_route", {
      p_payload: payload,
    });
    if (error) throw error;
    return parseCreateRouteResult(data);
  } catch (error) {
    throw normalizeRouteRepositoryError(error);
  }
}

export async function getNextRouteDepartureOrder(
  routeDate: string,
  checkDepartureOrder?: number,
): Promise<NextRouteDepartureOrderResult> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc("next_route_departure_order", {
      p_route_date: routeDate,
      p_check_departure_order: checkDepartureOrder ?? null,
    });
    if (error) throw error;
    return parseNextRouteDepartureOrderResult(data);
  } catch (error) {
    throw normalizeRouteRepositoryError(error);
  }
}

function updateRouteLinesPayload(lines: UpdateRouteParams["lines"]): Json {
  return lines.map((line) => ({
    purchase_order_item_id: normalizeRouteId(line.purchaseOrderItemId),
    assigned_crates: line.assignedCrates,
    planned_average_weight_kg: line.plannedAverageWeightKg,
    price_category: line.priceCategory,
    observations: line.observations,
    display_order: line.displayOrder,
  }));
}

export async function updateRoute(
  params: UpdateRouteParams,
): Promise<UpdateRouteResult> {
  try {
    const supabase = await getSupabaseClient();
    const payload: Json = {
      request_id: normalizeRouteId(params.requestId),
      route_id: normalizeRouteId(params.routeId),
      expected_route_version: params.expectedRouteVersion,
      route_date: params.routeDate,
      departure_order: params.departureOrder,
      estimated_to_farm_minutes: params.estimatedToFarmMinutes,
      estimated_to_destination_minutes: params.estimatedToDestinationMinutes,
      distance_km: params.distanceKm,
      default_price_category: params.defaultPriceCategory,
      driver_id: params.driverId ? normalizeRouteId(params.driverId) : null,
      fleet_unit_id: params.fleetUnitId
        ? normalizeRouteId(params.fleetUnitId)
        : null,
      trailer_id: params.trailerId ? normalizeRouteId(params.trailerId) : null,
      farm_id: normalizeRouteId(params.farmId),
      carrier_id: params.carrierId ? normalizeRouteId(params.carrierId) : null,
      destination: params.destination,
      observations: params.observations,
      confirm_overallocation: params.confirmOverallocation,
      lines: updateRouteLinesPayload(params.lines),
    };
    const { data, error } = await supabase.rpc("update_route", {
      p_payload: payload,
    });
    if (error) throw error;
    return parseUpdateRouteResult(data);
  } catch (error) {
    throw normalizeRouteRepositoryError(error);
  }
}

export { isRoutesSupabaseMode };
