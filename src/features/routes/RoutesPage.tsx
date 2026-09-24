import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, ChevronDown, RefreshCw, Truck, X } from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import { useCreationSuccess } from "../../components/creationSuccess/CreationSuccessContext";
import type { AuthUser } from "../../types";
import type { OperationalPurchaseOrder } from "../../types/purchaseOrdersCloud";
import type { RouteOperationalStatus } from "../../types/routesCloud";
import { purchaseOrderAccessForUser } from "../purchaseOrders/purchaseOrderPermissions";
import { useOperationalPurchaseOrders } from "../purchaseOrders/useOperationalPurchaseOrders";
import { EditRouteModal } from "./EditRouteModal";
import { canEditRoutes, canViewRoutes } from "./routePermissions";
import { RouteDetailModal } from "./RouteDetailModal";
import { RouteList } from "./RouteList";
import { SupplierRouteMessagesModal } from "./SupplierRouteMessagesModal";
import { formatRouteDate, routeStatusLabel } from "./routeUiAdapters";
import {
  type RoutesOperationalListFilters,
  useRoutesOperationalList,
} from "./useRoutesOperationalList";

interface RoutesPageProps {
  currentUser: AuthUser | null;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ROUTE_STATUSES: RouteOperationalStatus[] = [
  "scheduled",
  "moving",
  "at_farm",
  "loading",
  "completed",
  "cancelled",
  "annulled",
];
const ROUTE_STATUS_SET: ReadonlySet<string> = new Set(ROUTE_STATUSES);

function readUuidParam(
  searchParams: URLSearchParams,
  key: string,
): string | null {
  const value = searchParams.get(key);
  if (!value || !UUID_PATTERN.test(value)) return null;
  return value;
}

function readStatusParam(
  searchParams: URLSearchParams,
): RouteOperationalStatus | null {
  const value = searchParams.get("status");
  if (!value || !ROUTE_STATUS_SET.has(value)) return null;
  return value as RouteOperationalStatus;
}

function readDateParam(
  searchParams: URLSearchParams,
  key: string,
): string | null {
  const value = searchParams.get(key);
  if (!value || !DATE_PATTERN.test(value)) return null;
  return value;
}

export function RoutesPage({ currentUser }: RoutesPageProps) {
  const { showSuccess: showCreationSuccess } = useCreationSuccess();
  const allowed = canViewRoutes(currentUser);
  const purchaseOrderAccess = purchaseOrderAccessForUser(currentUser);
  const [searchParams, setSearchParams] = useSearchParams();

  const purchaseOrderId = readUuidParam(searchParams, "purchase_order_id");
  const statusFilter = readStatusParam(searchParams);
  const routeDateFrom = readDateParam(searchParams, "route_date_from");
  const routeDateTo = readDateParam(searchParams, "route_date_to");
  const hasActiveFilters = Boolean(
    purchaseOrderId || statusFilter || routeDateFrom || routeDateTo,
  );

  const filters: RoutesOperationalListFilters = {
    purchaseOrderId,
    status: statusFilter,
    routeDateFrom,
    routeDateTo,
  };

  const {
    items,
    pagination,
    status,
    error,
    isLoading,
    isLoadingMore,
    hasLoaded,
    refresh,
    loadMore,
  } = useRoutesOperationalList(allowed, filters);

  const ordersHook = useOperationalPurchaseOrders({
    enabled: allowed && purchaseOrderAccess.operationalReadEnabled,
  });

  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [showSupplierMessages, setShowSupplierMessages] = useState(false);
  const canEdit = canEditRoutes(currentUser);
  const supplierMessageInitialDate =
    routeDateFrom && routeDateFrom === routeDateTo
      ? routeDateFrom
      : localToday();

  // Opens the Route named by a notification's "Ver ruta" link
  // (/programacion?route_id=<uuid>) as soon as it lands here, independent of
  // whatever filters are currently visible - RouteDetailModal fetches the
  // Route by id directly, it doesn't need it present in the filtered list.
  // Drops the query param afterward so a manual refresh doesn't reopen it.
  useEffect(() => {
    const requestedRouteId = readUuidParam(searchParams, "route_id");
    if (!requestedRouteId) return;
    setSelectedRouteId(requestedRouteId);
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.delete("route_id");
        return next;
      },
      { replace: true },
    );
  }, [searchParams]);

  const selectedOrder = useMemo(
    () =>
      purchaseOrderId
        ? (ordersHook.orders.find(
            (order) => order.supabaseId === purchaseOrderId,
          ) ?? null)
        : null,
    [purchaseOrderId, ordersHook.orders],
  );

  const setParam = (key: string, value: string | null) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  };

  const clearFilters = () => setSearchParams(new URLSearchParams());

  if (!allowed) {
    return (
      <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center">
        <div>
          <AlertTriangle className="mx-auto h-8 w-8 text-amber-400" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-bold text-slate-100">
            Rutas no disponible
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Su rol no tiene acceso a la Programación de Rutas.
          </p>
        </div>
      </div>
    );
  }

  const isInitialLoading = !hasLoaded && status === "loading";
  const isInitialError = status === "error" && !hasLoaded;
  const isEmptyUnfiltered = hasLoaded && items.length === 0 && !hasActiveFilters;
  const isEmptyFiltered = hasLoaded && items.length === 0 && hasActiveFilters;
  const refresh_ = () => {
    void refresh();
  };

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Programación de rutas
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {selectedOrder
              ? `Mostrando rutas de ${selectedOrder.code}`
              : "Listado operativo de rutas."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 self-start sm:self-auto">
          {canEdit && (
            <button
              type="button"
              onClick={() => setShowSupplierMessages(true)}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#971d75] px-4 text-xs font-bold text-white transition-colors hover:bg-[#801862] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            >
              Mensajes a proveedores
            </button>
          )}
          <button
            type="button"
            onClick={refresh_}
            disabled={isLoading}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
          >
            <RefreshCw
              className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {isLoading && hasLoaded ? "Actualizando" : "Actualizar"}
          </button>
        </div>
      </div>

      <RouteFilterBar
        purchaseOrders={ordersHook.orders}
        selectedOrder={selectedOrder}
        purchaseOrderId={purchaseOrderId}
        status={statusFilter}
        routeDateFrom={routeDateFrom}
        routeDateTo={routeDateTo}
        hasActiveFilters={hasActiveFilters}
        onChangePurchaseOrder={(value) => setParam("purchase_order_id", value)}
        onChangeStatus={(value) => setParam("status", value)}
        onChangeDateFrom={(value) => setParam("route_date_from", value)}
        onChangeDateTo={(value) => setParam("route_date_to", value)}
        onClear={clearFilters}
      />

      {status === "error" && hasLoaded && error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{error.message} Se conserva la última lista disponible.</span>
          <button
            type="button"
            onClick={refresh_}
            className="min-h-11 rounded-lg border border-amber-400/30 px-3 text-xs font-bold hover:bg-amber-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            Reintentar
          </button>
        </div>
      )}

      {isInitialLoading && (
        <div
          role="status"
          className="flex min-h-[320px] items-center justify-center rounded-2xl border border-slate-800 bg-slate-900"
        >
          <div className="text-center">
            <RefreshCw className="mx-auto h-7 w-7 animate-spin text-[#d455a9]" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-slate-300">
              Cargando rutas…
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
              No se pudieron cargar las rutas
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">
              {error?.message}
            </p>
            <button
              type="button"
              onClick={refresh_}
              className="mt-5 min-h-11 rounded-xl bg-[#971d75] px-5 text-xs font-bold text-white transition-colors hover:bg-[#801862] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            >
              Reintentar
            </button>
          </div>
        </div>
      )}

      {isEmptyUnfiltered && (
        <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-900 p-6 text-center">
          <div>
            <Truck className="mx-auto h-9 w-9 text-slate-500" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold text-slate-200">
              No hay rutas registradas todavía
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Cuando se creen Rutas, aparecerán aquí.
            </p>
          </div>
        </div>
      )}

      {isEmptyFiltered && (
        <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-900 p-6 text-center">
          <div>
            <Truck className="mx-auto h-9 w-9 text-slate-500" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold text-slate-200">
              No hay rutas que coincidan con los filtros seleccionados.
            </h2>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-5 min-h-11 rounded-xl border border-slate-700 px-5 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            >
              Limpiar filtros
            </button>
          </div>
        </div>
      )}

      {!isInitialLoading && !isInitialError && items.length > 0 && (
        <>
          <RouteList
            items={items}
            onViewDetail={setSelectedRouteId}
            canEdit={canEdit}
            onEdit={setEditingRouteId}
          />

          {pagination?.hasMore && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={isLoadingMore}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-700 px-5 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
              >
                <ChevronDown
                  className={`h-4 w-4 ${isLoadingMore ? "animate-bounce" : ""}`}
                  aria-hidden="true"
                />
                {isLoadingMore ? "Cargando…" : "Cargar más"}
              </button>
            </div>
          )}
        </>
      )}

      <RouteDetailModal
        routeId={selectedRouteId}
        currentUser={currentUser}
        onClose={() => setSelectedRouteId(null)}
        canEdit={canEdit}
        onEdit={(routeId) => {
          setSelectedRouteId(null);
          setEditingRouteId(routeId);
        }}
        onTerminalTransition={refresh_}
      />

      {editingRouteId && (
        <EditRouteModal
          routeId={editingRouteId}
          onClose={() => setEditingRouteId(null)}
          onUpdated={() => {
            // Called only after updateRoute has actually resolved
            // successfully (never on error/requires_confirmation) - see
            // EditRouteModal.handleSave. showCreationSuccess is the global,
            // app-root-mounted confirmation (main.tsx), so it keeps
            // rendering after EditRouteModal unmounts below.
            setEditingRouteId(null);
            refresh_();
            showCreationSuccess({
              title: "Cambios guardados correctamente",
              message: "La ruta fue actualizada correctamente.",
            });
          }}
        />
      )}

      {showSupplierMessages && canEdit && (
        <SupplierRouteMessagesModal
          initialDate={supplierMessageInitialDate}
          orders={ordersHook.orders}
          getOrderById={ordersHook.getById}
          onClose={() => setShowSupplierMessages(false)}
        />
      )}
    </div>
  );
}

function localToday(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

interface RouteFilterBarProps {
  purchaseOrders: OperationalPurchaseOrder[];
  selectedOrder: OperationalPurchaseOrder | null;
  purchaseOrderId: string | null;
  status: RouteOperationalStatus | null;
  routeDateFrom: string | null;
  routeDateTo: string | null;
  hasActiveFilters: boolean;
  onChangePurchaseOrder: (value: string | null) => void;
  onChangeStatus: (value: string | null) => void;
  onChangeDateFrom: (value: string | null) => void;
  onChangeDateTo: (value: string | null) => void;
  onClear: () => void;
}

function RouteFilterBar({
  purchaseOrders,
  selectedOrder,
  purchaseOrderId,
  status,
  routeDateFrom,
  routeDateTo,
  hasActiveFilters,
  onChangePurchaseOrder,
  onChangeStatus,
  onChangeDateFrom,
  onChangeDateTo,
  onClear,
}: RouteFilterBarProps) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm">
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end">
        <label className="flex min-w-[220px] flex-1 flex-col gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Pedido
          </span>
          <SearchableSelect
            value={purchaseOrderId ?? ""}
            onChange={(value) => onChangePurchaseOrder(value || null)}
            placeholder="Todos los pedidos"
            options={purchaseOrders.map((order) => ({
              value: order.supabaseId,
              label: `${order.code} · ${order.supplierName}`,
              searchText: `${order.code} ${order.destination ?? ""}`,
            }))}
            className="min-h-11 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
          />
        </label>

        <label className="flex min-w-[180px] flex-1 flex-col gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Estado
          </span>
          <select
            value={status ?? ""}
            onChange={(event) => onChangeStatus(event.target.value || null)}
            className="min-h-11 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
          >
            <option value="">Todos los estados</option>
            {ROUTE_STATUSES.map((value) => (
              <option key={value} value={value}>
                {routeStatusLabel(value)}
              </option>
            ))}
          </select>
        </label>

        <label className="flex min-w-[150px] flex-col gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Desde
          </span>
          <input
            type="date"
            value={routeDateFrom ?? ""}
            onChange={(event) => onChangeDateFrom(event.target.value || null)}
            className="min-h-11 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
          />
        </label>

        <label className="flex min-w-[150px] flex-col gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Hasta
          </span>
          <input
            type="date"
            value={routeDateTo ?? ""}
            onChange={(event) => onChangeDateTo(event.target.value || null)}
            className="min-h-11 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
          />
        </label>

        <button
          type="button"
          onClick={onClear}
          disabled={!hasActiveFilters}
          className="min-h-11 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-400 transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
        >
          Limpiar filtros
        </button>
      </div>

      {hasActiveFilters && (
        <div className="flex flex-wrap gap-2">
          {purchaseOrderId && (
            <FilterChip
              label={`Pedido: ${selectedOrder?.code ?? "cargando…"}`}
              onRemove={() => onChangePurchaseOrder(null)}
            />
          )}
          {status && (
            <FilterChip
              label={`Estado: ${routeStatusLabel(status)}`}
              onRemove={() => onChangeStatus(null)}
            />
          )}
          {routeDateFrom && (
            <FilterChip
              label={`Desde: ${formatRouteDate(routeDateFrom)}`}
              onRemove={() => onChangeDateFrom(null)}
            />
          )}
          {routeDateTo && (
            <FilterChip
              label={`Hasta: ${formatRouteDate(routeDateTo)}`}
              onRemove={() => onChangeDateTo(null)}
            />
          )}
        </div>
      )}
    </div>
  );
}

function FilterChip({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onRemove}
      className="inline-flex items-center gap-1.5 rounded-full border border-[#971d75]/30 bg-[#971d75]/10 px-3 py-1 text-[11px] font-bold text-[#e17cbd] transition-colors hover:bg-[#971d75]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
    >
      {label}
      <X className="h-3 w-3" aria-hidden="true" />
    </button>
  );
}
