import type { Json } from "../../types/database";
import { normalizeDriverRouteRepositoryError, parseDriverRouteTransitionResult } from "../routes/driverRoutesRepositorySupport";
import { deleteOperation, isSyncableStatus, listOperationsForDriver, updateOperation } from "./driverOfflineQueue";
import { isRetriableOfflineError } from "./networkErrorClassifier";
import type { DriverOfflineOperationType } from "./driverOfflineTypes";

const RPC_NAME_BY_OPERATION: Record<
  DriverOfflineOperationType,
  | "start_route"
  | "arrive_at_farm"
  | "start_loading"
  | "finish_loading_and_depart"
  | "complete_route"
  | "update_completed_route_actuals"
> = {
  start_route: "start_route",
  arrive_at_farm: "arrive_at_farm",
  start_loading: "start_loading",
  finish_loading_and_depart: "finish_loading_and_depart",
  complete_route: "complete_route",
  update_completed_route_actuals: "update_completed_route_actuals",
};

const TAB_LOCK_NAME = "aveliza-driver-offline-sync";

export interface DriverOfflineSyncOutcome {
  syncedCount: number;
  failedCount: number;
  remainingCount: number;
  skippedLockHeldElsewhere: boolean;
}

const EMPTY_OUTCOME: DriverOfflineSyncOutcome = {
  syncedCount: 0,
  failedCount: 0,
  remainingCount: 0,
  skippedLockHeldElsewhere: false,
};

let inFlight: Promise<DriverOfflineSyncOutcome> | null = null;

// Section 22/47: called automatically (mount, online event, periodic poll
// while pending items exist) and manually ("Sincronizar ahora"). Never asks
// the Driver for confirmation. A call already in flight in this tab is
// reused rather than started twice; the Web Locks guard (section 50/51)
// covers the cross-tab case with a simple ifAvailable no-op fallback when
// the API doesn't exist.
export async function syncPendingDriverOperations(driverProfileId: string): Promise<DriverOfflineSyncOutcome> {
  if (inFlight) return inFlight;
  inFlight = runWithTabLock(() => processQueue(driverProfileId)).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function runWithTabLock(fn: () => Promise<DriverOfflineSyncOutcome>): Promise<DriverOfflineSyncOutcome> {
  const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  if (!locks) return fn();

  let outcome: DriverOfflineSyncOutcome = { ...EMPTY_OUTCOME, skippedLockHeldElsewhere: true };
  await locks.request(TAB_LOCK_NAME, { ifAvailable: true }, async (lock) => {
    if (!lock) return; // another tab already holds it and is syncing - nothing to do here
    outcome = await fn();
  });
  return outcome;
}

async function processQueue(driverProfileId: string): Promise<DriverOfflineSyncOutcome> {
  const operations = (await listOperationsForDriver(driverProfileId)).filter((operation) => isSyncableStatus(operation.status));
  let syncedCount = 0;
  let failedCount = 0;
  let stoppedForNetwork = false;
  const blockedRouteIds = new Set<string>();

  for (const operation of operations) {
    if (stoppedForNetwork) break;
    // Section 20/21: a permanently failed step blocks every later step for
    // THAT route (order must be preserved), but other Routes proceed - a
    // simple, deterministic global FIFO where same-route ops are always
    // encountered in creation order.
    if (blockedRouteIds.has(operation.routeId)) continue;

    await updateOperation(operation.id, { status: "syncing" });
    try {
      const { supabase } = await import("../../lib/supabase");
      const rpcName = RPC_NAME_BY_OPERATION[operation.operationType];
      const { data, error } = await supabase.rpc(rpcName, { p_payload: operation.payload as Json });
      if (error) throw error;
      parseDriverRouteTransitionResult(data);
      await deleteOperation(operation.id);
      syncedCount += 1;
    } catch (error) {
      if (isRetriableOfflineError(error)) {
        await updateOperation(operation.id, {
          status: "pending",
          attemptCount: operation.attemptCount + 1,
          lastAttemptAt: Date.now(),
          lastError: null,
        });
        stoppedForNetwork = true;
        continue;
      }
      const normalized = normalizeDriverRouteRepositoryError(error);
      await updateOperation(operation.id, {
        status: "failed",
        attemptCount: operation.attemptCount + 1,
        lastAttemptAt: Date.now(),
        lastError: normalized.message,
      });
      failedCount += 1;
      blockedRouteIds.add(operation.routeId);
    }
  }

  const remaining = await listOperationsForDriver(driverProfileId);
  return {
    syncedCount,
    failedCount,
    remainingCount: remaining.filter((operation) => isSyncableStatus(operation.status)).length,
    skippedLockHeldElsewhere: false,
  };
}
