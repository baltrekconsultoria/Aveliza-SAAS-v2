import { useCallback, useEffect, useRef, useState } from "react";
import type { AppRole } from "../../types";
import { loadDashboardSnapshot, type DashboardSnapshot } from "./dashboardRepository";

export type DashboardDataStatus = "idle" | "loading" | "success" | "error";

export interface UseDashboardDataResult {
  data: DashboardSnapshot | null;
  status: DashboardDataStatus;
  error: string | null;
  /** True only for the very first load (no data on screen yet) - drives a full-page loader. */
  isLoading: boolean;
  /** True for a refresh after data is already showing - drives a discreet spinner, never unmounts the page. */
  isRefreshing: boolean;
  hasLoaded: boolean;
  refresh: () => Promise<void>;
}

export function useDashboardData(enabled: boolean, role: AppRole | null | undefined): UseDashboardDataResult {
  const [data, setData] = useState<DashboardSnapshot | null>(null);
  const [status, setStatus] = useState<DashboardDataStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const mountedRef = useRef(false);
  const generationRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!role) return;
    const generation = ++generationRef.current;
    const isFirstLoad = generationRef.current === 1 || status !== "success";
    if (isFirstLoad) setStatus("loading");
    else setIsRefreshing(true);
    setError(null);
    try {
      const snapshot = await loadDashboardSnapshot(role);
      if (!mountedRef.current || generation !== generationRef.current) return;
      setData(snapshot);
      setStatus("success");
      setHasLoaded(true);
    } catch (caughtError) {
      if (!mountedRef.current || generation !== generationRef.current) return;
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "No fue posible cargar el Panel de Control.",
      );
      setStatus("error");
    } finally {
      if (mountedRef.current && generation === generationRef.current) setIsRefreshing(false);
    }
  }, [role, status]);

  useEffect(() => {
    if (!enabled || !role) {
      generationRef.current += 1;
      setData(null);
      setStatus("idle");
      setError(null);
      setHasLoaded(false);
      setIsRefreshing(false);
      return;
    }
    void refresh();
    // Only when enabled/role actually change - refresh's own identity
    // changing on every render must not retrigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, role]);

  return {
    data,
    status,
    error,
    isLoading: status === "loading",
    isRefreshing,
    hasLoaded,
    refresh,
  };
}
