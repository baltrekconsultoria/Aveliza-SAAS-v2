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
  finish_loading_and_depart: "moving",
  complete_route: "completed",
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
      return { loadingCompletedAt: now, departedFarmAt: now };
    case "complete_route":
      return { arrivedDestinationAt: now, completedAt: now };
  }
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
            departedFarmAt: operationType === "finish_loading_and_depart" ? now : item.departedFarmAt,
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
      status: nextStatus,
      version: nextVersion,
      lines: updatedLines,
    };
    await cacheRouteDetail(driverProfileId, routeId, patchedDetail);
  }
}
