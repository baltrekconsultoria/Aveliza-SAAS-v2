import { useCallback, useEffect, useRef, useState } from "react";
import type {
  RouteOperationalListItem,
  RouteOperationalListPagination,
} from "../../types/routesCloud";
import { listRoutesOperational } from "./routesRepository";
import {
  normalizeRouteRepositoryError,
  RouteRepositoryError,
} from "./routesRepositorySupport";

const PAGE_SIZE = 50;

export type RouteListStatus = "idle" | "loading" | "loading_more" | "success" | "error";

export interface RoutesOperationalListFilters {
  purchaseOrderId: string | null;
  status: string | null;
  routeDateFrom: string | null;
  routeDateTo: string | null;
}

export const NO_ROUTE_FILTERS: RoutesOperationalListFilters = {
  purchaseOrderId: null,
  status: null,
  routeDateFrom: null,
  routeDateTo: null,
};

export interface UseRoutesOperationalListResult {
  items: RouteOperationalListItem[];
  pagination: RouteOperationalListPagination | null;
  status: RouteListStatus;
  error: RouteRepositoryError | null;
  isLoading: boolean;
  isLoadingMore: boolean;
  hasLoaded: boolean;
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
}

export function useRoutesOperationalList(
  enabled: boolean,
  filters: RoutesOperationalListFilters = NO_ROUTE_FILTERS,
): UseRoutesOperationalListResult {
  const {
    purchaseOrderId,
    status: statusFilter,
    routeDateFrom,
    routeDateTo,
  } = filters;
  const [items, setItems] = useState<RouteOperationalListItem[]>([]);
  const [pagination, setPagination] =
    useState<RouteOperationalListPagination | null>(null);
  const [status, setStatus] = useState<RouteListStatus>("idle");
  const [error, setError] = useState<RouteRepositoryError | null>(null);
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
      const result = await listRoutesOperational({
        limit: PAGE_SIZE,
        offset: 0,
        purchaseOrderId,
        statuses: statusFilter ? [statusFilter] : null,
        routeDateFrom,
        routeDateTo,
      });
      if (!mountedRef.current || generation !== generationRef.current) return;
      setItems(result.items);
      setPagination(result.pagination);
      setStatus("success");
      setHasLoaded(true);
    } catch (caughtError) {
      if (!mountedRef.current || generation !== generationRef.current) return;
      setError(normalizeRouteRepositoryError(caughtError));
      setStatus("error");
    }
  }, [purchaseOrderId, statusFilter, routeDateFrom, routeDateTo]);

  const loadMore = useCallback(async () => {
    if (!pagination?.hasMore) return;
    const generation = generationRef.current;
    setStatus("loading_more");
    setError(null);
    try {
      const result = await listRoutesOperational({
        limit: PAGE_SIZE,
        offset: pagination.offset + pagination.returned,
        purchaseOrderId,
        statuses: statusFilter ? [statusFilter] : null,
        routeDateFrom,
        routeDateTo,
      });
      if (!mountedRef.current || generation !== generationRef.current) return;
      setItems((current) => [...current, ...result.items]);
      setPagination(result.pagination);
      setStatus("success");
    } catch (caughtError) {
      if (!mountedRef.current || generation !== generationRef.current) return;
      setError(normalizeRouteRepositoryError(caughtError));
      setStatus("error");
    }
  }, [pagination, purchaseOrderId, statusFilter, routeDateFrom, routeDateTo]);

  useEffect(() => {
    if (!enabled) {
      generationRef.current += 1;
      setItems([]);
      setPagination(null);
      setStatus("idle");
      setError(null);
      setHasLoaded(false);
      return;
    }
    void refresh();
    // Re-runs on `enabled` or any filter primitive change; `refresh` always
    // requests offset 0, so a filter change naturally resets pagination.
  }, [enabled, purchaseOrderId, statusFilter, routeDateFrom, routeDateTo]);

  return {
    items,
    pagination,
    status,
    error,
    isLoading: status === "loading",
    isLoadingMore: status === "loading_more",
    hasLoaded,
    refresh,
    loadMore,
  };
}
