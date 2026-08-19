import { useCallback, useEffect, useRef, useState } from "react";
import { listOperationsForDriver } from "./driverOfflineQueue";
import { syncPendingDriverOperations } from "./driverOfflineSync";
import type { DriverOfflineOperation } from "./driverOfflineTypes";
import { useConnectivity } from "./useConnectivity";

// Gentle periodic nudge while pending items exist - not a per-second retry
// storm (section 23). Combined with the immediate triggers below (mount,
// online event, manual button), this is "controlled retry" rather than
// true exponential backoff, kept deliberately simple per the checkpoint's
// own "elegir opción simple compatible" guidance.
const AUTO_SYNC_POLL_MS = 30_000;

export interface UseDriverOfflineSyncResult {
  isOnline: boolean;
  pendingOperations: DriverOfflineOperation[];
  isSyncing: boolean;
  syncNow: () => Promise<void>;
  /** true exactly once, right after a sync clears every pending operation - for a one-shot success toast. */
  justFullySynced: boolean;
  acknowledgeFullySynced: () => void;
}

export function useDriverOfflineSync(driverProfileId: string | null): UseDriverOfflineSyncResult {
  const isOnline = useConnectivity();
  const [pendingOperations, setPendingOperations] = useState<DriverOfflineOperation[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [justFullySynced, setJustFullySynced] = useState(false);
  const hadPendingRef = useRef(false);

  const refreshPending = useCallback(async () => {
    if (!driverProfileId) {
      setPendingOperations([]);
      return;
    }
    setPendingOperations(await listOperationsForDriver(driverProfileId));
  }, [driverProfileId]);

  const syncNow = useCallback(async () => {
    if (!driverProfileId) return;
    setIsSyncing(true);
    try {
      const outcome = await syncPendingDriverOperations(driverProfileId);
      if (hadPendingRef.current && outcome.syncedCount > 0 && outcome.remainingCount === 0 && outcome.failedCount === 0) {
        setJustFullySynced(true);
      }
    } finally {
      setIsSyncing(false);
      await refreshPending();
    }
  }, [driverProfileId, refreshPending]);

  useEffect(() => {
    hadPendingRef.current = pendingOperations.length > 0;
  }, [pendingOperations.length]);

  useEffect(() => {
    void refreshPending();
  }, [refreshPending]);

  // Section 22: run automatically on mount/driver-known.
  useEffect(() => {
    if (!driverProfileId) return;
    void syncNow();
    // Only when the driver identity itself changes - syncNow's own
    // identity changing on every render must not retrigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driverProfileId]);

  // Section 22: run automatically when connectivity returns.
  useEffect(() => {
    if (!driverProfileId) return;
    const handleOnline = () => void syncNow();
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [driverProfileId, syncNow]);

  // Gentle auto-poll only while something is actually pending.
  useEffect(() => {
    if (!driverProfileId || pendingOperations.length === 0) return;
    const interval = window.setInterval(() => void syncNow(), AUTO_SYNC_POLL_MS);
    return () => window.clearInterval(interval);
  }, [driverProfileId, pendingOperations.length, syncNow]);

  return {
    isOnline,
    pendingOperations,
    isSyncing,
    syncNow,
    justFullySynced,
    acknowledgeFullySynced: () => setJustFullySynced(false),
  };
}
