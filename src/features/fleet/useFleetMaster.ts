import { useCallback, useEffect, useRef, useState } from "react";
import {
  CatalogRepositoryError,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";

interface FleetMasterEntity {
  supabaseId: string;
}

interface UseFleetMasterOptions<
  TItem extends FleetMasterEntity,
  TCreateInput,
  TUpdateInput,
  TStatus,
> {
  isSupabaseAvailable: boolean;
  listItems: () => Promise<TItem[]>;
  createItem: (input: TCreateInput) => Promise<TItem>;
  updateItem: (supabaseId: string, input: TUpdateInput) => Promise<TItem>;
  setItemStatus: (supabaseId: string, status: TStatus) => Promise<TItem>;
  sortItems: (items: TItem[]) => TItem[];
}

export interface UseFleetMasterResult<
  TItem,
  TCreateInput,
  TUpdateInput,
  TStatus,
> {
  items: TItem[];
  isLoading: boolean;
  isMutating: boolean;
  error: CatalogRepositoryError | null;
  syncError: CatalogRepositoryError | null;
  isSupabaseAvailable: boolean;
  refresh: () => Promise<TItem[]>;
  createItem: (input: TCreateInput) => Promise<TItem>;
  updateItem: (supabaseId: string, input: TUpdateInput) => Promise<TItem>;
  setItemStatus: (supabaseId: string, status: TStatus) => Promise<TItem>;
}

interface RefreshOptions {
  clearError?: boolean;
  mutationOperationId?: number;
}

export function useFleetMaster<
  TItem extends FleetMasterEntity,
  TCreateInput,
  TUpdateInput,
  TStatus,
>({
  isSupabaseAvailable,
  listItems,
  createItem: createRemoteItem,
  updateItem: updateRemoteItem,
  setItemStatus: setRemoteItemStatus,
  sortItems,
}: UseFleetMasterOptions<
  TItem,
  TCreateInput,
  TUpdateInput,
  TStatus
>): UseFleetMasterResult<TItem, TCreateInput, TUpdateInput, TStatus> {
  const [items, setItems] = useState<TItem[]>([]);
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

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      latestEntityMutationRef.current.clear();
      entityMutationQueuesRef.current.clear();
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

  const refreshItems = useCallback(
    async ({
      clearError = true,
      mutationOperationId,
    }: RefreshOptions = {}): Promise<TItem[]> => {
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
        const nextItems = await listItems();
        if (
          isMountedRef.current &&
          requestId === latestRefreshRequestRef.current
        ) {
          setItems(sortItems(nextItems));
        }
        return nextItems;
      } catch (caughtError) {
        const nextError = normalizeCatalogRepositoryError(caughtError);
        if (mutationOperationId === undefined) {
          commitError(operationId, nextError);
        } else if (
          isMountedRef.current &&
          requestId === latestRefreshRequestRef.current &&
          latestMutationOperationRef.current <= mutationOperationId
        ) {
          setSyncError(nextError);
        }
        throw nextError;
      } finally {
        pendingRefreshesRef.current -= 1;
        if (isMountedRef.current) {
          setIsLoading(pendingRefreshesRef.current > 0);
        }
      }
    },
    [commitError, isSupabaseAvailable, listItems, sortItems],
  );

  const refresh = useCallback(() => refreshItems(), [refreshItems]);

  useEffect(() => {
    if (isSupabaseAvailable) {
      void refresh().catch(() => undefined);
    }
  }, [isSupabaseAvailable, refresh]);

  const synchronizeAfterMutation = useCallback(
    (mutationOperationId: number) => {
      void refreshItems({
        clearError: false,
        mutationOperationId,
      }).catch(() => undefined);
    },
    [refreshItems],
  );

  const applyConfirmedItem = useCallback(
    (confirmedItem: TItem) => {
      setItems((currentItems) => {
        const existingIndex = currentItems.findIndex(
          (item) => item.supabaseId === confirmedItem.supabaseId,
        );
        if (existingIndex < 0) {
          return sortItems([...currentItems, confirmedItem]);
        }
        return sortItems(
          currentItems.map((item) =>
            item.supabaseId === confirmedItem.supabaseId
              ? confirmedItem
              : item,
          ),
        );
      });
    },
    [sortItems],
  );

  const runMutation = useCallback(
    (
      entityId: string | null,
      mutation: () => Promise<TItem>,
    ): Promise<TItem> => {
      const operationId = ++operationSequenceRef.current;
      latestMutationOperationRef.current = operationId;
      pendingMutationsRef.current += 1;
      if (isMountedRef.current) {
        setIsMutating(true);
        commitError(operationId, null);
        setSyncError(null);
      }

      const executeMutation = async (): Promise<TItem> => {
        if (entityId) {
          latestEntityMutationRef.current.set(entityId, operationId);
        }
        try {
          const confirmedItem = await mutation();
          latestRefreshRequestRef.current += 1;
          const isLatestEntityMutation =
            !entityId ||
            latestEntityMutationRef.current.get(entityId) === operationId;
          if (isMountedRef.current && isLatestEntityMutation) {
            applyConfirmedItem(confirmedItem);
          }
          if (isLatestEntityMutation) {
            synchronizeAfterMutation(operationId);
          }
          return confirmedItem;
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
          latestEntityMutationRef.current.delete(entityId);
        }
      });
    },
    [
      applyConfirmedItem,
      commitError,
      synchronizeAfterMutation,
    ],
  );

  const createItem = useCallback(
    (input: TCreateInput) =>
      runMutation(null, () => createRemoteItem(input)),
    [createRemoteItem, runMutation],
  );

  const updateItem = useCallback(
    (supabaseId: string, input: TUpdateInput) =>
      runMutation(supabaseId, () => updateRemoteItem(supabaseId, input)),
    [runMutation, updateRemoteItem],
  );

  const setItemStatus = useCallback(
    (supabaseId: string, status: TStatus) =>
      runMutation(
        supabaseId,
        () => setRemoteItemStatus(supabaseId, status),
      ),
    [runMutation, setRemoteItemStatus],
  );

  return {
    items,
    isLoading,
    isMutating,
    error,
    syncError,
    isSupabaseAvailable,
    refresh,
    createItem,
    updateItem,
    setItemStatus,
  };
}
