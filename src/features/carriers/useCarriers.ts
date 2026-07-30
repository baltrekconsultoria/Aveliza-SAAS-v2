import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CarrierMaster,
  CreateCarrierInput,
  UpdateCarrierInput,
} from "../../types/carriers";
import {
  CatalogRepositoryError,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";
import {
  createCarrier as createRemoteCarrier,
  isCarriersSupabaseMode,
  listCarriers,
  setCarrierActive as setRemoteCarrierActive,
  updateCarrier as updateRemoteCarrier,
} from "./carriersRepository";

export interface UseCarriersResult {
  carriers: CarrierMaster[];
  isLoading: boolean;
  isMutating: boolean;
  error: CatalogRepositoryError | null;
  syncError: CatalogRepositoryError | null;
  isSupabaseAvailable: boolean;
  refresh: () => Promise<CarrierMaster[]>;
  createCarrier: (input: CreateCarrierInput) => Promise<CarrierMaster>;
  updateCarrier: (
    supabaseId: string,
    input: UpdateCarrierInput,
  ) => Promise<CarrierMaster>;
  setCarrierActive: (
    supabaseId: string,
    activo: boolean,
  ) => Promise<CarrierMaster>;
}

interface RefreshOptions {
  clearError?: boolean;
  mutationOperationId?: number;
}

function sortCarriers(items: CarrierMaster[]): CarrierMaster[] {
  return [...items].sort(
    (left, right) =>
      Number(right.activo) - Number(left.activo) ||
      left.nombre.localeCompare(right.nombre) ||
      left.id_transportista.localeCompare(right.id_transportista),
  );
}

export function useCarriers(): UseCarriersResult {
  const [carriers, setCarriers] = useState<CarrierMaster[]>([]);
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
  const isSupabaseAvailable = isCarriersSupabaseMode();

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

  const refreshCarriers = useCallback(
    async ({
      clearError = true,
      mutationOperationId,
    }: RefreshOptions = {}): Promise<CarrierMaster[]> => {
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
        const nextCarriers = await listCarriers();
        if (
          isMountedRef.current &&
          requestId === latestRefreshRequestRef.current
        ) {
          setCarriers(sortCarriers(nextCarriers));
        }
        return nextCarriers;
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

  const refresh = useCallback(() => refreshCarriers(), [refreshCarriers]);

  useEffect(() => {
    if (isSupabaseAvailable) void refresh().catch(() => undefined);
  }, [isSupabaseAvailable, refresh]);

  const synchronizeAfterMutation = useCallback(
    (mutationOperationId: number) => {
      void refreshCarriers({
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
    [refreshCarriers],
  );

  const runMutation = useCallback(
    <T extends CarrierMaster>(
      entityId: string | null,
      mutation: () => Promise<T>,
      applyCarrier: (carrier: T) => void,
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
          const carrier = await mutation();
          latestRefreshRequestRef.current += 1;
          const isLatestEntityMutation =
            !entityId ||
            latestEntityMutationRef.current.get(entityId) === operationId;
          if (isMountedRef.current && isLatestEntityMutation) {
            applyCarrier(carrier);
          }
          if (isLatestEntityMutation) {
            synchronizeAfterMutation(operationId);
          }
          return carrier;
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

  const createCarrier = useCallback(
    (input: CreateCarrierInput) =>
      runMutation(
        null,
        () => createRemoteCarrier(input),
        (carrier) =>
          setCarriers((current) => sortCarriers([...current, carrier])),
      ),
    [runMutation],
  );

  const updateCarrier = useCallback(
    (supabaseId: string, input: UpdateCarrierInput) =>
      runMutation(
        supabaseId,
        () => updateRemoteCarrier(supabaseId, input),
        (carrier) =>
          setCarriers((current) =>
            sortCarriers(
              current.map((item) =>
                item.supabaseId === carrier.supabaseId ? carrier : item,
              ),
            ),
          ),
      ),
    [runMutation],
  );

  const setCarrierActive = useCallback(
    (supabaseId: string, activo: boolean) =>
      runMutation(
        supabaseId,
        () => setRemoteCarrierActive(supabaseId, activo),
        (carrier) =>
          setCarriers((current) =>
            sortCarriers(
              current.map((item) =>
                item.supabaseId === carrier.supabaseId ? carrier : item,
              ),
            ),
          ),
      ),
    [runMutation],
  );

  return {
    carriers,
    isLoading,
    isMutating,
    error,
    syncError,
    isSupabaseAvailable,
    refresh,
    createCarrier,
    updateCarrier,
    setCarrierActive,
  };
}
