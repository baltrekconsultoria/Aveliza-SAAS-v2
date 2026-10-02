import type { Json } from "../../types/database";
import type {
  DriverRouteActualLineInput,
  DriverRouteDetail,
  DriverRouteSummary,
  DriverRouteTransitionResult,
  DriverLoadLocation,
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
    if (profileId) {
      await cacheRouteList(profileId, items);
      // Fire-and-forget: warms the per-route detail cache so a Route can be
      // opened offline even if the Driver never opened its modal while
      // online (section 5 of the offline-detail-cache checkpoint). Never
      // awaited here - must not delay the route list from rendering.
      prefetchRouteDetails(items);
    }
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
    if (normalized.code === "connection") {
      const cached = profileId ? await getCachedRouteDetail(profileId, normalizedRouteId) : null;
      if (cached) {
        return {
          detail: { ...cached.detail, farmReference: null },
          isFromCache: true,
          cachedAt: cached.cachedAt,
        };
      }
      // A network failure with nothing cached yet for this specific Route
      // is not the same problem as "the operation failed" - tell the
      // Driver exactly what to do (section 9 of the offline-detail-cache
      // checkpoint), rather than the generic connection/unknown message.
      throw new DriverRouteRepositoryError(
        "detail_unavailable_offline",
        "El detalle de esta Ruta todavía no está disponible sin conexión. Conéctate una vez para actualizarla.",
      );
    }
    throw normalized;
  }
}

const ROUTE_DETAIL_PREFETCH_CONCURRENCY = 2;

function todayIsoDateForPrefetch(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Lower rank = fetched sooner: active/in-progress Routes first, then
// today's Routes, then upcoming scheduled ones, then everything else still
// visible in the list (section 7 of the offline-detail-cache checkpoint).
function routeDetailPrefetchRank(item: DriverRouteSummary, todayIso: string): number {
  if (item.status === "moving" || item.status === "at_farm" || item.status === "loading") return 0;
  if (item.routeDate === todayIso) return 1;
  if (item.status === "scheduled") return 2;
  return 3;
}

// Best-effort background cache warm-up, never awaited by the caller and
// never allowed to throw or block the route list from rendering: a failed
// prefetch for one Route simply leaves any previously cached snapshot for
// it untouched (section 8). Small fixed concurrency, not one request per
// Route at once (section 6's "no bombardear Supabase").
function prefetchRouteDetails(items: DriverRouteSummary[]): void {
  if (items.length === 0) return;
  const todayIso = todayIsoDateForPrefetch();
  const queue = [...items].sort(
    (a, b) => routeDetailPrefetchRank(a, todayIso) - routeDetailPrefetchRank(b, todayIso),
  );
  let cursor = 0;
  const worker = async () => {
    while (cursor < queue.length) {
      const item = queue[cursor];
      cursor += 1;
      try {
        await getMyRouteDetail(item.supabaseId);
      } catch {
        // Skip silently - see the function-level comment above.
      }
    }
  };
  const workerCount = Math.min(ROUTE_DETAIL_PREFETCH_CONCURRENCY, queue.length);
  void Promise.all(Array.from({ length: workerCount }, worker));
}

export type DriverTransitionOutcome =
  | { mode: "online"; result: DriverRouteTransitionResult }
  | { mode: "queued"; clientOperationId: string };

interface TransitionRpcConfig {
  operationType: DriverOfflineOperationType;
  rpcName:
    | "start_route"
    | "arrive_at_farm"
    | "start_loading"
    | "finish_loading_and_depart"
    | "complete_route"
    | "update_completed_route_actuals";
  routeId: string;
  /** Client-side display metadata only (offline queue UI) - never part of the RPC payload/hash. */
  routeCode: string;
  expectedRouteVersion: number;
  payload: Record<string, unknown>;
  lines?: DriverRouteActualLineInput[];
  /** Only for finish_loading_and_depart/update_completed_route_actuals -
   * used to patch the cached detail's route-level value optimistically. */
  grossWeightKg?: number;
  /** Only for finish_loading_and_depart - Driver-owned destination ETA. */
  estimatedDestinationArrivalDriverAt?: string | null;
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
      grossWeightKg: config.grossWeightKg,
      estimatedDestinationArrivalDriverAt: config.estimatedDestinationArrivalDriverAt,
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

interface FinishLoadingAndDepartPayloadParams {
  requestId: string;
  routeId: string;
  expectedRouteVersion: number;
  lines: DriverRouteActualLineInput[];
  grossWeightKg: number;
  location: DriverLoadLocation;
  estimatedDestinationArrivalDriverAt: string | null;
}

// Kept as a small pure builder so the current explicit-null contract is
// auditable: only this Driver ETA is added; T1 is never part of this RPC.
export function buildFinishLoadingAndDepartPayload({
  requestId,
  routeId,
  expectedRouteVersion,
  lines,
  grossWeightKg,
  location,
  estimatedDestinationArrivalDriverAt,
}: FinishLoadingAndDepartPayloadParams): Record<string, unknown> {
  return {
    request_id: requestId,
    route_id: routeId,
    expected_route_version: expectedRouteVersion,
    gross_weight_kg: grossWeightKg,
    location,
    estimated_destination_arrival_driver_at: estimatedDestinationArrivalDriverAt,
    lines: lines.map((line) => ({
      purchase_order_item_id: normalizeRouteId(line.purchaseOrderItemId),
      actual_crates: line.actualCrates,
      actual_average_weight_kg: line.actualAverageWeightKg,
    })),
  };
}

export async function finishLoadingAndDepart(
  routeId: string,
  expectedRouteVersion: number,
  lines: DriverRouteActualLineInput[],
  routeCode: string,
  grossWeightKg: number,
  location: DriverLoadLocation,
  estimatedDestinationArrivalDriverAt: string | null,
): Promise<DriverTransitionOutcome> {
  const normalizedRouteId = normalizeRouteId(routeId);
  return executeTransition({
    operationType: "finish_loading_and_depart",
    rpcName: "finish_loading_and_depart",
    routeId: normalizedRouteId,
    routeCode,
    expectedRouteVersion,
    lines,
    grossWeightKg,
    estimatedDestinationArrivalDriverAt,
    payload: buildFinishLoadingAndDepartPayload({
      requestId: crypto.randomUUID(),
      routeId: normalizedRouteId,
      expectedRouteVersion,
      grossWeightKg,
      location,
      lines,
      estimatedDestinationArrivalDriverAt,
    }),
  });
}

// Driver-only correction of actual_crates/gross_weight_kg on a Route that
// is already 'completed' (checkpoint DRIVER ROUTE LIFECYCLE SIMPLIFICATION,
// section 8-11/19). Never reopens the lifecycle - status, completed_at and
// every other lifecycle timestamp stay exactly as they are; only the lines
// and gross_weight_kg change.
export async function updateCompletedRouteActuals(
  routeId: string,
  expectedRouteVersion: number,
  lines: DriverRouteActualLineInput[],
  routeCode: string,
  grossWeightKg: number,
): Promise<DriverTransitionOutcome> {
  const normalizedRouteId = normalizeRouteId(routeId);
  return executeTransition({
    operationType: "update_completed_route_actuals",
    rpcName: "update_completed_route_actuals",
    routeId: normalizedRouteId,
    routeCode,
    expectedRouteVersion,
    lines,
    grossWeightKg,
    payload: {
      request_id: crypto.randomUUID(),
      route_id: normalizedRouteId,
      expected_route_version: expectedRouteVersion,
      gross_weight_kg: grossWeightKg,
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
