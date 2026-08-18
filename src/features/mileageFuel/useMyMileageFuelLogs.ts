import { useCallback, useEffect, useRef, useState } from "react";
import type { MyMileageLog } from "../../types/mileageFuel";
import { listMyMileageFuelLogs } from "./mileageFuelRepository";
import { MileageFuelRepositoryError, normalizeMileageFuelRepositoryError } from "./mileageFuelRepositorySupport";

export type MyMileageFuelLogsStatus = "idle" | "loading" | "success" | "error";

export interface UseMyMileageFuelLogsResult {
  items: MyMileageLog[];
  status: MyMileageFuelLogsStatus;
  error: MileageFuelRepositoryError | null;
  isLoading: boolean;
  hasLoaded: boolean;
  refresh: () => Promise<void>;
}

export function useMyMileageFuelLogs(enabled: boolean): UseMyMileageFuelLogsResult {
  const [items, setItems] = useState<MyMileageLog[]>([]);
  const [status, setStatus] = useState<MyMileageFuelLogsStatus>("idle");
  const [error, setError] = useState<MileageFuelRepositoryError | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const mountedRef = useRef(false);
  const generationRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    const generation = ++generationRef.current;
    setStatus("loading");
    setError(null);
    try {
      const result = await listMyMileageFuelLogs();
      if (!mountedRef.current || generation !== generationRef.current) return;
      setItems(result);
      setStatus("success");
      setHasLoaded(true);
    } catch (caughtError) {
      if (!mountedRef.current || generation !== generationRef.current) return;
      setError(normalizeMileageFuelRepositoryError(caughtError));
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      generationRef.current += 1;
      setItems([]);
      setStatus("idle");
      setError(null);
      setHasLoaded(false);
      return;
    }
    void refresh();
  }, [enabled, refresh]);

  return {
    items,
    status,
    error,
    isLoading: status === "loading",
    hasLoaded,
    refresh,
  };
}
