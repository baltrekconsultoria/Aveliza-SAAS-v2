import type { DriverRouteActualLineInput, DriverRouteSummary, DriverRouteStatus } from "../../types/driverRoutesCloud";
import { getDriverOfflineDb, routeDetailCacheKey, type CachedDriverRouteDetail, type CachedRouteDetailSnapshot, type CachedRouteListSnapshot } from "./driverOfflineDb";
import type { DriverOfflineOperationType } from "./driverOfflineTypes";

export async function cacheRouteList(driverProfileId: string, items: DriverRouteSummary[]): Promise<void> {
  const db = await getDriverOfflineDb();
  await db.put("routeListSnapshots", { driverProfileId, items, cachedAt: Date.now() });
}

export async function getCachedRouteList(driverProfileId: string): Promise<CachedRouteListSnapshot | null> {
  const db = await getDriverOfflineDb();
  return (await db.get("routeListSnapshots", driverProfileId)) ?? null;
}

export async function cacheRouteDetail(driverProfileId: string, routeId: string, detail: CachedDriverRouteDetail): Promise<void> {
  const db = await getDriverOfflineDb();
  await db.put("routeDetailSnapshots", {
    key: routeDetailCacheKey(driverProfileId, routeId),
    driverProfileId,
    routeId,
    detail,
    cachedAt: Date.now(),
  });
}

export async function getCachedRouteDetail(driverProfileId: string, routeId: string): Promise<CachedRouteDetailSnapshot | null> {
  const db = await getDriverOfflineDb();
  return (await db.get("routeDetailSnapshots", routeDetailCacheKey(driverProfileId, routeId))) ?? null;
}

export async function clearRouteCacheForDriver(driverProfileId: string): Promise<void> {
  const db = await getDriverOfflineDb();
  await db.delete("routeListSnapshots", driverProfileId);
  const tx = db.transaction("routeDetailSnapshots", "readwrite");
  const index = tx.store.index("byDriverProfileId");
  let cursor = await index.openCursor(driverProfileId);
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }
  await tx.done;
}

// Mirrors exactly what each RPC does to routes.status/timestamps (see
// 20260813154955_driver_route_lifecycle.sql) so the locally-cached snapshot
// reflects reality until the real sync response (or a later refetch)
// replaces it - never a source of truth on its own.
const OPTIMISTIC_STATUS: Record<DriverOfflineOperationType, DriverRouteStatus> = {
  start_route: "moving",
  arrive_at_farm: "at_farm",
  start_loading: "loading",
  // Simplified flow: finalizing the load completes the Route directly, no
  // more intermediate "moving(to_destination)" step (checkpoint DRIVER
  // ROUTE LIFECYCLE SIMPLIFICATION, section 4).
  finish_loading_and_depart: "completed",
  complete_route: "completed",
  update_completed_route_actuals: "completed",
};

function nowIso(): string {
  return new Date().toISOString();
}

function detailTimestampPatch(operationType: DriverOfflineOperationType, now: string): Partial<CachedDriverRouteDetail> {
  switch (operationType) {
    case "start_route":
      return { departedOriginAt: now };
    case "arrive_at_farm":
      return { arrivedFarmAt: now };
    case "start_loading":
      return { loadingStartedAt: now };
    case "finish_loading_and_depart":
      // Never fabricate departedFarmAt/arrivedDestinationAt - the new flow
      // skips those steps entirely (section 6).
      return { loadingCompletedAt: now, completedAt: now };
    case "complete_route":
      return { arrivedDestinationAt: now, completedAt: now };
    case "update_completed_route_actuals":
      // Route stays completed; only the lines below change (section 10).
      return {};
  }
}

export function optimisticDriverDestinationEtaPatch(
  operationType: DriverOfflineOperationType,
  estimatedDestinationArrivalDriverAt: string | null | undefined,
  estimatedDestinationArrivalT1At: string | null,
): Partial<Pick<CachedDriverRouteDetail, "estimatedDestinationArrivalDriverAt" | "estimatedDestinationArrivalEffectiveAt">> {
  if (operationType !== "finish_loading_and_depart" || estimatedDestinationArrivalDriverAt === undefined) {
    return {};
  }
  return {
    estimatedDestinationArrivalDriverAt,
    estimatedDestinationArrivalEffectiveAt:
      estimatedDestinationArrivalDriverAt ?? estimatedDestinationArrivalT1At,
  };
}

// Applies the same optimistic patch to both the list snapshot (if the Route
// is present there) and the detail snapshot (if cached), so Mi Carga and
// the Route detail modal agree while an operation is still pending sync.
export async function applyOptimisticTransition(
  driverProfileId: string,
  routeId: string,
  operationType: DriverOfflineOperationType,
  nextVersion: number,
  lines?: DriverRouteActualLineInput[],
  grossWeightKg?: number,
  estimatedDestinationArrivalDriverAt?: string | null,
): Promise<void> {
  const now = nowIso();
  const nextStatus = OPTIMISTIC_STATUS[operationType];

  const list = await getCachedRouteList(driverProfileId);
  if (list) {
    const items = list.items.map((item) =>
      item.supabaseId === routeId
        ? {
            ...item,
            status: nextStatus,
            version: nextVersion,
          }
        : item,
    );
    await cacheRouteList(driverProfileId, items);
  }

  const detailSnapshot = await getCachedRouteDetail(driverProfileId, routeId);
  if (detailSnapshot) {
    const updatedLines = lines
      ? detailSnapshot.detail.lines.map((line) => {
          const match = lines.find((entry) => entry.purchaseOrderItemId === line.purchaseOrderItemId);
          return match
            ? { ...line, actualCrates: match.actualCrates, actualAverageWeightKg: match.actualAverageWeightKg }
            : line;
        })
      : detailSnapshot.detail.lines;

    const patchedDetail: CachedDriverRouteDetail = {
      ...detailSnapshot.detail,
      ...detailTimestampPatch(operationType, now),
      ...optimisticDriverDestinationEtaPatch(
        operationType,
        estimatedDestinationArrivalDriverAt,
        detailSnapshot.detail.estimatedDestinationArrivalT1At,
      ),
      status: nextStatus,
      version: nextVersion,
      lines: updatedLines,
      grossWeightKg: grossWeightKg ?? detailSnapshot.detail.grossWeightKg,
    };
    await cacheRouteDetail(driverProfileId, routeId, patchedDetail);
  }
}
