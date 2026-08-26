import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CreateOriginInput,
  OriginMaster,
  UpdateOriginInput,
} from "../../types/origins";
import {
  CatalogRepositoryError,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";
import {
  createOrigin as createRemoteOrigin,
  isOriginsSupabaseMode,
  listOrigins,
  setOriginActive as setRemoteOriginActive,
  updateOrigin as updateRemoteOrigin,
} from "./originsRepository";

export interface UseOriginsResult {
  origins: OriginMaster[];
  isLoading: boolean;
  isMutating: boolean;
  error: CatalogRepositoryError | null;
  syncError: CatalogRepositoryError | null;
  isSupabaseAvailable: boolean;
  refresh: () => Promise<OriginMaster[]>;
  createOrigin: (input: CreateOriginInput) => Promise<OriginMaster>;
  updateOrigin: (
    supabaseId: string,
    input: UpdateOriginInput,
  ) => Promise<OriginMaster>;
  setOriginActive: (
    supabaseId: string,
    activo: boolean,
  ) => Promise<OriginMaster>;
}

interface RefreshOptions {
  clearError?: boolean;
  mutationOperationId?: number;
}

function sortOrigins(items: OriginMaster[]): OriginMaster[] {
  return [...items].sort(
    (left, right) =>
      Number(right.activo) - Number(left.activo) ||
      left.nombre.localeCompare(right.nombre) ||
      left.id_origen.localeCompare(right.id_origen),
  );
}

export function useOrigins(): UseOriginsResult {
  const [origins, setOrigins] = useState<OriginMaster[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [error, setError] = useState<CatalogRepositoryError | null>(null);
  const [syncError, setSyncError] =
    useState<CatalogRepositoryError | null>(null);
  const isMountedRef = useRef(true);
  const latestRefreshRequestRef = useRef(0);
  const pendingRefreshesRef = useRef(0);
  const pendingMutationsRef = useRef(0);
  const operationSequenceRef = useRef(0);
  const latestErrorOperationRef = useRef(0);
  const latestMutationOperationRef = useRef(0);
  const latestEntityMutationRef = useRef(new Map<string, number>());
  const entityMutationQueuesRef = useRef(new Map<string, Promise<void>>());
  const isSupabaseAvailable = isOriginsSupabaseMode();

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const commitError = useCallback(
    (operationId: number, nextError: CatalogRepositoryError | null) => {
      if (
        !isMountedRef.current ||
        operationId < latestErrorOperationRef.current
      ) {
        return;
      }
      latestErrorOperationRef.current = operationId;
      setError(nextError);
    },
    [],
  );

  const refreshOrigins = useCallback(
    async ({
      clearError = true,
      mutationOperationId,
    }: RefreshOptions = {}): Promise<OriginMaster[]> => {
      if (!isSupabaseAvailable) return [];

      const operationId = ++operationSequenceRef.current;
      const requestId = ++latestRefreshRequestRef.current;
      pendingRefreshesRef.current += 1;
      if (isMountedRef.current) {
        setIsLoading(true);
        if (clearError) {
          commitError(operationId, null);
          setSyncError(null);
        }
      }

      try {
        const nextOrigins = await listOrigins();
        if (
          isMountedRef.current &&
          requestId === latestRefreshRequestRef.current
        ) {
          setOrigins(sortOrigins(nextOrigins));
        }
        return nextOrigins;
      } catch (caughtError) {
        const nextError = normalizeCatalogRepositoryError(caughtError);
        if (mutationOperationId === undefined) {
          commitError(operationId, nextError);
        }
        throw nextError;
      } finally {
        pendingRefreshesRef.current -= 1;
        if (isMountedRef.current) {
          setIsLoading(pendingRefreshesRef.current > 0);
        }
      }
    },
    [commitError, isSupabaseAvailable],
  );

  const refresh = useCallback(() => refreshOrigins(), [refreshOrigins]);

  useEffect(() => {
    if (isSupabaseAvailable) void refresh().catch(() => undefined);
  }, [isSupabaseAvailable, refresh]);

  const synchronizeAfterMutation = useCallback(
    (mutationOperationId: number) => {
      void refreshOrigins({
        clearError: false,
        mutationOperationId,
      }).catch((caughtError) => {
        if (
          isMountedRef.current &&
          latestMutationOperationRef.current <= mutationOperationId
        ) {
          setSyncError(normalizeCatalogRepositoryError(caughtError));
        }
      });
    },
    [refreshOrigins],
  );

  const runMutation = useCallback(
    <T extends OriginMaster>(
      entityId: string | null,
      mutation: () => Promise<T>,
      applyOrigin: (origin: T) => void,
    ): Promise<T> => {
      const operationId = ++operationSequenceRef.current;
      latestMutationOperationRef.current = operationId;
      pendingMutationsRef.current += 1;
      if (isMountedRef.current) {
        setIsMutating(true);
        commitError(operationId, null);
        setSyncError(null);
      }

      const executeMutation = async (): Promise<T> => {
        if (entityId) {
          latestEntityMutationRef.current.set(entityId, operationId);
        }
        try {
          const origin = await mutation();
          latestRefreshRequestRef.current += 1;
          const isLatestEntityMutation =
            !entityId ||
            latestEntityMutationRef.current.get(entityId) === operationId;
          if (isMountedRef.current && isLatestEntityMutation) {
            applyOrigin(origin);
          }
          if (isLatestEntityMutation) {
            synchronizeAfterMutation(operationId);
          }
          return origin;
        } catch (caughtError) {
          const nextError = normalizeCatalogRepositoryError(caughtError);
          commitError(operationId, nextError);
          throw nextError;
        } finally {
          pendingMutationsRef.current -= 1;
          if (isMountedRef.current) {
            setIsMutating(pendingMutationsRef.current > 0);
          }
        }
      };

      if (!entityId) {
        return executeMutation();
      }

      const previousMutation =
        entityMutationQueuesRef.current.get(entityId) ?? Promise.resolve();
      const currentMutation = previousMutation.then(executeMutation);
      const queueTail = currentMutation.then(
        () => undefined,
        () => undefined,
      );
      entityMutationQueuesRef.current.set(entityId, queueTail);

      return currentMutation.finally(() => {
        if (entityMutationQueuesRef.current.get(entityId) === queueTail) {
          entityMutationQueuesRef.current.delete(entityId);
        }
      });
    },
    [commitError, synchronizeAfterMutation],
  );

  const createOrigin = useCallback(
    (input: CreateOriginInput) =>
      runMutation(
        null,
        () => createRemoteOrigin(input),
        (origin) =>
          setOrigins((current) => sortOrigins([...current, origin])),
      ),
    [runMutation],
  );

  const updateOrigin = useCallback(
    (supabaseId: string, input: UpdateOriginInput) =>
      runMutation(
        supabaseId,
        () => updateRemoteOrigin(supabaseId, input),
        (origin) =>
          setOrigins((current) =>
            sortOrigins(
              current.map((item) =>
                item.supabaseId === origin.supabaseId ? origin : item,
              ),
            ),
          ),
      ),
    [runMutation],
  );

  const setOriginActive = useCallback(
    (supabaseId: string, activo: boolean) =>
      runMutation(
        supabaseId,
        () => setRemoteOriginActive(supabaseId, activo),
        (origin) =>
          setOrigins((current) =>
            sortOrigins(
              current.map((item) =>
                item.supabaseId === origin.supabaseId ? origin : item,
              ),
            ),
          ),
      ),
    [runMutation],
  );

  return {
    origins,
    isLoading,
    isMutating,
    error,
    syncError,
    isSupabaseAvailable,
    refresh,
    createOrigin,
    updateOrigin,
    setOriginActive,
  };
}
