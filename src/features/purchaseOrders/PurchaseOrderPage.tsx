import { useCallback, useMemo, useState } from "react";
import {
  AlertTriangle,
  FileSearch,
  Layers,
  Package,
  RefreshCw,
  Search,
  TrendingUp,
} from "lucide-react";
import type { AuthUser } from "../../types";
import type {
  CommercialPurchaseOrder,
  PurchaseOrderOperationalStatus,
} from "../../types/purchaseOrdersCloud";
import { PurchaseOrderDetailModal } from "./PurchaseOrderDetailModal";
import { PurchaseOrderList } from "./PurchaseOrderList";
import {
  canViewPurchaseOrders,
  purchaseOrderProjectionForUser,
} from "./purchaseOrderPermissions";
import { purchaseOrderLoadErrorMessage } from "./purchaseOrderMessages";
import {
  formatPen,
  normalizedPurchaseOrderSearch,
  purchaseOrderMatchesSearch,
} from "./purchaseOrderUiAdapters";
import { useCommercialPurchaseOrders } from "./useCommercialPurchaseOrders";
import { useOperationalPurchaseOrders } from "./useOperationalPurchaseOrders";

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

export function PurchaseOrderPage({ currentUser }: PurchaseOrderPageProps) {
  const projection = purchaseOrderProjectionForUser(currentUser);
  const commercialHook = useCommercialPurchaseOrders({
    enabled: projection === "commercial",
  });
  const operationalHook = useOperationalPurchaseOrders({
    enabled: projection === "operational",
  });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const activeHook =
    projection === "commercial"
      ? commercialHook
      : projection === "operational"
        ? operationalHook
        : null;
  const orders: readonly CommercialPurchaseOrder[] =
    activeHook?.orders ?? [];
  const normalizedSearch = normalizedPurchaseOrderSearch(search);
  const filteredOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          purchaseOrderMatchesSearch(order, normalizedSearch) &&
          (statusFilter === "all" ||
            order.operationalStatus === statusFilter),
      ),
    [normalizedSearch, orders, statusFilter],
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
    normalizedSearch !== "" || statusFilter !== "all";
  const totalCrates = orders.reduce(
    (total, order) => total + order.totalCrates,
    0,
  );
  const totalItems = orders.reduce(
    (total, order) => total + order.itemCount,
    0,
  );
  const referenceTotal = orders.reduce(
    (total, order) => total + order.referenceTotal,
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
            Su rol no tiene acceso a la lectura Cloud de Pedidos.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d455a9]">
            Supabase Cloud · Solo lectura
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
        <button
          type="button"
          onClick={refresh}
          disabled={activeHook.isLoading}
          className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] sm:self-auto"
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

      {activeHook.status === "error" && hasPreviousList && loadError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100 sm:flex-row sm:items-center sm:justify-between"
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
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-sm">
              <Package className="h-5 w-5 text-[#d455a9]" aria-hidden="true" />
              <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Pedidos
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-100">
                {orders.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-sm">
              <Layers className="h-5 w-5 text-blue-400" aria-hidden="true" />
              <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Líneas
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-100">
                {totalItems}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-sm">
              <Package className="h-5 w-5 text-amber-400" aria-hidden="true" />
              <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Jabas
              </p>
              <p className="mt-1 text-2xl font-bold text-slate-100">
                {totalCrates}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-sm">
              <TrendingUp className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Referencia PEN
              </p>
              <p className="mt-1 break-words text-lg font-bold text-emerald-400">
                {formatPen(referenceTotal)}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm sm:flex-row sm:items-center">
            <label className="relative min-w-0 flex-1">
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

          {filteredOrders.length > 0 ? (
            <PurchaseOrderList
              orders={filteredOrders}
              projection={projection}
              onViewDetail={setSelectedOrderId}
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
              Aún no hay pedidos Cloud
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
        onClose={closeDetail}
      />
    </div>
  );
}
