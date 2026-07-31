import { useCallback, useEffect, useRef, useState } from "react";
import type {
  OperationalPurchaseOrder,
  UpdatePurchaseOrderLogisticsInput,
} from "../../types/purchaseOrdersCloud";
import type { PurchaseOrderRepositoryError } from "./purchaseOrderRepositorySupport";
import {
  mergePurchaseOrderListWithConfirmedEntities,
  normalizePurchaseOrderHookError,
  type PurchaseOrderHookOptions,
  purchaseOrderHookUnavailableError,
  type PurchaseOrderLoadStatus,
  type PurchaseOrderMutationStatus,
  purchaseOrderMutationBusyError,
  replacePurchaseOrderById,
  type SequencedPurchaseOrder,
} from "./purchaseOrderHookSupport";
import {
  getOperationalPurchaseOrder,
  listOperationalPurchaseOrders,
  updatePurchaseOrderLogistics,
} from "./purchaseOrdersRepository";

export interface UseOperationalPurchaseOrdersResult {
  orders: OperationalPurchaseOrder[];
  status: PurchaseOrderLoadStatus;
  error: PurchaseOrderRepositoryError | null;
  isLoading: boolean;
  hasLoaded: boolean;
  refresh: () => Promise<OperationalPurchaseOrder[]>;
  getById: (purchaseOrderId: string) => Promise<OperationalPurchaseOrder>;
  mutationStatus: PurchaseOrderMutationStatus;
  mutationError: PurchaseOrderRepositoryError | null;
  isMutating: boolean;
  clearMutationError: () => void;
  updateLogistics: (
    input: UpdatePurchaseOrderLogisticsInput,
  ) => Promise<OperationalPurchaseOrder>;
}

interface ActiveListRequest {
  generation: number;
  lifecycleEpoch: number;
  startSequence: number;
}

interface DetailBarrier {
  detailSequence: number;
  barrierSequence: number;
}

export function useOperationalPurchaseOrders(
  { enabled = true }: PurchaseOrderHookOptions = {},
): UseOperationalPurchaseOrdersResult {
  const [orders, setOrders] = useState<OperationalPurchaseOrder[]>([]);
  const [status, setStatus] = useState<PurchaseOrderLoadStatus>("idle");
  const [error, setError] = useState<PurchaseOrderRepositoryError | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [mutationStatus, setMutationStatus] =
    useState<PurchaseOrderMutationStatus>("idle");
  const [mutationError, setMutationError] =
    useState<PurchaseOrderRepositoryError | null>(null);
  const mountedRef = useRef(false);
  const enabledRef = useRef(enabled);
  const ordersRef = useRef<OperationalPurchaseOrder[]>([]);
  const listGenerationRef = useRef(0);
  const detailGenerationByIdRef = useRef(new Map<string, number>());
  const detailBarrierByIdRef = useRef(new Map<string, DetailBarrier>());
  const lifecycleEpochRef = useRef(0);
  const operationSequenceRef = useRef(0);
  const latestAppliedListStartSequenceRef = useRef(0);
  const activeListRef = useRef<ActiveListRequest | null>(null);
  const activeListOverlaysRef = useRef(
    new Map<
      string,
      SequencedPurchaseOrder<OperationalPurchaseOrder>
    >(),
  );
  const previousEnabledRef = useRef<boolean | null>(null);
  const activeMutationRef =
    useRef<Promise<OperationalPurchaseOrder> | null>(null);

  enabledRef.current = enabled;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const commitOrders = useCallback((nextOrders: OperationalPurchaseOrder[]) => {
    ordersRef.current = nextOrders;
    setOrders(nextOrders);
  }, []);

  const refresh = useCallback(async (): Promise<
    OperationalPurchaseOrder[]
  > => {
    if (!enabledRef.current) return ordersRef.current;

    const listGeneration = ++listGenerationRef.current;
    const lifecycleEpoch = lifecycleEpochRef.current;
    const listStartSequence = ++operationSequenceRef.current;
    const activeList = {
      generation: listGeneration,
      lifecycleEpoch,
      startSequence: listStartSequence,
    };
    activeListOverlaysRef.current.clear();
    activeListRef.current = activeList;
    if (mountedRef.current) {
      setStatus("loading");
      setError(null);
    }

    try {
      const confirmedOrders = await listOperationalPurchaseOrders();
      const currentActiveList = activeListRef.current;
      if (
        mountedRef.current &&
        enabledRef.current &&
        lifecycleEpoch === lifecycleEpochRef.current &&
        listGeneration === listGenerationRef.current &&
        currentActiveList?.generation === listGeneration &&
        currentActiveList.lifecycleEpoch === lifecycleEpoch &&
        currentActiveList.startSequence === listStartSequence
      ) {
        const mergedOrders = mergePurchaseOrderListWithConfirmedEntities(
          confirmedOrders,
          listStartSequence,
          listGeneration,
          activeListOverlaysRef.current,
        );
        commitOrders(mergedOrders);
        latestAppliedListStartSequenceRef.current = listStartSequence;
        setHasLoaded(true);
        setStatus("success");
        activeListOverlaysRef.current.clear();
        activeListRef.current = null;
        return mergedOrders;
      }
      if (
        currentActiveList?.generation === listGeneration &&
        currentActiveList.lifecycleEpoch === lifecycleEpoch &&
        currentActiveList.startSequence === listStartSequence
      ) {
        activeListOverlaysRef.current.clear();
        activeListRef.current = null;
      }
      return confirmedOrders;
    } catch (caughtError) {
      const nextError = normalizePurchaseOrderHookError(caughtError);
      const currentActiveList = activeListRef.current;
      if (
        mountedRef.current &&
        enabledRef.current &&
        lifecycleEpoch === lifecycleEpochRef.current &&
        listGeneration === listGenerationRef.current &&
        currentActiveList?.generation === listGeneration &&
        currentActiveList.lifecycleEpoch === lifecycleEpoch &&
        currentActiveList.startSequence === listStartSequence
      ) {
        setError(nextError);
        setStatus("error");
      }
      if (
        currentActiveList?.generation === listGeneration &&
        currentActiveList.lifecycleEpoch === lifecycleEpoch &&
        currentActiveList.startSequence === listStartSequence
      ) {
        activeListOverlaysRef.current.clear();
        activeListRef.current = null;
      }
      throw nextError;
    }
  }, [commitOrders]);

  const getById = useCallback(async (
    purchaseOrderId: string,
  ): Promise<OperationalPurchaseOrder> => {
    if (!enabledRef.current) {
      throw purchaseOrderHookUnavailableError();
    }

    const detailKey = purchaseOrderId.trim().toLowerCase();
    const lifecycleEpoch = lifecycleEpochRef.current;
    const detailStartSequence = ++operationSequenceRef.current;
    detailGenerationByIdRef.current.set(detailKey, detailStartSequence);
    detailBarrierByIdRef.current.delete(detailKey);

    try {
      const confirmedOrder = await getOperationalPurchaseOrder(
        purchaseOrderId,
      );
      const detailBarrier = detailBarrierByIdRef.current.get(detailKey);
      if (
        mountedRef.current &&
        enabledRef.current &&
        lifecycleEpoch === lifecycleEpochRef.current &&
        detailGenerationByIdRef.current.get(detailKey) ===
          detailStartSequence &&
        detailStartSequence >
          latestAppliedListStartSequenceRef.current &&
        (
          !detailBarrier ||
          detailBarrier.detailSequence !== detailStartSequence ||
          detailStartSequence > detailBarrier.barrierSequence
        )
      ) {
        const currentActiveList = activeListRef.current;
        if (
          currentActiveList &&
          currentActiveList.lifecycleEpoch === lifecycleEpoch &&
          detailStartSequence > currentActiveList.startSequence
        ) {
          activeListOverlaysRef.current.set(confirmedOrder.supabaseId, {
            order: confirmedOrder,
            sequence: detailStartSequence,
            listGeneration: currentActiveList.generation,
          });
        }
        setOrders((currentOrders) => {
          const nextOrders = replacePurchaseOrderById(
            currentOrders,
            confirmedOrder,
          );
          ordersRef.current = nextOrders;
          return nextOrders;
        });
      }
      return confirmedOrder;
    } catch (caughtError) {
      const nextError = normalizePurchaseOrderHookError(caughtError);
      throw nextError;
    } finally {
      if (
        detailGenerationByIdRef.current.get(detailKey) ===
        detailStartSequence
      ) {
        detailGenerationByIdRef.current.delete(detailKey);
      }
      if (
        detailBarrierByIdRef.current.get(detailKey)?.detailSequence ===
        detailStartSequence
      ) {
        detailBarrierByIdRef.current.delete(detailKey);
      }
    }
  }, []);

  useEffect(() => {
    if (previousEnabledRef.current === enabled) return;
    previousEnabledRef.current = enabled;
    lifecycleEpochRef.current += 1;
    detailGenerationByIdRef.current.clear();
    detailBarrierByIdRef.current.clear();
    activeListOverlaysRef.current.clear();
    activeListRef.current = null;
    if (!enabled) {
      setStatus("idle");
      setError(null);
      return;
    }
    void refresh().catch(() => undefined);
  }, [enabled, refresh]);

  const clearMutationError = useCallback(() => {
    if (!mountedRef.current) return;
    setMutationError(null);
    setMutationStatus((currentStatus) =>
      currentStatus === "error" ? "idle" : currentStatus
    );
  }, []);

  const updateLogistics = useCallback((
    input: UpdatePurchaseOrderLogisticsInput,
  ): Promise<OperationalPurchaseOrder> => {
    if (!enabledRef.current) {
      const nextError = purchaseOrderHookUnavailableError();
      if (mountedRef.current) {
        setMutationError(nextError);
        setMutationStatus("error");
      }
      return Promise.reject(nextError);
    }
    if (activeMutationRef.current) {
      return Promise.reject(purchaseOrderMutationBusyError());
    }

    if (mountedRef.current) {
      setMutationError(null);
      setMutationStatus("loading");
    }

    const operationPromise = (async (): Promise<
      OperationalPurchaseOrder
    > => {
      try {
        const confirmedOrder = await updatePurchaseOrderLogistics(input);
        const confirmationSequence = ++operationSequenceRef.current;
        const detailKey = confirmedOrder.supabaseId.trim().toLowerCase();
        const pendingDetailSequence =
          detailGenerationByIdRef.current.get(detailKey);
        if (
          pendingDetailSequence !== undefined &&
          pendingDetailSequence < confirmationSequence
        ) {
          detailBarrierByIdRef.current.set(detailKey, {
            detailSequence: pendingDetailSequence,
            barrierSequence: confirmationSequence,
          });
        }
        const currentActiveList = activeListRef.current;
        if (
          currentActiveList &&
          currentActiveList.lifecycleEpoch === lifecycleEpochRef.current &&
          confirmationSequence > currentActiveList.startSequence
        ) {
          activeListOverlaysRef.current.set(confirmedOrder.supabaseId, {
            order: confirmedOrder,
            sequence: confirmationSequence,
            listGeneration: currentActiveList.generation,
          });
        }
        if (mountedRef.current) {
          setOrders((currentOrders) => {
            const nextOrders = replacePurchaseOrderById(
              currentOrders,
              confirmedOrder,
            );
            ordersRef.current = nextOrders;
            return nextOrders;
          });
          setMutationStatus("success");
        }
        return confirmedOrder;
      } catch (caughtError) {
        const nextError = normalizePurchaseOrderHookError(caughtError);
        if (mountedRef.current) {
          setMutationError(nextError);
          setMutationStatus("error");
        }
        throw nextError;
      } finally {
        activeMutationRef.current = null;
      }
    })();

    activeMutationRef.current = operationPromise;
    return operationPromise;
  }, []);

  return {
    orders,
    status,
    error,
    isLoading: status === "loading",
    hasLoaded,
    refresh,
    getById,
    mutationStatus,
    mutationError,
    isMutating: mutationStatus === "loading",
    clearMutationError,
    updateLogistics,
  };
}
