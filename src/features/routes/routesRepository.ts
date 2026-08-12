import type { Json } from "../../types/database";
import type {
  RouteDetail,
  RouteOperationalListResult,
} from "../../types/routesCloud";
import {
  isRoutesSupabaseMode,
  normalizeRouteId,
  normalizeRouteRepositoryError,
  parseRouteDetail,
  parseRouteOperationalListResult,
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

export { isRoutesSupabaseMode };
