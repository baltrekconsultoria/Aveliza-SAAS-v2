import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CommercialPurchaseOrder,
  AssignPurchaseOrderPurchasingCompanyInput,
  CreatePurchaseOrderCommercialInput,
  PurchaseOrderLatestSupplierProductPrice,
  UpdatePurchaseOrderCommercialInput,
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
  createCommercialPurchaseOrder,
  assignPurchaseOrderPurchasingCompany,
  getCommercialPurchaseOrder,
  getLatestSupplierProductPrice,
  listCommercialPurchaseOrders,
  updateCommercialPurchaseOrder,
} from "./purchaseOrdersRepository";

export interface UseCommercialPurchaseOrdersResult {
  orders: CommercialPurchaseOrder[];
  status: PurchaseOrderLoadStatus;
  error: PurchaseOrderRepositoryError | null;
  isLoading: boolean;
  hasLoaded: boolean;
  refresh: () => Promise<CommercialPurchaseOrder[]>;
  getById: (purchaseOrderId: string) => Promise<CommercialPurchaseOrder>;
  mutationStatus: PurchaseOrderMutationStatus;
  mutationError: PurchaseOrderRepositoryError | null;
  isMutating: boolean;
  clearMutationError: () => void;
  createPurchaseOrder: (
    input: CreatePurchaseOrderCommercialInput,
  ) => Promise<CommercialPurchaseOrder>;
  updatePurchaseOrder: (
    input: UpdatePurchaseOrderCommercialInput,
  ) => Promise<CommercialPurchaseOrder>;
  assignPurchasingCompany: (
    input: AssignPurchaseOrderPurchasingCompanyInput,
  ) => Promise<CommercialPurchaseOrder>;
  /** Reference only for the "Nuevo pedido de compra" form; never a validation rule. */
  getLatestSupplierProductPrice: (
    supplierId: string,
    productId: string,
  ) => Promise<PurchaseOrderLatestSupplierProductPrice | null>;
}

export interface UseCommercialPurchaseOrdersOptions
  extends PurchaseOrderHookOptions {
  mutationsEnabled?: boolean;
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

export function useCommercialPurchaseOrders(
  {
    enabled = true,
    mutationsEnabled = enabled,
  }: UseCommercialPurchaseOrdersOptions = {},
): UseCommercialPurchaseOrdersResult {
  const [orders, setOrders] = useState<CommercialPurchaseOrder[]>([]);
  const [status, setStatus] = useState<PurchaseOrderLoadStatus>("idle");
  const [error, setError] = useState<PurchaseOrderRepositoryError | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [mutationStatus, setMutationStatus] =
    useState<PurchaseOrderMutationStatus>("idle");
  const [mutationError, setMutationError] =
    useState<PurchaseOrderRepositoryError | null>(null);
  const mountedRef = useRef(false);
  const enabledRef = useRef(enabled);
  const mutationsEnabledRef = useRef(mutationsEnabled);
  const ordersRef = useRef<CommercialPurchaseOrder[]>([]);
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
      SequencedPurchaseOrder<CommercialPurchaseOrder>
    >(),
  );
  const previousEnabledRef = useRef<boolean | null>(null);
  const activeMutationRef =
    useRef<Promise<CommercialPurchaseOrder> | null>(null);

  enabledRef.current = enabled;
  mutationsEnabledRef.current = mutationsEnabled;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const commitOrders = useCallback((nextOrders: CommercialPurchaseOrder[]) => {
    ordersRef.current = nextOrders;
    setOrders(nextOrders);
  }, []);

  const refresh = useCallback(async (): Promise<
    CommercialPurchaseOrder[]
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
      const confirmedOrders = await listCommercialPurchaseOrders();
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
  ): Promise<CommercialPurchaseOrder> => {
    if (!enabledRef.current) {
      throw purchaseOrderHookUnavailableError();
    }

    const detailKey = purchaseOrderId.trim().toLowerCase();
    const lifecycleEpoch = lifecycleEpochRef.current;
    const detailStartSequence = ++operationSequenceRef.current;
    detailGenerationByIdRef.current.set(detailKey, detailStartSequence);
    detailBarrierByIdRef.current.delete(detailKey);

    try {
      const confirmedOrder = await getCommercialPurchaseOrder(purchaseOrderId);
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

  const runMutation = useCallback((
    mutation: () => Promise<CommercialPurchaseOrder>,
    applyConfirmedOrder: (confirmedOrder: CommercialPurchaseOrder) => void,
    refreshAfterSuccess = false,
  ): Promise<CommercialPurchaseOrder> => {
    if (!mutationsEnabledRef.current) {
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

    const operationPromise = (async (): Promise<CommercialPurchaseOrder> => {
      try {
        const confirmedOrder = await mutation();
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
          applyConfirmedOrder(confirmedOrder);
          setMutationStatus("success");
        }
        if (
          refreshAfterSuccess &&
          mountedRef.current &&
          enabledRef.current
        ) {
          void refresh().catch(() => undefined);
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
  }, [refresh]);

  const createPurchaseOrder = useCallback((
    input: CreatePurchaseOrderCommercialInput,
  ) => runMutation(
    () => createCommercialPurchaseOrder(input),
    () => undefined,
    true,
  ), [runMutation]);

  const updatePurchaseOrder = useCallback((
    input: UpdatePurchaseOrderCommercialInput,
  ) => runMutation(
    () => updateCommercialPurchaseOrder(input),
    (confirmedOrder) => {
      setOrders((currentOrders) => {
        const nextOrders = replacePurchaseOrderById(
          currentOrders,
          confirmedOrder,
        );
        ordersRef.current = nextOrders;
        return nextOrders;
      });
    },
  ), [runMutation]);

  const assignPurchasingCompany = useCallback((
    input: AssignPurchaseOrderPurchasingCompanyInput,
  ) => runMutation(
    () => assignPurchaseOrderPurchasingCompany(input),
    (confirmedOrder) => {
      setOrders((currentOrders) => {
        const nextOrders = replacePurchaseOrderById(currentOrders, confirmedOrder);
        ordersRef.current = nextOrders;
        return nextOrders;
      });
    },
  ), [runMutation]);

  const getLatestPrice = useCallback(
    (
      supplierId: string,
      productId: string,
    ): Promise<PurchaseOrderLatestSupplierProductPrice | null> => {
      // Gated on mutationsEnabledRef (administrator/buyer - matches who can
      // open the create/edit form and who the RPC itself authorizes), not
      // enabledRef: enabledRef tracks commercialReadEnabled, which reflects
      // the *list* projection and is false for administrator (whose
      // read/list goes through the operational hook instead) even though
      // administrator can fully use this commercial form. Gating on
      // enabledRef made every lookup reject immediately for administrator,
      // silently swallowed by the modal's catch - price stayed blank with no
      // reference shown at all.
      if (!mutationsEnabledRef.current) {
        return Promise.reject(purchaseOrderHookUnavailableError());
      }
      return getLatestSupplierProductPrice(supplierId, productId);
    },
    [],
  );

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
    createPurchaseOrder,
    updatePurchaseOrder,
    assignPurchasingCompany,
    getLatestSupplierProductPrice: getLatestPrice,
  };
}
