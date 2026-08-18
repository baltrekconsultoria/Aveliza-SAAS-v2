import type { Json } from "../../types/database";
import type {
  DriverRouteActualLineInput,
  DriverRouteDetail,
  DriverRouteSummary,
  DriverRouteTransitionResult,
} from "../../types/driverRoutesCloud";
import {
  DriverRouteRepositoryError,
  isDriverRoutesSupabaseMode,
  normalizeDriverRouteRepositoryError,
  parseAddFarmNoteResult,
  parseDriverMyRoutesResult,
  parseDriverRouteDetail,
  parseDriverRouteTransitionResult,
  type AddFarmNoteResult,
} from "./driverRoutesRepositorySupport";

type SupabaseClient = typeof import("../../lib/supabase").supabase;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeRouteId(value: string): string {
  const normalized = value.trim();
  if (!UUID_PATTERN.test(normalized)) {
    throw new DriverRouteRepositoryError(
      "invalid_payload",
      "El identificador técnico de la Ruta no es válido.",
    );
  }
  return normalized;
}

let clientPromise: Promise<SupabaseClient> | null = null;

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!isDriverRoutesSupabaseMode()) {
    throw new DriverRouteRepositoryError(
      "unavailable",
      "Mi Carga solo está disponible en modo Supabase.",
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

export async function listMyRoutes(): Promise<DriverRouteSummary[]> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc("driver_my_routes", {
      p_payload: {},
    });
    if (error) throw error;
    return parseDriverMyRoutesResult(data);
  } catch (error) {
    throw normalizeDriverRouteRepositoryError(error);
  }
}

export async function getMyRouteDetail(
  routeId: string,
): Promise<DriverRouteDetail> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc("driver_route_detail", {
      p_payload: { route_id: normalizeRouteId(routeId) },
    });
    if (error) throw error;
    return parseDriverRouteDetail(data);
  } catch (error) {
    throw normalizeDriverRouteRepositoryError(error);
  }
}

async function callTransitionRpc(
  rpcName:
    | "start_route"
    | "arrive_at_farm"
    | "start_loading"
    | "finish_loading_and_depart"
    | "complete_route",
  payload: Json,
): Promise<DriverRouteTransitionResult> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc(rpcName, { p_payload: payload });
    if (error) throw error;
    return parseDriverRouteTransitionResult(data);
  } catch (error) {
    throw normalizeDriverRouteRepositoryError(error);
  }
}

export async function startRoute(
  routeId: string,
  expectedRouteVersion: number,
): Promise<DriverRouteTransitionResult> {
  return callTransitionRpc("start_route", {
    request_id: crypto.randomUUID(),
    route_id: normalizeRouteId(routeId),
    expected_route_version: expectedRouteVersion,
  });
}

export async function arriveAtFarm(
  routeId: string,
  expectedRouteVersion: number,
): Promise<DriverRouteTransitionResult> {
  return callTransitionRpc("arrive_at_farm", {
    request_id: crypto.randomUUID(),
    route_id: normalizeRouteId(routeId),
    expected_route_version: expectedRouteVersion,
  });
}

export async function startLoading(
  routeId: string,
  expectedRouteVersion: number,
): Promise<DriverRouteTransitionResult> {
  return callTransitionRpc("start_loading", {
    request_id: crypto.randomUUID(),
    route_id: normalizeRouteId(routeId),
    expected_route_version: expectedRouteVersion,
  });
}

export async function finishLoadingAndDepart(
  routeId: string,
  expectedRouteVersion: number,
  lines: DriverRouteActualLineInput[],
): Promise<DriverRouteTransitionResult> {
  return callTransitionRpc("finish_loading_and_depart", {
    request_id: crypto.randomUUID(),
    route_id: normalizeRouteId(routeId),
    expected_route_version: expectedRouteVersion,
    lines: lines.map((line) => ({
      purchase_order_item_id: normalizeRouteId(line.purchaseOrderItemId),
      actual_crates: line.actualCrates,
      actual_average_weight_kg: line.actualAverageWeightKg,
    })),
  });
}

export async function completeRoute(
  routeId: string,
  expectedRouteVersion: number,
): Promise<DriverRouteTransitionResult> {
  return callTransitionRpc("complete_route", {
    request_id: crypto.randomUUID(),
    route_id: normalizeRouteId(routeId),
    expected_route_version: expectedRouteVersion,
  });
}

export async function addFarmNote(
  routeId: string,
  note: string,
): Promise<AddFarmNoteResult> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc("driver_add_farm_note", {
      p_payload: { route_id: normalizeRouteId(routeId), note },
    });
    if (error) throw error;
    return parseAddFarmNoteResult(data);
  } catch (error) {
    throw normalizeDriverRouteRepositoryError(error);
  }
}

export { isDriverRoutesSupabaseMode };
