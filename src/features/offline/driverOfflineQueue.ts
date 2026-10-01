import { getDriverOfflineDb } from "./driverOfflineDb";
import type { DriverOfflineOperation, DriverOfflineOperationStatus, NewDriverOfflineOperation } from "./driverOfflineTypes";

// Kept pure so the opaque-RPC-payload invariant can be covered without an
// IndexedDB test harness. The DB stores this record as-is; sync later sends
// operation.payload without rebuilding it.
export function buildQueuedDriverOperation(
  input: NewDriverOfflineOperation,
  now: number,
): Omit<DriverOfflineOperation, "id"> {
  return {
    ...input,
    status: "pending",
    createdAt: now,
    updatedAt: now,
    attemptCount: 0,
    lastAttemptAt: null,
    lastError: null,
  };
}

// Idempotent at the queue level too: re-enqueuing the same
// clientOperationId (e.g. a re-entrant call after a page reload mid-submit)
// is a no-op rather than a duplicate row.
export async function enqueueDriverOperation(input: NewDriverOfflineOperation): Promise<DriverOfflineOperation> {
  const db = await getDriverOfflineDb();
  const existing = await db.getFromIndex("operationQueue", "byClientOperationId", input.clientOperationId);
  if (existing) return existing;
  const now = Date.now();
  const record = buildQueuedDriverOperation(input, now);
  const id = await db.add("operationQueue", record as DriverOfflineOperation);
  return { ...record, id: id as number };
}

export async function listOperationsForDriver(driverProfileId: string): Promise<DriverOfflineOperation[]> {
  const db = await getDriverOfflineDb();
  const all = await db.getAllFromIndex("operationQueue", "byDriverProfileId", driverProfileId);
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export async function updateOperation(
  id: number,
  patch: Partial<Pick<DriverOfflineOperation, "status" | "attemptCount" | "lastAttemptAt" | "lastError">>,
): Promise<void> {
  const db = await getDriverOfflineDb();
  const existing = await db.get("operationQueue", id);
  if (!existing) return;
  await db.put("operationQueue", { ...existing, ...patch, updatedAt: Date.now() });
}

export async function deleteOperation(id: number): Promise<void> {
  const db = await getDriverOfflineDb();
  await db.delete("operationQueue", id);
}

export async function clearOperationsForDriver(driverProfileId: string): Promise<void> {
  const db = await getDriverOfflineDb();
  const tx = db.transaction("operationQueue", "readwrite");
  const index = tx.store.index("byDriverProfileId");
  let cursor = await index.openCursor(driverProfileId);
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }
  await tx.done;
}

export function isSyncableStatus(status: DriverOfflineOperationStatus): boolean {
  return status === "pending" || status === "failed";
}
