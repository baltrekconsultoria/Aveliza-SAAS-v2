import { useCallback, useEffect, useRef, useState } from "react";
import type { DriverRouteSummary } from "../../types/driverRoutesCloud";
import { listMyRoutes } from "./driverRoutesRepository";
import {
  DriverRouteRepositoryError,
  normalizeDriverRouteRepositoryError,
} from "./driverRoutesRepositorySupport";

export type MyRoutesStatus = "idle" | "loading" | "success" | "error";

export interface UseMyRoutesResult {
  items: DriverRouteSummary[];
  status: MyRoutesStatus;
  error: DriverRouteRepositoryError | null;
  isLoading: boolean;
  hasLoaded: boolean;
  isFromCache: boolean;
  cachedAt: number | null;
  refresh: () => Promise<void>;
}

export function useMyRoutes(enabled: boolean): UseMyRoutesResult {
  const [items, setItems] = useState<DriverRouteSummary[]>([]);
  const [status, setStatus] = useState<MyRoutesStatus>("idle");
  const [error, setError] = useState<DriverRouteRepositoryError | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isFromCache, setIsFromCache] = useState(false);
  const [cachedAt, setCachedAt] = useState<number | null>(null);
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
      const result = await listMyRoutes();
      if (!mountedRef.current || generation !== generationRef.current) return;
      setItems(result.items);
      setIsFromCache(result.isFromCache);
      setCachedAt(result.cachedAt);
      setStatus("success");
      setHasLoaded(true);
    } catch (caughtError) {
      if (!mountedRef.current || generation !== generationRef.current) return;
      setError(normalizeDriverRouteRepositoryError(caughtError));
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
      setIsFromCache(false);
      setCachedAt(null);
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
    isFromCache,
    cachedAt,
    refresh,
  };
}
