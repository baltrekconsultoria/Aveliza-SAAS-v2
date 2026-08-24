import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle,
  FileSearch,
  Layers,
  Package,
  Plus,
  RefreshCw,
  Search,
  TrendingUp,
  X,
} from "lucide-react";
import type { AuthUser } from "../../types";
import { isBuyer, isProgrammer } from "../../config/roles";
import { InfoPopover } from "../../components/InfoPopover";
import { useCreationSuccess } from "../../components/creationSuccess/CreationSuccessContext";
import type {
  CommercialPurchaseOrder,
  CreatePurchaseOrderCommercialInput,
  OperationalPurchaseOrder,
  PurchaseOrderOperationalStatus,
  UpdatePurchaseOrderCommercialInput,
  UpdatePurchaseOrderLogisticsInput,
} from "../../types/purchaseOrdersCloud";
import { useProducts } from "../products/useProducts";
import { useCarriers } from "../carriers/useCarriers";
import { useFarms } from "../farms/useFarms";
import { useSuppliers } from "../suppliers/useSuppliers";
import { PurchaseOrderCommercialFormModal } from "./PurchaseOrderCommercialFormModal";
import {
  isSelectablePurchaseOrderProduct,
  isSelectablePurchaseOrderSupplier,
} from "./purchaseOrderCommercialForm";
import { PurchaseOrderDetailModal } from "./PurchaseOrderDetailModal";
import { PurchaseOrderLogisticsFormModal } from "./PurchaseOrderLogisticsFormModal";
import { PurchaseOrderList } from "./PurchaseOrderList";
import {
  canViewPurchaseOrders,
  canLoadLogisticsPurchaseOrderCatalogs,
  purchaseOrderAccessForUser,
  type PurchaseOrderProjection,
} from "./purchaseOrderPermissions";
import { AssignRouteModal } from "../routes/AssignRouteModal";
import { canCreateRoutes } from "../routes/routePermissions";
import {
  PURCHASE_ORDER_CONFLICT_RELOAD_ERROR,
  PURCHASE_ORDER_REFRESH_WARNING,
  purchaseOrderCatalogErrorMessage,
  purchaseOrderLoadErrorMessage,
  purchaseOrderLogisticsMutationErrorMessage,
  purchaseOrderMutationErrorMessage,
} from "./purchaseOrderMessages";
import { PurchaseOrderRepositoryError } from "./purchaseOrderRepositorySupport";
import {
  addIsoDays,
  formatPen,
  normalizedPurchaseOrderSearch,
  purchaseOrderMatchesSearch,
  purchaseOrderTodayIsoDate,
} from "./purchaseOrderUiAdapters";
import {
  useCommercialPurchaseOrders,
  type UseCommercialPurchaseOrdersResult,
} from "./useCommercialPurchaseOrders";
import {
  useOperationalPurchaseOrders,
  type UseOperationalPurchaseOrdersResult,
} from "./useOperationalPurchaseOrders";

interface PurchaseOrderPageProps {
  currentUser: AuthUser | null;
}

type StatusFilter = PurchaseOrderOperationalStatus | "all";

function isStatusFilter(value: string): value is StatusFilter {
  return [
    "all",
    "unrouted",
    "scheduled",
    "partial",
    "completed",
    "cancelled",
  ].includes(value);
}

type DateFilterMode = "all" | "today" | "tomorrow" | "specific";

const DATE_FILTER_LABELS: Record<Exclude<DateFilterMode, "specific">, string> = {
  all: "Todos",
  today: "Hoy",
  tomorrow: "Mañana",
};

interface PurchaseOrderCommercialUi {
  createDisabled: boolean;
  createUnavailableReason: string | null;
  onCreate: () => void;
  onEdit?: (order: CommercialPurchaseOrder) => void;
  isFormOpen: boolean;
  notices: ReactNode;
}

interface PurchaseOrderCommercialControllerProps {
  projection: Exclude<PurchaseOrderProjection, "none">;
  commercialHook: UseCommercialPurchaseOrdersResult;
  operationalHook: UseOperationalPurchaseOrdersResult;
  logisticsModalOpen: boolean;
  children: (ui: PurchaseOrderCommercialUi) => ReactNode;
}

type CommercialFormMode = "create" | "edit" | null;

function PurchaseOrderCommercialController({
  projection,
  commercialHook,
  operationalHook,
  logisticsModalOpen,
  children,
}: PurchaseOrderCommercialControllerProps) {
  const supplierCatalog = useSuppliers();
  const productCatalog = useProducts();
  const { showSuccess } = useCreationSuccess();
  const mountedRef = useRef(false);
  const operationEpochRef = useRef(0);
  const projectionRef = useRef(projection);
  const [catalogsStarted, setCatalogsStarted] = useState(false);
  const [formMode, setFormMode] = useState<CommercialFormMode>(null);
  const [editingOrder, setEditingOrder] =
    useState<CommercialPurchaseOrder | null>(null);
  const [formSessionRevision, setFormSessionRevision] = useState(0);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [refreshWarning, setRefreshWarning] = useState<string | null>(null);
  const [hasConflict, setHasConflict] = useState(false);
  const [isConflictReloading, setIsConflictReloading] = useState(false);
  const [conflictReloadError, setConflictReloadError] =
    useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    setCatalogsStarted(true);
    return () => {
      mountedRef.current = false;
      operationEpochRef.current += 1;
    };
  }, []);

  if (projectionRef.current !== projection) {
    projectionRef.current = projection;
    operationEpochRef.current += 1;
  }

  const isCurrentOperation = (operationEpoch: number): boolean =>
    mountedRef.current && operationEpoch === operationEpochRef.current;

  const supplierError = purchaseOrderCatalogErrorMessage(
    "Proveedores",
    supplierCatalog.error,
  );
  const productError = purchaseOrderCatalogErrorMessage(
    "Productos",
    productCatalog.error,
  );
  const catalogsLoading =
    !catalogsStarted || supplierCatalog.isLoading || productCatalog.isLoading;
  const catalogsHaveError = supplierError !== null || productError !== null;
  const activeSupplierCount = supplierCatalog.suppliers.filter(
    isSelectablePurchaseOrderSupplier,
  ).length;
  const activeProductCount = productCatalog.products.filter(
    isSelectablePurchaseOrderProduct,
  ).length;
  const catalogsReady = catalogsStarted && !catalogsLoading && !catalogsHaveError;
  const supplierCatalogAvailable =
    catalogsStarted && !supplierCatalog.isLoading && supplierError === null;
  const productCatalogAvailable =
    catalogsStarted && !productCatalog.isLoading && productError === null;
  const canOpenCreate =
    catalogsReady &&
    activeSupplierCount > 0 &&
    activeProductCount > 0 &&
    !logisticsModalOpen;
  const canOpenEdit =
    !commercialHook.isMutating && formMode === null && !logisticsModalOpen;
  const createUnavailableReason = canOpenCreate && !commercialHook.isMutating && formMode === null
    ? null
    : logisticsModalOpen
      ? "Cierre el formulario logístico antes de crear un pedido."
    : !catalogsReady
      ? "Los catálogos comerciales deben terminar de cargar correctamente antes de crear un pedido."
      : activeSupplierCount === 0 || activeProductCount === 0
        ? "Se requiere al menos un proveedor y un producto activos para crear un pedido."
        : commercialHook.isMutating
          ? "Hay una operación comercial en curso."
          : "Cierre el formulario comercial actual antes de crear otro pedido.";
  const mutationErrorMessage = purchaseOrderMutationErrorMessage(
    commercialHook.mutationError,
  );

  const resetOperationError = () => {
    commercialHook.clearMutationError();
    setHasConflict(false);
    setConflictReloadError(null);
  };

  const openCreate = () => {
    if (!canOpenCreate || commercialHook.isMutating || formMode !== null || logisticsModalOpen) return;
    operationEpochRef.current += 1;
    resetOperationError();
    setSuccessNotice(null);
    setEditingOrder(null);
    setFormMode("create");
  };

  const openEdit = (order: CommercialPurchaseOrder) => {
    if (!canOpenEdit || commercialHook.isMutating || formMode !== null || logisticsModalOpen) return;
    operationEpochRef.current += 1;
    resetOperationError();
    setSuccessNotice(null);
    setEditingOrder(order);
    setFormMode("edit");
  };

  const closeForm = () => {
    if (commercialHook.isMutating || isConflictReloading) return;
    operationEpochRef.current += 1;
    commercialHook.clearMutationError();
    setFormMode(null);
    setEditingOrder(null);
    setHasConflict(false);
    setConflictReloadError(null);
  };

  const finishSuccessfulMutation = (
    operationEpoch: number,
    // null for create: its confirmation is the centered CreationSuccess
    // toast instead (shown by the caller), not this inline banner - showing
    // both would duplicate the confirmation.
    message: string | null,
  ): number | null => {
    if (!isCurrentOperation(operationEpoch)) return null;
    setFormMode(null);
    setEditingOrder(null);
    setHasConflict(false);
    setConflictReloadError(null);
    if (message !== null) setSuccessNotice(message);
    setRefreshWarning(null);
    return ++operationEpochRef.current;
  };

  const refreshOperationalAfterCreate = async (operationEpoch: number) => {
    if (!isCurrentOperation(operationEpoch)) return;
    try {
      await operationalHook.refresh();
    } catch {
      if (isCurrentOperation(operationEpoch)) {
        setRefreshWarning(PURCHASE_ORDER_REFRESH_WARNING);
      }
    }
  };

  const refreshOperationalAfterUpdate = async (
    operationEpoch: number,
    purchaseOrderId: string,
  ) => {
    if (!isCurrentOperation(operationEpoch)) return;
    try {
      await operationalHook.getById(purchaseOrderId);
    } catch {
      if (isCurrentOperation(operationEpoch)) {
        setRefreshWarning(PURCHASE_ORDER_REFRESH_WARNING);
      }
    }
  };

  const submitCreate = async (
    input: CreatePurchaseOrderCommercialInput,
  ): Promise<void> => {
    const operationEpoch = operationEpochRef.current;
    const createdOrder = await commercialHook.createPurchaseOrder(input);
    const refreshEpoch = finishSuccessfulMutation(operationEpoch, null);
    if (refreshEpoch === null) {
      return;
    }
    showSuccess({
      title: "Pedido creado correctamente",
      message: `${createdOrder.code} fue registrado con éxito.`,
    });
    if (projection === "operational") {
      await refreshOperationalAfterCreate(refreshEpoch);
    }
  };

  const submitUpdate = async (
    input: UpdatePurchaseOrderCommercialInput,
  ): Promise<void> => {
    const operationEpoch = operationEpochRef.current;
    try {
      const confirmedOrder = await commercialHook.updatePurchaseOrder(input);
      const refreshEpoch = finishSuccessfulMutation(
        operationEpoch,
        "Pedido actualizado correctamente.",
      );
      if (refreshEpoch === null) {
        return;
      }
      if (projection === "operational") {
        await refreshOperationalAfterUpdate(
          refreshEpoch,
          confirmedOrder.supabaseId,
        );
      }
    } catch (caughtError) {
      if (
        caughtError instanceof PurchaseOrderRepositoryError &&
        caughtError.code === "commercial_version_conflict" &&
        isCurrentOperation(operationEpoch)
      ) {
        setHasConflict(true);
        setConflictReloadError(null);
      }
      throw caughtError;
    }
  };

  const discardChangesAndReload = async (): Promise<void> => {
    if (!editingOrder || isConflictReloading) return;
    const operationEpoch = ++operationEpochRef.current;
    setIsConflictReloading(true);
    setConflictReloadError(null);
    try {
      const refreshedOrder = projection === "commercial"
        ? await commercialHook.getById(editingOrder.supabaseId)
        : await operationalHook.getById(editingOrder.supabaseId);
      if (!isCurrentOperation(operationEpoch)) return;
      setEditingOrder(refreshedOrder);
      setFormSessionRevision((current) => current + 1);
      setHasConflict(false);
      commercialHook.clearMutationError();
    } catch {
      if (isCurrentOperation(operationEpoch)) {
        setConflictReloadError(PURCHASE_ORDER_CONFLICT_RELOAD_ERROR);
      }
    } finally {
      if (isCurrentOperation(operationEpoch)) {
        setIsConflictReloading(false);
      }
    }
  };

  const retryVisibleRefresh = () => {
    const operationEpoch = operationEpochRef.current;
    const refresh = projection === "commercial"
      ? commercialHook.refresh
      : operationalHook.refresh;
    void refresh()
      .then(() => {
        if (isCurrentOperation(operationEpoch)) setRefreshWarning(null);
      })
      .catch(() => undefined);
  };

  const refreshCatalogs = () => {
    void Promise.allSettled([
      supplierCatalog.refresh(),
      productCatalog.refresh(),
    ]);
  };

  // Rendered unconditionally further down inside a `flex flex-col gap-*`
  // column; an always-present-but-empty wrapper div still consumes a full
  // flex gap on both sides even with nothing visible inside, which is what
  // produced the large empty gap on mobile between the header actions and
  // the KPI row. Render null instead when there is nothing to show.
  const hasNotices = Boolean(
    successNotice ||
      refreshWarning ||
      catalogsLoading ||
      (!catalogsLoading && catalogsHaveError) ||
      (catalogsReady && (activeSupplierCount === 0 || activeProductCount === 0)),
  );
  const notices = !hasNotices ? null : (
    <div className="space-y-3">
      {successNotice && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300"
        >
          <span className="flex items-center gap-2">
            <CheckCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            {successNotice}
          </span>
          <button
            type="button"
            onClick={() => setSuccessNotice(null)}
            aria-label="Descartar confirmación"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-emerald-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {refreshWarning && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{refreshWarning}</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={retryVisibleRefresh}
              disabled={
                projection === "commercial"
                  ? commercialHook.isLoading
                  : operationalHook.isLoading
              }
              className="min-h-11 rounded-lg border border-amber-400/40 px-3 text-xs font-bold hover:bg-amber-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:cursor-wait disabled:opacity-60"
            >
              Actualizar listado
            </button>
            <button
              type="button"
              onClick={() => setRefreshWarning(null)}
              className="min-h-11 rounded-lg px-3 text-xs font-bold hover:bg-amber-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              Descartar aviso
            </button>
          </div>
        </div>
      )}

      {catalogsLoading && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 p-3 text-sm text-slate-300"
        >
          <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
          Cargando catálogos comerciales…
        </div>
      )}

      {!catalogsLoading && catalogsHaveError && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300"
        >
          {supplierError && <p>{supplierError}</p>}
          {productError && <p className={supplierError ? "mt-1" : ""}>{productError}</p>}
          <button
            type="button"
            onClick={refreshCatalogs}
            className="mt-3 min-h-11 rounded-lg border border-red-400/40 px-3 text-xs font-bold hover:bg-red-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
          >
            Reintentar catálogos
          </button>
        </div>
      )}

      {catalogsReady &&
        (activeSupplierCount === 0 || activeProductCount === 0) && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300">
            {activeSupplierCount === 0 && (
              <p>No hay proveedores activos disponibles para pedidos nuevos.</p>
            )}
            {activeProductCount === 0 && (
              <p className={activeSupplierCount === 0 ? "mt-1" : ""}>
                No hay productos activos disponibles para pedidos nuevos.
              </p>
            )}
            <p className="mt-2 text-xs text-amber-300/80">
              Las relaciones históricas existentes pueden conservarse al editar.
            </p>
          </div>
        )}
    </div>
  );

  return (
    <>
      {children({
        createDisabled:
          !canOpenCreate || commercialHook.isMutating || formMode !== null,
        createUnavailableReason,
        onCreate: openCreate,
        onEdit: canOpenEdit ? openEdit : undefined,
        isFormOpen: formMode !== null,
        notices,
      })}

      {formMode === "create" && (
        <PurchaseOrderCommercialFormModal
          mode="create"
          suppliers={supplierCatalog.suppliers}
          products={productCatalog.products}
          onCancel={closeForm}
          onSubmit={submitCreate}
          isSubmitting={commercialHook.isMutating}
          submitError={mutationErrorMessage}
          sessionRevision={formSessionRevision}
          supplierCatalogAvailable={supplierCatalogAvailable}
          productCatalogAvailable={productCatalogAvailable}
          onFetchLatestPrice={commercialHook.getLatestSupplierProductPrice}
        />
      )}

      {formMode === "edit" && editingOrder && (
        <PurchaseOrderCommercialFormModal
          mode="edit"
          editingOrder={editingOrder}
          suppliers={supplierCatalog.suppliers}
          products={productCatalog.products}
          onCancel={closeForm}
          onSubmit={submitUpdate}
          isSubmitting={commercialHook.isMutating}
          submitError={mutationErrorMessage}
          sessionRevision={formSessionRevision}
          supplierCatalogAvailable={supplierCatalogAvailable}
          productCatalogAvailable={productCatalogAvailable}
          onFetchLatestPrice={commercialHook.getLatestSupplierProductPrice}
          submitBlocked={hasConflict}
          catalogAvailabilityNotice={
            supplierCatalogAvailable && productCatalogAvailable
              ? null
              : "Algunas opciones del catálogo no están disponibles. Puede conservar las relaciones actuales, pero no seleccionar nuevas opciones hasta actualizar el catálogo."
          }
          conflict={hasConflict ? {
            isReloading: isConflictReloading,
            reloadError: conflictReloadError,
            onDiscardAndReload: discardChangesAndReload,
          } : null}
        />
      )}
    </>
  );
}

interface PurchaseOrderLogisticsUi {
  onEditLogistics?: (order: OperationalPurchaseOrder) => void;
  notices: ReactNode;
}

interface PurchaseOrderLogisticsControllerProps {
  commercialFormOpen: boolean;
  mutationsEnabled: boolean;
  onModalOpenChange: (isOpen: boolean) => void;
  operationalHook: UseOperationalPurchaseOrdersResult;
  children: (ui: PurchaseOrderLogisticsUi) => ReactNode;
}

function PurchaseOrderLogisticsController({
  commercialFormOpen,
  mutationsEnabled,
  onModalOpenChange,
  operationalHook,
  children,
}: PurchaseOrderLogisticsControllerProps) {
  const farmCatalog = useFarms();
  const carrierCatalog = useCarriers();
  const mountedRef = useRef(false);
  const operationEpochRef = useRef(0);
  const submitLockRef = useRef(false);
  const logisticsConflictReloadLockRef = useRef(false);
  const [logisticsEditingOrder, setLogisticsEditingOrder] =
    useState<OperationalPurchaseOrder | null>(null);
  const [logisticsSessionRevision, setLogisticsSessionRevision] = useState(0);
  const [logisticsConflict, setLogisticsConflict] = useState(false);
  const [isLogisticsConflictReloading, setIsLogisticsConflictReloading] =
    useState(false);
  const [logisticsConflictReloadError, setLogisticsConflictReloadError] =
    useState<string | null>(null);
  const [logisticsSuccessNotice, setLogisticsSuccessNotice] =
    useState<string | null>(null);
  const [logisticsRefreshWarning, setLogisticsRefreshWarning] =
    useState<string | null>(null);
  const isOpen = logisticsEditingOrder !== null;
  const farmError = farmCatalog.error
    ? "No se pudo cargar el catálogo de Granjas."
    : null;
  const carrierError = carrierCatalog.error
    ? "No se pudo cargar el catálogo de Transportistas."
    : null;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      operationEpochRef.current += 1;
    };
  }, []);

  useEffect(() => {
    onModalOpenChange(isOpen);
    return () => onModalOpenChange(false);
  }, [isOpen, onModalOpenChange]);

  useEffect(() => {
    if (!commercialFormOpen || !isOpen) return;
    operationEpochRef.current += 1;
    operationalHook.clearMutationError();
    setLogisticsEditingOrder(null);
    setLogisticsConflict(false);
    setLogisticsConflictReloadError(null);
  }, [commercialFormOpen, isOpen, operationalHook]);

  const isCurrentOperation = (operationEpoch: number): boolean =>
    mountedRef.current &&
    mutationsEnabled &&
    operationEpoch === operationEpochRef.current;

  const clearLogisticsSessionFeedback = () => {
    operationalHook.clearMutationError();
    setLogisticsConflict(false);
    setLogisticsConflictReloadError(null);
    setLogisticsRefreshWarning(null);
  };

  const closeLogisticsForm = useCallback(() => {
    if (operationalHook.isMutating || isLogisticsConflictReloading) return;
    operationEpochRef.current += 1;
    clearLogisticsSessionFeedback();
    setLogisticsEditingOrder(null);
  }, [isLogisticsConflictReloading, operationalHook]);

  const openLogisticsForm = useCallback((order: OperationalPurchaseOrder) => {
    if (
      commercialFormOpen ||
      !mutationsEnabled ||
      logisticsEditingOrder !== null ||
      operationalHook.isMutating ||
      order.operationalStatus === "completed" ||
      order.operationalStatus === "cancelled"
    ) {
      return;
    }
    operationEpochRef.current += 1;
    clearLogisticsSessionFeedback();
    setLogisticsSuccessNotice(null);
    setLogisticsEditingOrder(order);
  }, [commercialFormOpen, logisticsEditingOrder, mutationsEnabled, operationalHook]);

  const refreshOperationalAfterSave = (operationEpoch: number) => {
    void operationalHook.refresh()
      .then(() => {
        if (isCurrentOperation(operationEpoch)) {
          setLogisticsRefreshWarning(null);
        }
      })
      .catch(() => {
        if (isCurrentOperation(operationEpoch)) {
          setLogisticsRefreshWarning(PURCHASE_ORDER_REFRESH_WARNING);
        }
      });
  };

  const submitLogistics = async (
    input: UpdatePurchaseOrderLogisticsInput,
  ): Promise<void> => {
    if (
      !logisticsEditingOrder ||
      input.purchaseOrderId !== logisticsEditingOrder.supabaseId ||
      commercialFormOpen ||
      !mutationsEnabled ||
      operationalHook.isMutating ||
      submitLockRef.current
    ) {
      return;
    }

    const operationEpoch = ++operationEpochRef.current;
    submitLockRef.current = true;
    clearLogisticsSessionFeedback();
    try {
      await operationalHook.updateLogistics(input);
      if (!isCurrentOperation(operationEpoch)) return;
      setLogisticsEditingOrder(null);
      setLogisticsSuccessNotice("Logística actualizada correctamente.");
      setLogisticsRefreshWarning(null);
      const refreshEpoch = ++operationEpochRef.current;
      refreshOperationalAfterSave(refreshEpoch);
    } catch (caughtError) {
      if (
        caughtError instanceof PurchaseOrderRepositoryError &&
        caughtError.code === "logistics_version_conflict" &&
        isCurrentOperation(operationEpoch)
      ) {
        setLogisticsConflict(true);
        setLogisticsConflictReloadError(null);
      }
      throw caughtError;
    } finally {
      submitLockRef.current = false;
    }
  };

  const discardLogisticsChangesAndReload = async (): Promise<void> => {
    if (
      !logisticsEditingOrder ||
      !mutationsEnabled ||
      !logisticsConflict ||
      isLogisticsConflictReloading
    ) return;
    if (logisticsConflictReloadLockRef.current) return;

    logisticsConflictReloadLockRef.current = true;
    const operationEpoch = ++operationEpochRef.current;
    setIsLogisticsConflictReloading(true);
    setLogisticsConflictReloadError(null);
    try {
      const refreshedOrder = await operationalHook.getById(
        logisticsEditingOrder.supabaseId,
      );
      if (!isCurrentOperation(operationEpoch)) return;
      setLogisticsEditingOrder(refreshedOrder);
      setLogisticsSessionRevision((current) => current + 1);
      setLogisticsConflict(false);
      setLogisticsConflictReloadError(null);
      operationalHook.clearMutationError();
    } catch {
      if (isCurrentOperation(operationEpoch)) {
        setLogisticsConflictReloadError(PURCHASE_ORDER_CONFLICT_RELOAD_ERROR);
      }
    } finally {
      logisticsConflictReloadLockRef.current = false;
      if (isCurrentOperation(operationEpoch)) {
        setIsLogisticsConflictReloading(false);
      }
    }
  };

  const refreshFarms = useCallback(() => {
    if (farmCatalog.isLoading) return;
    void farmCatalog.refresh().catch(() => undefined);
  }, [farmCatalog]);

  const refreshCarriers = useCallback(() => {
    if (carrierCatalog.isLoading) return;
    void carrierCatalog.refresh().catch(() => undefined);
  }, [carrierCatalog]);

  const retryLogisticsRefresh = () => {
    const operationEpoch = operationEpochRef.current;
    void operationalHook.refresh()
      .then(() => {
        if (isCurrentOperation(operationEpoch)) {
          setLogisticsRefreshWarning(null);
        }
      })
      .catch(() => undefined);
  };

  // Same rationale as the commercial `notices` above: avoid an always-mounted
  // empty div eating a flex gap on both sides in the mobile column layout.
  const hasNotices = Boolean(logisticsSuccessNotice || logisticsRefreshWarning);
  const notices = !hasNotices ? null : (
    <div className="space-y-3">
      {logisticsSuccessNotice && (
        <div role="status" aria-live="polite" className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          <span>{logisticsSuccessNotice}</span>
          <button type="button" onClick={() => setLogisticsSuccessNotice(null)} aria-label="Descartar confirmación logística" className="flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-emerald-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"><X className="h-4 w-4" aria-hidden="true" /></button>
        </div>
      )}
      {logisticsRefreshWarning && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300 sm:flex-row sm:items-center sm:justify-between">
          <span>{logisticsRefreshWarning}</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={retryLogisticsRefresh} disabled={operationalHook.isLoading} className="min-h-11 rounded-lg border border-amber-400/40 px-3 text-xs font-bold hover:bg-amber-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:cursor-wait disabled:opacity-60">Actualizar listado</button>
            <button type="button" onClick={() => setLogisticsRefreshWarning(null)} className="min-h-11 rounded-lg px-3 text-xs font-bold hover:bg-amber-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300">Descartar aviso</button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {children({
        onEditLogistics: commercialFormOpen || !mutationsEnabled || operationalHook.isMutating
          ? undefined
          : openLogisticsForm,
        notices,
      })}

      {logisticsEditingOrder && (
        <PurchaseOrderLogisticsFormModal
          order={logisticsEditingOrder}
          farms={farmCatalog.farms}
          carriers={carrierCatalog.carriers}
          farmCatalogAvailable={!farmCatalog.isLoading && farmError === null}
          carrierCatalogAvailable={!carrierCatalog.isLoading && carrierError === null}
          farmCatalogLoading={farmCatalog.isLoading}
          carrierCatalogLoading={carrierCatalog.isLoading}
          farmCatalogError={farmError}
          carrierCatalogError={carrierError}
          onRefreshFarms={refreshFarms}
          onRefreshCarriers={refreshCarriers}
          onCancel={closeLogisticsForm}
          onSubmit={submitLogistics}
          isSubmitting={operationalHook.isMutating}
          interactionLocked={isLogisticsConflictReloading}
          submitError={purchaseOrderLogisticsMutationErrorMessage(
            operationalHook.mutationError,
          )}
          sessionRevision={logisticsSessionRevision}
          submitBlocked={logisticsConflict}
          conflict={logisticsConflict ? {
            isReloading: isLogisticsConflictReloading,
            reloadError: logisticsConflictReloadError,
            onDiscardAndReload: discardLogisticsChangesAndReload,
          } : null}
        />
      )}
    </>
  );
}

export function PurchaseOrderPage({ currentUser }: PurchaseOrderPageProps) {
  const navigate = useNavigate();
  const { showSuccess } = useCreationSuccess();
  const access = purchaseOrderAccessForUser(currentUser);
  const projection = access.projection;
  const commercialHook = useCommercialPurchaseOrders({
    enabled: access.commercialReadEnabled,
    mutationsEnabled: access.commercialMutationsEnabled,
  });
  const operationalHook = useOperationalPurchaseOrders({
    enabled: access.operationalReadEnabled,
  });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>("all");
  const [specificDate, setSpecificDate] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [logisticsModalOpen, setLogisticsModalOpen] = useState(false);
  const logisticsCatalogsEnabled = canLoadLogisticsPurchaseOrderCatalogs(currentUser);
  const assignRoutesEnabled = canCreateRoutes(currentUser);
  const [assigningRouteOrder, setAssigningRouteOrder] =
    useState<OperationalPurchaseOrder | null>(null);

  const openAssignRoute = (order: OperationalPurchaseOrder) => {
    if (!assignRoutesEnabled) return;
    setAssigningRouteOrder(order);
  };
  const closeAssignRoute = () => setAssigningRouteOrder(null);
  const handleRouteCreated = (route: { supabaseId: string; code: string }) => {
    setAssigningRouteOrder(null);
    showSuccess({
      title: "Ruta creada correctamente",
      message: `${route.code} fue programada con éxito.`,
      actionLabel: "Ir a Programación T1",
      onAction: goToRoutesModule,
    });
    void operationalHook.refresh().catch(() => undefined);
  };
  const goToRoutesModule = () => navigate("/programacion");

  const activeHook =
    projection === "commercial"
      ? commercialHook
      : projection === "operational"
        ? operationalHook
        : null;
  const orders: readonly CommercialPurchaseOrder[] =
    activeHook?.orders ?? [];
  const normalizedSearch = normalizedPurchaseOrderSearch(search);
  const today = purchaseOrderTodayIsoDate();
  const tomorrow = addIsoDays(today, 1);
  const activeDateValue: string | null =
    dateFilterMode === "today"
      ? today
      : dateFilterMode === "tomorrow"
        ? tomorrow
        : dateFilterMode === "specific" && specificDate
          ? specificDate
          : null;
  // Single filtered dataset: the table AND all four KPI cards derive from
  // this same array, so they can never diverge (search/estado/fecha all
  // narrow both at once).
  const filteredOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          purchaseOrderMatchesSearch(order, normalizedSearch) &&
          (statusFilter === "all" ||
            order.operationalStatus === statusFilter) &&
          (activeDateValue === null ||
            order.dispatchDate === activeDateValue),
      ),
    [normalizedSearch, orders, statusFilter, activeDateValue],
  );
  const selectedOrder =
    selectedOrderId === null
      ? null
      : orders.find((order) => order.supabaseId === selectedOrderId) ?? null;
  const loadError = purchaseOrderLoadErrorMessage(activeHook?.error ?? null);
  const hasPreviousList = activeHook?.hasLoaded === true;
  const isInitialLoading =
    activeHook !== null &&
    !activeHook.hasLoaded &&
    activeHook.error === null;
  const isInitialError =
    activeHook !== null &&
    activeHook.status === "error" &&
    !activeHook.hasLoaded;
  const isEmpty =
    activeHook !== null &&
    activeHook.hasLoaded &&
    orders.length === 0;
  const hasActiveFilters =
    normalizedSearch !== "" ||
    statusFilter !== "all" ||
    dateFilterMode !== "all";
  const totalCrates = filteredOrders.reduce(
    (total, order) => total + order.totalCrates,
    0,
  );
  // Deduplicated by product_id (never by name alone) across every currently
  // filtered order, so it always matches what the table/other KPIs show.
  // Never carries price_per_kg/reference_amount — only code/name, so it is
  // safe for t1_programmer without any extra role check.
  const uniqueProducts = useMemo(() => {
    const byId = new Map<string, { code: string; name: string }>();
    for (const order of filteredOrders) {
      for (const item of order.items) {
        if (!byId.has(item.productId)) {
          byId.set(item.productId, {
            code: item.productCode,
            name: item.productName,
          });
        }
      }
    }
    return Array.from(byId.entries())
      .map(([productId, product]) => ({ productId, ...product }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [filteredOrders]);
  const showFinancials = !isProgrammer(currentUser?.role);
  const buyerLockActive = isBuyer(currentUser?.role);
  const referenceTotal = filteredOrders.reduce(
    (total, order) => total + (order.referenceTotal ?? 0),
    0,
  );

  const closeDetail = useCallback(() => setSelectedOrderId(null), []);
  const refresh = () => {
    if (!activeHook) return;
    void activeHook.refresh().catch(() => undefined);
  };
  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setDateFilterMode("all");
    setSpecificDate("");
  };

  if (!canViewPurchaseOrders(currentUser) || projection === "none") {
    return (
      <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center">
        <div>
          <AlertTriangle className="mx-auto h-8 w-8 text-amber-400" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-bold text-slate-100">
            Pedidos no disponible
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Su rol no tiene acceso a la lectura de Pedidos.
          </p>
        </div>
      </div>
    );
  }

  const renderPage = (
    commercialUi: PurchaseOrderCommercialUi | null,
    logisticsUi: PurchaseOrderLogisticsUi | null,
  ) => (
    <div className="flex flex-col gap-6 animate-fadeIn">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d455a9]">
            {commercialUi ? "Gestión comercial" : "Solo lectura"}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Pedidos de compra
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {projection === "commercial"
              ? "Vista comercial sin información logística."
              : "Vista operativa con información comercial y logística."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 self-start sm:self-auto">
          {commercialUi && (
            <>
              <button
                type="button"
                onClick={commercialUi.onCreate}
                disabled={commercialUi.createDisabled}
                aria-describedby={
                  commercialUi.createUnavailableReason
                    ? "purchase-order-create-unavailable"
                    : undefined
                }
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#971d75] px-4 text-xs font-bold text-white transition-colors hover:bg-[#b1288d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Nuevo pedido
              </button>
              {commercialUi.createUnavailableReason && (
                <span id="purchase-order-create-unavailable" className="sr-only">
                  {commercialUi.createUnavailableReason}
                </span>
              )}
            </>
          )}
          <button
            type="button"
            onClick={refresh}
            disabled={activeHook.isLoading}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
          >
            <RefreshCw
              className={`h-4 w-4 ${activeHook.isLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {activeHook.isLoading && activeHook.hasLoaded
              ? "Actualizando"
              : "Actualizar"}
          </button>
        </div>
      </div>

      {commercialUi?.notices}
      {logisticsUi?.notices}

      {activeHook.status === "error" && hasPreviousList && loadError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{loadError} Se conserva la última lista disponible.</span>
          <button
            type="button"
            onClick={refresh}
            className="min-h-11 rounded-lg border border-amber-400/30 px-3 text-xs font-bold hover:bg-amber-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            Reintentar
          </button>
        </div>
      )}

      {!isInitialLoading && !isInitialError && !isEmpty && (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-2.5 shadow-sm sm:p-4">
              <Package className="h-5 w-5 text-[#d455a9]" aria-hidden="true" />
              <p className="mt-2 text-[9px] font-bold uppercase tracking-wider text-slate-500 sm:mt-3 sm:text-[10px]">
                Pedidos
              </p>
              <p className="mt-1 text-xl font-bold text-slate-100 sm:text-2xl">
                {filteredOrders.length}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-2.5 shadow-sm sm:p-4">
              <Layers className="h-5 w-5 text-blue-400" aria-hidden="true" />
              <div className="mt-2 flex items-center gap-1.5 sm:mt-3">
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500 sm:text-[10px]">
                  Tipos de producto
                </p>
                <InfoPopover label="Ver tipos de producto">
                  {uniqueProducts.length === 0 ? (
                    <p className="text-slate-400">
                      No hay productos en el filtro actual.
                    </p>
                  ) : (
                    <>
                      <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Productos incluidos
                      </p>
                      <ul className="space-y-1.5">
                        {uniqueProducts.map((product) => (
                          <li key={product.productId} className="text-slate-300">
                            <span className="font-mono text-slate-500">
                              {product.code}
                            </span>{" "}
                            — {product.name}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </InfoPopover>
              </div>
              <p className="mt-1 text-xl font-bold text-slate-100 sm:text-2xl">
                {uniqueProducts.length}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-2.5 shadow-sm sm:p-4">
              <Package className="h-5 w-5 text-amber-400" aria-hidden="true" />
              <p className="mt-2 text-[9px] font-bold uppercase tracking-wider text-slate-500 sm:mt-3 sm:text-[10px]">
                Jabas
              </p>
              <p className="mt-1 text-xl font-bold text-slate-100 sm:text-2xl">
                {totalCrates}
              </p>
            </div>
            {showFinancials && (
              <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-2.5 shadow-sm sm:p-4">
                <TrendingUp className="h-5 w-5 text-emerald-400" aria-hidden="true" />
                <p className="mt-2 text-[9px] font-bold uppercase tracking-wider text-slate-500 sm:mt-3 sm:text-[10px]">
                  Referencia PEN
                </p>
                <p className="mt-1 whitespace-normal break-normal text-base font-bold leading-tight text-emerald-400 sm:text-lg">
                  {formatPen(referenceTotal)}
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm">
            <label className="relative min-w-0">
              <span className="sr-only">Buscar pedidos</span>
              <Search
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={
                  projection === "operational"
                    ? "Código, proveedor, producto o logística"
                    : "Código, proveedor o producto"
                }
                className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-10 pr-4 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Filtrar por fecha de despacho"
                className="flex flex-wrap gap-1.5"
              >
                {(Object.keys(DATE_FILTER_LABELS) as (keyof typeof DATE_FILTER_LABELS)[]).map(
                  (mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={dateFilterMode === mode}
                      onClick={() => {
                        setDateFilterMode(mode);
                        setSpecificDate("");
                      }}
                      className={`min-h-11 rounded-xl border px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] ${
                        dateFilterMode === mode
                          ? "border-[#971d75]/60 bg-[#971d75]/15 text-[#e17cbd]"
                          : "border-slate-700 text-slate-300 hover:border-[#971d75]/40 hover:text-[#e17cbd]"
                      }`}
                    >
                      {DATE_FILTER_LABELS[mode]}
                    </button>
                  ),
                )}
                <label className="relative">
                  <span className="sr-only">Fecha específica de despacho</span>
                  <input
                    type="date"
                    value={dateFilterMode === "specific" ? specificDate : ""}
                    onChange={(event) => {
                      const value = event.target.value;
                      setSpecificDate(value);
                      setDateFilterMode(value ? "specific" : "all");
                    }}
                    className={`min-h-11 rounded-xl border bg-slate-950 px-3 text-sm text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] ${
                      dateFilterMode === "specific"
                        ? "border-[#971d75]/60"
                        : "border-slate-700"
                    }`}
                  />
                </label>
              </div>

              <label>
                <span className="sr-only">Filtrar por estado</span>
                <select
                  value={statusFilter}
                  onChange={(event) => {
                    if (isStatusFilter(event.target.value)) {
                      setStatusFilter(event.target.value);
                    }
                  }}
                  className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] sm:w-auto"
                >
                  <option value="all">Todos los estados</option>
                  <option value="unrouted">Sin ruta</option>
                  <option value="scheduled">Programado</option>
                  <option value="partial">Parcial</option>
                  <option value="completed">Completado</option>
                  <option value="cancelled">Cancelado</option>
                </select>
              </label>

              <button
                type="button"
                onClick={resetFilters}
                disabled={!hasActiveFilters}
                className="min-h-11 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-400 transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
              >
                Limpiar filtros
              </button>
            </div>
          </div>

          {filteredOrders.length > 0 ? (
            <PurchaseOrderList
              orders={filteredOrders}
              projection={projection}
              showFinancials={showFinancials}
              buyerLockActive={buyerLockActive}
              onViewDetail={setSelectedOrderId}
              onEdit={commercialUi?.onEdit}
              onEditLogistics={logisticsUi?.onEditLogistics}
              onAssignRoute={assignRoutesEnabled ? openAssignRoute : undefined}
            />
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900 p-8 text-center">
              <FileSearch className="mx-auto h-8 w-8 text-slate-500" aria-hidden="true" />
              <h2 className="mt-3 text-base font-bold text-slate-200">
                Sin coincidencias
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Ajuste la búsqueda o los filtros para ver otros pedidos.
              </p>
            </div>
          )}
        </>
      )}

      {isInitialLoading && (
        <div
          role="status"
          className="flex min-h-[320px] items-center justify-center rounded-2xl border border-slate-800 bg-slate-900"
        >
          <div className="text-center">
            <RefreshCw className="mx-auto h-7 w-7 animate-spin text-[#d455a9]" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-slate-300">
              Cargando pedidos…
            </p>
          </div>
        </div>
      )}

      {isInitialError && (
        <div
          role="alert"
          className="flex min-h-[320px] items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/5 p-6 text-center"
        >
          <div>
            <AlertTriangle className="mx-auto h-8 w-8 text-red-400" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold text-slate-100">
              No se pudieron cargar los pedidos
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">
              {loadError}
            </p>
            <button
              type="button"
              onClick={refresh}
              className="mt-5 min-h-11 rounded-xl bg-[#971d75] px-5 text-xs font-bold text-white transition-colors hover:bg-[#801862] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            >
              Reintentar
            </button>
          </div>
        </div>
      )}

      {isEmpty && (
        <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-900 p-6 text-center">
          <div>
            <Package className="mx-auto h-9 w-9 text-slate-500" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold text-slate-200">
              Aún no hay pedidos
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              La lista está disponible y no contiene registros.
            </p>
          </div>
        </div>
      )}

      <PurchaseOrderDetailModal
        order={selectedOrder}
        projection={projection}
        showFinancials={showFinancials}
        buyerLockActive={buyerLockActive}
        onClose={closeDetail}
        onEdit={commercialUi?.onEdit ? (order) => {
          closeDetail();
          commercialUi.onEdit?.(order);
        } : undefined}
        onEditLogistics={logisticsUi?.onEditLogistics ? (order) => {
          closeDetail();
          logisticsUi.onEditLogistics?.(order);
        } : undefined}
        onAssignRoute={assignRoutesEnabled ? (order) => {
          closeDetail();
          openAssignRoute(order);
        } : undefined}
      />

      {assigningRouteOrder && (
        <AssignRouteModal
          order={assigningRouteOrder}
          onClose={closeAssignRoute}
          onCreated={handleRouteCreated}
        />
      )}
    </div>
  );

  const renderWithLogistics = (commercialUi: PurchaseOrderCommercialUi | null) => {
    if (!logisticsCatalogsEnabled) return renderPage(commercialUi, null);
    return (
      <PurchaseOrderLogisticsController
        commercialFormOpen={commercialUi?.isFormOpen ?? false}
        mutationsEnabled={logisticsCatalogsEnabled}
        onModalOpenChange={setLogisticsModalOpen}
        operationalHook={operationalHook}
      >
        {(logisticsUi) => renderPage(commercialUi, logisticsUi)}
      </PurchaseOrderLogisticsController>
    );
  };

  if (access.commercialCatalogsEnabled) {
    return (
      <PurchaseOrderCommercialController
        projection={projection}
        commercialHook={commercialHook}
        operationalHook={operationalHook}
        logisticsModalOpen={logisticsModalOpen}
      >
        {renderWithLogistics}
      </PurchaseOrderCommercialController>
    );
  }

  return renderWithLogistics(null);
}
