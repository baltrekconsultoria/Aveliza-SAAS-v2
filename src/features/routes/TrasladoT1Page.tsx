import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Package, RefreshCw, Search } from "lucide-react";
import type { AuthUser } from "../../types";
import type {
  OperationalPurchaseOrder,
  PurchaseOrderItemCoverage,
  PurchaseOrderOperationalStatus,
} from "../../types/purchaseOrdersCloud";
import { purchaseOrderAccessForUser } from "../purchaseOrders/purchaseOrderPermissions";
import {
  addIsoDays,
  formatPurchaseOrderDate,
  normalizedPurchaseOrderSearch,
  purchaseOrderMatchesSearch,
  purchaseOrderStatusClasses,
  purchaseOrderStatusLabel,
  purchaseOrderTodayIsoDate,
} from "../purchaseOrders/purchaseOrderUiAdapters";
import { useOperationalPurchaseOrders } from "../purchaseOrders/useOperationalPurchaseOrders";
import { useCreationSuccess } from "../../components/creationSuccess/CreationSuccessContext";
import { AssignRouteModal } from "./AssignRouteModal";
import { canCreateRoutes, canViewRoutes } from "./routePermissions";
import type { RouteOperationalListItem } from "../../types/routesCloud";
import {
  NO_ROUTE_FILTERS,
  useRoutesOperationalList,
} from "./useRoutesOperationalList";

interface TrasladoT1PageProps {
  currentUser: AuthUser | null;
}

// Mirrors the status set PurchaseOrderPage already filters on (Compras MP) -
// no new operational statuses are introduced here.
type TrasladoStatusFilter = PurchaseOrderOperationalStatus | "all";

function isTrasladoStatusFilter(value: string): value is TrasladoStatusFilter {
  return (
    value === "all" ||
    value === "unrouted" ||
    value === "scheduled" ||
    value === "partial" ||
    value === "completed" ||
    value === "cancelled"
  );
}

type TrasladoDateFilterMode = "all" | "today" | "tomorrow" | "specific";

const TRASLADO_DATE_FILTER_LABELS: Record<
  Exclude<TrasladoDateFilterMode, "specific">,
  string
> = {
  all: "Todos",
  today: "Hoy",
  tomorrow: "Mañana",
};

// Mirrors the Routes Cloud contract's route_assigned_coverage() helper:
// cancelled/annulled routes never count toward an order's assigned crates.
const NON_ASSIGNING_ROUTE_STATUSES = new Set(["cancelled", "annulled"]);

// "Real confirmado" only reflects Routes that have finished loading
// (route.departed_farm_at set, i.e. finish_loading_and_depart already ran);
// stillInProgress is the remainder of effective coverage still resting on
// planned assignment for Routes not there yet.
function stillInProgressCrates(order: OperationalPurchaseOrder): number {
  return Math.max(
    order.effectiveCoveredCratesTotal - order.confirmedActualCratesTotal,
    0,
  );
}

function collectionVarianceLabel(varianceCrates: number): string {
  if (varianceCrates < 0) return `Faltan ${Math.abs(varianceCrates)} jabas`;
  if (varianceCrates > 0) return `Exceso ${varianceCrates} jabas`;
  return "Sin diferencia";
}

function collectionVarianceClasses(varianceCrates: number): string {
  if (varianceCrates < 0) return "text-red-400";
  if (varianceCrates > 0) return "text-amber-400";
  return "text-slate-500";
}

function itemCoverageTooltip(
  order: OperationalPurchaseOrder,
): string | undefined {
  const measured = order.itemCoverage.filter(
    (coverage) => coverage.confirmedAssignedCrates > 0,
  );
  if (order.items.length <= 1 || measured.length === 0) return undefined;
  const byId = new Map(order.items.map((item) => [item.id, item.productName]));
  return measured
    .map((coverage: PurchaseOrderItemCoverage) => {
      const name = byId.get(coverage.purchaseOrderItemId) ?? "Producto";
      return `${name}: ${collectionVarianceLabel(coverage.collectionVarianceCrates)}`;
    })
    .join(" · ");
}

export function TrasladoT1Page({ currentUser }: TrasladoT1PageProps) {
  const navigate = useNavigate();
  const { showSuccess: showCreationSuccess } = useCreationSuccess();
  const allowed = canViewRoutes(currentUser);
  const access = purchaseOrderAccessForUser(currentUser);
  const ordersHook = useOperationalPurchaseOrders({
    enabled: allowed && access.operationalReadEnabled,
  });
  const routesHook = useRoutesOperationalList(allowed, NO_ROUTE_FILTERS);
  const assignRoutesEnabled = canCreateRoutes(currentUser);
  const [assigningOrder, setAssigningOrder] =
    useState<OperationalPurchaseOrder | null>(null);

  const routesByOrderId = useMemo(() => {
    const map = new Map<string, RouteOperationalListItem[]>();
    for (const route of routesHook.items) {
      const list = map.get(route.purchaseOrderId) ?? [];
      list.push(route);
      map.set(route.purchaseOrderId, list);
    }
    return map;
  }, [routesHook.items]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<TrasladoStatusFilter>("all");
  const [dateFilterMode, setDateFilterMode] = useState<TrasladoDateFilterMode>("all");
  const [specificDate, setSpecificDate] = useState("");

  // Reuses Compras MP's field-matching search (code/proveedor/producto/
  // granja/transportista/destino) and additionally matches assigned route
  // codes (RT-...), which only exist on this screen's routesByOrderId join.
  const filteredOrders = useMemo(() => {
    const normalizedSearch = normalizedPurchaseOrderSearch(search);
    const today = purchaseOrderTodayIsoDate();
    const tomorrow = addIsoDays(today, 1);
    const activeDateValue =
      dateFilterMode === "today"
        ? today
        : dateFilterMode === "tomorrow"
          ? tomorrow
          : dateFilterMode === "specific" && specificDate
            ? specificDate
            : null;
    return ordersHook.orders.filter((order) => {
      if (statusFilter !== "all" && order.operationalStatus !== statusFilter) {
        return false;
      }
      if (activeDateValue !== null && order.dispatchDate !== activeDateValue) {
        return false;
      }
      if (!normalizedSearch) return true;
      if (purchaseOrderMatchesSearch(order, normalizedSearch)) return true;
      const routes = routesByOrderId.get(order.supabaseId) ?? [];
      return routes.some((route) =>
        normalizedPurchaseOrderSearch(route.code).includes(normalizedSearch),
      );
    });
  }, [
    dateFilterMode,
    ordersHook.orders,
    routesByOrderId,
    search,
    specificDate,
    statusFilter,
  ]);

  const hasActiveFilters =
    normalizedPurchaseOrderSearch(search) !== "" ||
    statusFilter !== "all" ||
    dateFilterMode !== "all";

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setDateFilterMode("all");
    setSpecificDate("");
  };

  if (!allowed) {
    return (
      <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center">
        <div>
          <AlertTriangle className="mx-auto h-8 w-8 text-amber-400" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-bold text-slate-100">
            Traslado T1 no disponible
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Su rol no tiene acceso a Traslado T1.
          </p>
        </div>
      </div>
    );
  }

  const isInitialLoading =
    (!ordersHook.hasLoaded && ordersHook.status !== "error") ||
    (!routesHook.hasLoaded && routesHook.status !== "error");
  const isInitialError =
    (ordersHook.status === "error" && !ordersHook.hasLoaded) ||
    (routesHook.status === "error" && !routesHook.hasLoaded);
  const errorMessage =
    ordersHook.status === "error" && !ordersHook.hasLoaded
      ? ordersHook.error?.message
      : routesHook.error?.message;
  const isEmpty =
    ordersHook.hasLoaded &&
    routesHook.hasLoaded &&
    ordersHook.orders.length === 0;
  const isReady =
    ordersHook.hasLoaded && routesHook.hasLoaded && !isEmpty;

  const refresh = () => {
    void ordersHook.refresh().catch(() => undefined);
    void routesHook.refresh().catch(() => undefined);
  };

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Traslado T1
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Estado de programación de Rutas por Pedido de Compra.
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={ordersHook.isLoading || routesHook.isLoading}
          className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] sm:self-auto"
        >
          <RefreshCw
            className={`h-4 w-4 ${ordersHook.isLoading || routesHook.isLoading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Actualizar
        </button>
      </div>

      {isInitialLoading && (
        <div
          role="status"
          className="flex min-h-[320px] items-center justify-center rounded-2xl border border-slate-800 bg-slate-900"
        >
          <div className="text-center">
            <RefreshCw className="mx-auto h-7 w-7 animate-spin text-[#d455a9]" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-slate-300">
              Cargando pedidos y rutas…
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
              No se pudo cargar Traslado T1
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">
              {errorMessage}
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
              No hay pedidos pendientes de programación
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Cuando existan Pedidos de Compra, aparecerán aquí.
            </p>
          </div>
        </div>
      )}

      {isReady && (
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
              placeholder="Buscar pedido, proveedor, destino o ruta…"
              className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-10 pr-4 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Filtrar por fecha de despacho"
              className="flex flex-wrap gap-1.5"
            >
              {(
                Object.keys(TRASLADO_DATE_FILTER_LABELS) as Array<
                  keyof typeof TRASLADO_DATE_FILTER_LABELS
                >
              ).map((mode) => (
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
                  {TRASLADO_DATE_FILTER_LABELS[mode]}
                </button>
              ))}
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
                  if (isTrasladoStatusFilter(event.target.value)) {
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
      )}

      {isReady && filteredOrders.length === 0 && (
        <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-900 p-6 text-center">
          <p className="text-sm text-slate-400">
            No se encontraron pedidos con los filtros seleccionados.
          </p>
        </div>
      )}

      {isReady && filteredOrders.length > 0 && (
        <TrasladoOrderTable
          orders={filteredOrders}
          routesByOrderId={routesByOrderId}
          assignRoutesEnabled={assignRoutesEnabled}
          onAssignRoute={setAssigningOrder}
          onGoToRoutes={(purchaseOrderId) =>
            navigate(`/programacion?purchase_order_id=${purchaseOrderId}`)
          }
        />
      )}

      {assigningOrder && (
        <AssignRouteModal
          order={assigningOrder}
          onClose={() => setAssigningOrder(null)}
          onCreated={(route) => {
            setAssigningOrder(null);
            void ordersHook.refresh().catch(() => undefined);
            void routesHook.refresh().catch(() => undefined);
            showCreationSuccess({
              title: "Ruta creada correctamente",
              message: `${route.code} fue programada con éxito.`,
              actionLabel: "Ir a Programación T1",
              onAction: () => navigate("/programacion"),
            });
          }}
        />
      )}
    </div>
  );
}

interface TrasladoOrderTableProps {
  orders: OperationalPurchaseOrder[];
  routesByOrderId: ReadonlyMap<string, RouteOperationalListItem[]>;
  assignRoutesEnabled: boolean;
  onAssignRoute: (order: OperationalPurchaseOrder) => void;
  onGoToRoutes: (purchaseOrderId: string) => void;
}

function TrasladoOrderTable({
  orders,
  routesByOrderId,
  assignRoutesEnabled,
  onAssignRoute,
  onGoToRoutes,
}: TrasladoOrderTableProps) {
  return (
    <>
      <div className="space-y-3 lg:hidden">
        {orders.map((order) => {
          const routes = routesByOrderId.get(order.supabaseId) ?? [];
          const assigned = routes
            .filter((route) => !NON_ASSIGNING_ROUTE_STATUSES.has(route.status))
            .reduce((total, route) => total + route.assignedCratesTotal, 0);
          const pending = order.pendingEffectiveCratesTotal;
          const stillInProgress = stillInProgressCrates(order);
          const tooltip = itemCoverageTooltip(order);
          return (
            <article
              key={order.supabaseId}
              className="rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-bold text-[#d455a9]">
                    {order.code}
                  </p>
                  <h3 className="mt-1 truncate text-sm font-bold text-slate-200">
                    {order.supplierName}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatPurchaseOrderDate(order.dispatchDate)} ·{" "}
                    {order.destination ?? "Sin destino"}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase ${purchaseOrderStatusClasses(order.operationalStatus)}`}
                >
                  {purchaseOrderStatusLabel(order.operationalStatus)}
                </span>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div>
                  <dt className="text-slate-500">Total pedido</dt>
                  <dd className="mt-1 font-semibold text-slate-200">
                    {order.totalCrates}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Ya programado</dt>
                  <dd className="mt-1 text-slate-300">{assigned}</dd>
                </div>
                <div title={tooltip}>
                  <dt className="text-slate-500">Real confirmado</dt>
                  <dd className="mt-1 text-slate-300">
                    {order.confirmedActualCratesTotal}
                    {order.confirmedAssignedCratesTotal > 0 && (
                      <span
                        className={`ml-1 font-bold ${collectionVarianceClasses(order.collectionVarianceCratesTotal)}`}
                      >
                        ({collectionVarianceLabel(order.collectionVarianceCratesTotal)})
                      </span>
                    )}
                  </dd>
                  {stillInProgress > 0 && (
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      {stillInProgress} jabas aún en ejecución
                    </p>
                  )}
                </div>
                <div>
                  <dt className="text-slate-500">Pendiente</dt>
                  <dd
                    className={`mt-1 font-bold ${pending > 0 ? "text-amber-400" : "text-slate-500"}`}
                  >
                    {pending}
                  </dd>
                </div>
              </dl>

              <div className="mt-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Rutas asignadas
                </p>
                {routes.length > 0 ? (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {routes.map((route) => (
                      <button
                        key={route.supabaseId}
                        type="button"
                        onClick={() => onGoToRoutes(order.supabaseId)}
                        className="rounded border border-blue-500/20 bg-blue-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-400 transition-colors hover:bg-blue-500/20"
                      >
                        {route.code}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-slate-600">—</p>
                )}
              </div>

              <div className="mt-4 flex flex-col gap-2">
                {routes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onGoToRoutes(order.supabaseId)}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                  >
                    Ver rutas
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onAssignRoute(order)}
                  disabled={!assignRoutesEnabled || pending <= 0}
                  title={
                    pending <= 0
                      ? "El Pedido ya está completamente programado."
                      : undefined
                  }
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#971d75]/40 bg-[#971d75]/10 px-4 text-xs font-bold text-[#e17cbd] transition-colors hover:bg-[#971d75]/20 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                >
                  {routes.length > 0 ? "+ Añadir ruta" : "Asignar ruta"}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <div className="hidden overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900 shadow-sm lg:block">
      <table className="w-full min-w-[1240px] border-collapse text-left">
        <thead>
          <tr className="border-b border-slate-800 bg-slate-950 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <th className="px-5 py-4">Pedido</th>
            <th className="px-5 py-4">Fecha</th>
            <th className="px-5 py-4">Proveedor</th>
            <th className="px-5 py-4">Destino</th>
            <th className="px-5 py-4 text-right">Total pedido</th>
            <th className="px-5 py-4 text-right">Ya programado</th>
            <th className="px-5 py-4 text-right">Real confirmado</th>
            <th className="px-5 py-4 text-right">Pendiente</th>
            <th className="px-5 py-4">Rutas asignadas</th>
            <th className="px-5 py-4 text-center">Estado</th>
            <th className="px-5 py-4 text-right">Acción</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800 text-xs">
          {orders.map((order) => {
            const routes = routesByOrderId.get(order.supabaseId) ?? [];
            const assigned = routes
              .filter((route) => !NON_ASSIGNING_ROUTE_STATUSES.has(route.status))
              .reduce((total, route) => total + route.assignedCratesTotal, 0);
            const pending = order.pendingEffectiveCratesTotal;
            const stillInProgress = stillInProgressCrates(order);
            const tooltip = itemCoverageTooltip(order);
            return (
              <tr
                key={order.supabaseId}
                className="transition-colors hover:bg-slate-800/40"
              >
                <td className="px-5 py-4 font-mono font-bold text-[#d455a9]">
                  {order.code}
                </td>
                <td className="px-5 py-4 text-slate-400">
                  {formatPurchaseOrderDate(order.dispatchDate)}
                </td>
                <td className="max-w-[200px] truncate px-5 py-4 text-slate-200">
                  {order.supplierName}
                </td>
                <td className="max-w-[160px] truncate px-5 py-4 text-slate-400">
                  {order.destination ?? "Sin destino"}
                </td>
                <td className="px-5 py-4 text-right font-semibold text-slate-200">
                  {order.totalCrates} Jabas
                </td>
                <td className="px-5 py-4 text-right text-slate-300">
                  {assigned} Jabas
                </td>
                <td className="px-5 py-4 text-right" title={tooltip}>
                  <span className="text-slate-300">
                    {order.confirmedActualCratesTotal} Jabas
                  </span>
                  {order.confirmedAssignedCratesTotal > 0 && (
                    <p
                      className={`text-[10px] font-bold ${collectionVarianceClasses(order.collectionVarianceCratesTotal)}`}
                    >
                      {collectionVarianceLabel(order.collectionVarianceCratesTotal)}
                    </p>
                  )}
                  {stillInProgress > 0 && (
                    <p className="text-[10px] text-slate-500">
                      {stillInProgress} en ejecución
                    </p>
                  )}
                </td>
                <td className="px-5 py-4 text-right">
                  <span
                    className={`font-bold ${pending > 0 ? "text-amber-400" : "text-slate-500"}`}
                  >
                    {pending} Jabas
                  </span>
                </td>
                <td className="px-5 py-4">
                  {routes.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {routes.map((route) => (
                        <button
                          key={route.supabaseId}
                          type="button"
                          onClick={() => onGoToRoutes(order.supabaseId)}
                          className="rounded border border-blue-500/20 bg-blue-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-400 transition-colors hover:bg-blue-500/20"
                          title="Ver en Programación T1"
                        >
                          {route.code}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span className="text-slate-600">—</span>
                  )}
                </td>
                <td className="px-5 py-4 text-center">
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase ${purchaseOrderStatusClasses(order.operationalStatus)}`}
                  >
                    {purchaseOrderStatusLabel(order.operationalStatus)}
                  </span>
                </td>
                <td className="px-5 py-4 text-right">
                  <div className="flex flex-col items-end gap-1.5">
                    {routes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onGoToRoutes(order.supabaseId)}
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-700 px-3 text-[11px] font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                      >
                        Ver rutas
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onAssignRoute(order)}
                      disabled={!assignRoutesEnabled || pending <= 0}
                      title={
                        pending <= 0
                          ? "El Pedido ya está completamente programado."
                          : undefined
                      }
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#971d75]/40 bg-[#971d75]/10 px-3 text-[11px] font-bold text-[#e17cbd] transition-colors hover:bg-[#971d75]/20 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                    >
                      {routes.length > 0 ? "+ Añadir ruta" : "Asignar ruta"}
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </>
  );
}
