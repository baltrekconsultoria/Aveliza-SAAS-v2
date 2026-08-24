import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CreateDriverFleetAssignmentInput,
  DriverFleetAssignment,
  EndDriverFleetAssignmentInput,
  ReactivateDriverFleetAssignmentInput,
  ReactivateDriverFleetAssignmentResult,
} from "../../types/fleetCloud";
import {
  CatalogRepositoryError,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";
import {
  createDriverFleetAssignment,
  endDriverFleetAssignment,
  isDriverFleetAssignmentsSupabaseMode,
  listDriverFleetAssignments,
  reactivateDriverFleetAssignment,
} from "./driverFleetAssignmentsRepository";

export interface UseDriverFleetAssignmentsResult {
  assignments: DriverFleetAssignment[];
  isLoading: boolean;
  isMutating: boolean;
  error: CatalogRepositoryError | null;
  hasLoaded: boolean;
  isSupabaseAvailable: boolean;
  refresh: () => Promise<void>;
  create: (
    input: CreateDriverFleetAssignmentInput,
  ) => Promise<DriverFleetAssignment>;
  end: (
    supabaseId: string,
    input: EndDriverFleetAssignmentInput,
  ) => Promise<DriverFleetAssignment>;
  reactivate: (
    input: ReactivateDriverFleetAssignmentInput,
  ) => Promise<ReactivateDriverFleetAssignmentResult>;
}

export function useDriverFleetAssignments(): UseDriverFleetAssignmentsResult {
  const isSupabaseAvailable = isDriverFleetAssignmentsSupabaseMode();
  const [assignments, setAssignments] = useState<DriverFleetAssignment[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [error, setError] = useState<CatalogRepositoryError | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const mountedRef = useRef(true);
  const latestRequestRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!isSupabaseAvailable) return;
    const requestId = ++latestRequestRef.current;
    if (mountedRef.current) {
      setIsLoading(true);
      setError(null);
    }
    try {
      const items = await listDriverFleetAssignments();
      if (mountedRef.current && requestId === latestRequestRef.current) {
        setAssignments(items);
        setHasLoaded(true);
      }
    } catch (caughtError) {
      const normalized = normalizeCatalogRepositoryError(caughtError);
      if (mountedRef.current && requestId === latestRequestRef.current) {
        setError(normalized);
      }
      throw normalized;
    } finally {
      if (mountedRef.current && requestId === latestRequestRef.current) {
        setIsLoading(false);
      }
    }
  }, [isSupabaseAvailable]);

  useEffect(() => {
    if (isSupabaseAvailable) {
      void refresh().catch(() => undefined);
    }
  }, [isSupabaseAvailable, refresh]);

  const create = useCallback(
    async (
      input: CreateDriverFleetAssignmentInput,
    ): Promise<DriverFleetAssignment> => {
      if (mountedRef.current) setIsMutating(true);
      try {
        const created = await createDriverFleetAssignment(input);
        await refresh();
        return created;
      } finally {
        if (mountedRef.current) setIsMutating(false);
      }
    },
    [refresh],
  );

  const end = useCallback(
    async (
      supabaseId: string,
      input: EndDriverFleetAssignmentInput,
    ): Promise<DriverFleetAssignment> => {
      if (mountedRef.current) setIsMutating(true);
      try {
        const updated = await endDriverFleetAssignment(supabaseId, input);
        await refresh();
        return updated;
      } finally {
        if (mountedRef.current) setIsMutating(false);
      }
    },
    [refresh],
  );

  const reactivate = useCallback(
    async (
      input: ReactivateDriverFleetAssignmentInput,
    ): Promise<ReactivateDriverFleetAssignmentResult> => {
      if (mountedRef.current) setIsMutating(true);
      try {
        const result = await reactivateDriverFleetAssignment(input);
        if (result.status === "ok") {
          await refresh();
        }
        return result;
      } finally {
        if (mountedRef.current) setIsMutating(false);
      }
    },
    [refresh],
  );

  return {
    assignments,
    isLoading,
    isMutating,
    error,
    hasLoaded,
    isSupabaseAvailable,
    refresh,
    create,
    end,
    reactivate,
  };
}
