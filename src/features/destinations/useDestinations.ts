import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CreateDestinationInput,
  DestinationMaster,
  UpdateDestinationInput,
} from "../../types/destinations";
import {
  CatalogRepositoryError,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";
import {
  createDestination as createRemoteDestination,
  isDestinationsSupabaseMode,
  listDestinations,
  setDestinationActive as setRemoteDestinationActive,
  updateDestination as updateRemoteDestination,
} from "./destinationsRepository";

export interface UseDestinationsResult {
  destinations: DestinationMaster[];
  isLoading: boolean;
  isMutating: boolean;
  error: CatalogRepositoryError | null;
  syncError: CatalogRepositoryError | null;
  isSupabaseAvailable: boolean;
  refresh: () => Promise<DestinationMaster[]>;
  createDestination: (input: CreateDestinationInput) => Promise<DestinationMaster>;
  updateDestination: (
    supabaseId: string,
    input: UpdateDestinationInput,
  ) => Promise<DestinationMaster>;
  setDestinationActive: (
    supabaseId: string,
    activo: boolean,
  ) => Promise<DestinationMaster>;
}

interface RefreshOptions {
  clearError?: boolean;
  mutationOperationId?: number;
}

function sortDestinations(items: DestinationMaster[]): DestinationMaster[] {
  return [...items].sort(
    (left, right) =>
      Number(right.activo) - Number(left.activo) ||
      left.nombre.localeCompare(right.nombre) ||
      left.id_destino.localeCompare(right.id_destino),
  );
}

export function useDestinations(): UseDestinationsResult {
  const [destinations, setDestinations] = useState<DestinationMaster[]>([]);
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
  const isSupabaseAvailable = isDestinationsSupabaseMode();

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

  const refreshDestinations = useCallback(
    async ({
      clearError = true,
      mutationOperationId,
    }: RefreshOptions = {}): Promise<DestinationMaster[]> => {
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
        const nextDestinations = await listDestinations();
        if (
          isMountedRef.current &&
          requestId === latestRefreshRequestRef.current
        ) {
          setDestinations(sortDestinations(nextDestinations));
        }
        return nextDestinations;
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

  const refresh = useCallback(
    () => refreshDestinations(),
    [refreshDestinations],
  );

  useEffect(() => {
    if (isSupabaseAvailable) void refresh().catch(() => undefined);
  }, [isSupabaseAvailable, refresh]);

  const synchronizeAfterMutation = useCallback(
    (mutationOperationId: number) => {
      void refreshDestinations({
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
    [refreshDestinations],
  );

  const runMutation = useCallback(
    <T extends DestinationMaster>(
      entityId: string | null,
      mutation: () => Promise<T>,
      applyDestination: (destination: T) => void,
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
          const destination = await mutation();
          latestRefreshRequestRef.current += 1;
          const isLatestEntityMutation =
            !entityId ||
            latestEntityMutationRef.current.get(entityId) === operationId;
          if (isMountedRef.current && isLatestEntityMutation) {
            applyDestination(destination);
          }
          if (isLatestEntityMutation) {
            synchronizeAfterMutation(operationId);
          }
          return destination;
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

  const createDestination = useCallback(
    (input: CreateDestinationInput) =>
      runMutation(
        null,
        () => createRemoteDestination(input),
        (destination) =>
          setDestinations((current) => sortDestinations([...current, destination])),
      ),
    [runMutation],
  );

  const updateDestination = useCallback(
    (supabaseId: string, input: UpdateDestinationInput) =>
      runMutation(
        supabaseId,
        () => updateRemoteDestination(supabaseId, input),
        (destination) =>
          setDestinations((current) =>
            sortDestinations(
              current.map((item) =>
                item.supabaseId === destination.supabaseId ? destination : item,
              ),
            ),
          ),
      ),
    [runMutation],
  );

  const setDestinationActive = useCallback(
    (supabaseId: string, activo: boolean) =>
      runMutation(
        supabaseId,
        () => setRemoteDestinationActive(supabaseId, activo),
        (destination) =>
          setDestinations((current) =>
            sortDestinations(
              current.map((item) =>
                item.supabaseId === destination.supabaseId ? destination : item,
              ),
            ),
          ),
      ),
    [runMutation],
  );

  return {
    destinations,
    isLoading,
    isMutating,
    error,
    syncError,
    isSupabaseAvailable,
    refresh,
    createDestination,
    updateDestination,
    setDestinationActive,
  };
}
