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
import { executeDriverOperation } from "../offline/driverOfflineExecutor";
import { cacheRouteDetail, cacheRouteList, getCachedRouteDetail, getCachedRouteList } from "../offline/driverOfflineRouteCache";
import type { DriverOfflineOperationType } from "../offline/driverOfflineTypes";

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

// Purely local (reads the persisted session, no network round-trip like
// auth.getUser() would make) - this must still resolve while offline, per
// section 33 ("si el Chofer ya tenía una sesión válida/cacheada, permitir
// continuar"). Used only to scope the offline cache/queue per Driver
// (section 6) - never trusted as an authorization boundary, that always
// happens server-side via auth.uid() inside the RPCs.
export async function getCurrentDriverProfileId(): Promise<string | null> {
  try {
    const supabase = await getSupabaseClient();
    const { data } = await supabase.auth.getSession();
    return data.session?.user.id ?? null;
  } catch {
    return null;
  }
}

export interface MyRoutesResult {
  items: DriverRouteSummary[];
  isFromCache: boolean;
  cachedAt: number | null;
}

export async function listMyRoutes(): Promise<MyRoutesResult> {
  const profileId = await getCurrentDriverProfileId();
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc("driver_my_routes", {
      p_payload: {},
    });
    if (error) throw error;
    const items = parseDriverMyRoutesResult(data);
    if (profileId) await cacheRouteList(profileId, items);
    return { items, isFromCache: false, cachedAt: null };
  } catch (error) {
    const normalized = normalizeDriverRouteRepositoryError(error);
    if (normalized.code === "connection" && profileId) {
      const cached = await getCachedRouteList(profileId);
      if (cached) return { items: cached.items, isFromCache: true, cachedAt: cached.cachedAt };
    }
    throw normalized;
  }
}

export interface MyRouteDetailResult {
  detail: DriverRouteDetail;
  isFromCache: boolean;
  cachedAt: number | null;
}

export async function getMyRouteDetail(routeId: string): Promise<MyRouteDetailResult> {
  const normalizedRouteId = normalizeRouteId(routeId);
  const profileId = await getCurrentDriverProfileId();
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc("driver_route_detail", {
      p_payload: { route_id: normalizedRouteId },
    });
    if (error) throw error;
    const detail = parseDriverRouteDetail(data);
    if (profileId) {
      const { farmReference: _farmReference, ...cacheable } = detail;
      await cacheRouteDetail(profileId, normalizedRouteId, cacheable);
    }
    return { detail, isFromCache: false, cachedAt: null };
  } catch (error) {
    const normalized = normalizeDriverRouteRepositoryError(error);
    if (normalized.code === "connection" && profileId) {
      const cached = await getCachedRouteDetail(profileId, normalizedRouteId);
      if (cached) {
        return {
          detail: { ...cached.detail, farmReference: null },
          isFromCache: true,
          cachedAt: cached.cachedAt,
        };
      }
    }
    throw normalized;
  }
}

export type DriverTransitionOutcome =
  | { mode: "online"; result: DriverRouteTransitionResult }
  | { mode: "queued"; clientOperationId: string };

interface TransitionRpcConfig {
  operationType: DriverOfflineOperationType;
  rpcName: "start_route" | "arrive_at_farm" | "start_loading" | "finish_loading_and_depart" | "complete_route";
  routeId: string;
  /** Client-side display metadata only (offline queue UI) - never part of the RPC payload/hash. */
  routeCode: string;
  expectedRouteVersion: number;
  payload: Record<string, unknown>;
  lines?: DriverRouteActualLineInput[];
}

async function executeTransition(config: TransitionRpcConfig): Promise<DriverTransitionOutcome> {
  const profileId = await getCurrentDriverProfileId();
  const call = async (): Promise<DriverRouteTransitionResult> => {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc(config.rpcName, { p_payload: config.payload as Json });
    if (error) throw error;
    return parseDriverRouteTransitionResult(data);
  };

  try {
    // No known session/profile at all: offline queueing can't be scoped
    // safely (section 6/33) - fall back to a plain online-only attempt so
    // the caller still sees a normal, honest error.
    if (!profileId) {
      return { mode: "online", result: await call() };
    }

    const outcome = await executeDriverOperation<DriverRouteTransitionResult>({
      operationType: config.operationType,
      driverProfileId: profileId,
      routeId: config.routeId,
      routeCode: config.routeCode,
      clientOperationId: config.payload.request_id as string,
      expectedRouteVersion: config.expectedRouteVersion,
      payload: config.payload,
      lines: config.lines,
      call,
    });
    return outcome;
  } catch (error) {
    throw normalizeDriverRouteRepositoryError(error);
  }
}

export async function startRoute(
  routeId: string,
  expectedRouteVersion: number,
  routeCode: string,
): Promise<DriverTransitionOutcome> {
  const normalizedRouteId = normalizeRouteId(routeId);
  return executeTransition({
    operationType: "start_route",
    rpcName: "start_route",
    routeId: normalizedRouteId,
    routeCode,
    expectedRouteVersion,
    payload: {
      request_id: crypto.randomUUID(),
      route_id: normalizedRouteId,
      expected_route_version: expectedRouteVersion,
    },
  });
}

export async function arriveAtFarm(
  routeId: string,
  expectedRouteVersion: number,
  routeCode: string,
): Promise<DriverTransitionOutcome> {
  const normalizedRouteId = normalizeRouteId(routeId);
  return executeTransition({
    operationType: "arrive_at_farm",
    rpcName: "arrive_at_farm",
    routeId: normalizedRouteId,
    routeCode,
    expectedRouteVersion,
    payload: {
      request_id: crypto.randomUUID(),
      route_id: normalizedRouteId,
      expected_route_version: expectedRouteVersion,
    },
  });
}

export async function startLoading(
  routeId: string,
  expectedRouteVersion: number,
  routeCode: string,
): Promise<DriverTransitionOutcome> {
  const normalizedRouteId = normalizeRouteId(routeId);
  return executeTransition({
    operationType: "start_loading",
    rpcName: "start_loading",
    routeId: normalizedRouteId,
    routeCode,
    expectedRouteVersion,
    payload: {
      request_id: crypto.randomUUID(),
      route_id: normalizedRouteId,
      expected_route_version: expectedRouteVersion,
    },
  });
}

export async function finishLoadingAndDepart(
  routeId: string,
  expectedRouteVersion: number,
  lines: DriverRouteActualLineInput[],
  routeCode: string,
): Promise<DriverTransitionOutcome> {
  const normalizedRouteId = normalizeRouteId(routeId);
  return executeTransition({
    operationType: "finish_loading_and_depart",
    rpcName: "finish_loading_and_depart",
    routeId: normalizedRouteId,
    routeCode,
    expectedRouteVersion,
    lines,
    payload: {
      request_id: crypto.randomUUID(),
      route_id: normalizedRouteId,
      expected_route_version: expectedRouteVersion,
      lines: lines.map((line) => ({
        purchase_order_item_id: normalizeRouteId(line.purchaseOrderItemId),
        actual_crates: line.actualCrates,
        actual_average_weight_kg: line.actualAverageWeightKg,
      })),
    },
  });
}

export async function completeRoute(
  routeId: string,
  expectedRouteVersion: number,
  routeCode: string,
): Promise<DriverTransitionOutcome> {
  const normalizedRouteId = normalizeRouteId(routeId);
  return executeTransition({
    operationType: "complete_route",
    rpcName: "complete_route",
    routeCode,
    routeId: normalizedRouteId,
    expectedRouteVersion,
    payload: {
      request_id: crypto.randomUUID(),
      route_id: normalizedRouteId,
      expected_route_version: expectedRouteVersion,
    },
  });
}

// Driver notes require a live route_id lookup server-side and aren't part
// of the offline scope (section 41 - text/number/milestone data only, and
// notes were never on the checkpoint's own priority list); left online-only.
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
