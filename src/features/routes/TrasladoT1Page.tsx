import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Package, RefreshCw } from "lucide-react";
import type { AuthUser } from "../../types";
import type { OperationalPurchaseOrder } from "../../types/purchaseOrdersCloud";
import { purchaseOrderAccessForUser } from "../purchaseOrders/purchaseOrderPermissions";
import { formatPurchaseOrderDate } from "../purchaseOrders/purchaseOrderUiAdapters";
import { useOperationalPurchaseOrders } from "../purchaseOrders/useOperationalPurchaseOrders";
import { AssignRouteModal } from "./AssignRouteModal";
import { canCreateRoutes, canViewRoutes } from "./routePermissions";
import type { RouteOperationalListItem } from "../../types/routesCloud";
import { useRoutesOperationalList } from "./useRoutesOperationalList";

interface TrasladoT1PageProps {
  currentUser: AuthUser | null;
}

// Mirrors the Routes Cloud contract's route_assigned_coverage() helper:
// cancelled/annulled routes never count toward an order's assigned crates.
const NON_ASSIGNING_ROUTE_STATUSES = new Set(["cancelled", "annulled"]);

type RowStatus = "sin_rutas" | "parcial" | "programado";

const ROW_STATUS_LABELS: Record<RowStatus, string> = {
  sin_rutas: "Sin rutas",
  parcial: "Parcialmente programado",
  programado: "Programado",
};

const ROW_STATUS_CLASSES: Record<RowStatus, string> = {
  sin_rutas: "border-slate-700 bg-slate-800 text-slate-300",
  parcial: "border-amber-500/20 bg-amber-500/15 text-amber-400",
  programado: "border-emerald-500/20 bg-emerald-500/15 text-emerald-400",
};

export function TrasladoT1Page({ currentUser }: TrasladoT1PageProps) {
  const navigate = useNavigate();
  const allowed = canViewRoutes(currentUser);
  const access = purchaseOrderAccessForUser(currentUser);
  const ordersHook = useOperationalPurchaseOrders({
    enabled: allowed && access.operationalReadEnabled,
  });
  const routesHook = useRoutesOperationalList(allowed);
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
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d455a9]">
            Supabase Cloud
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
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
              Cuando existan Pedidos de Compra Cloud, aparecerán aquí.
            </p>
          </div>
        </div>
      )}

      {isReady && (
        <TrasladoOrderTable
          orders={ordersHook.orders}
          routesByOrderId={routesByOrderId}
          assignRoutesEnabled={assignRoutesEnabled}
          onAssignRoute={setAssigningOrder}
          onGoToRoutes={() => navigate("/programacion")}
        />
      )}

      {assigningOrder && (
        <AssignRouteModal
          order={assigningOrder}
          onClose={() => setAssigningOrder(null)}
          onCreated={() => {
            setAssigningOrder(null);
            void ordersHook.refresh().catch(() => undefined);
            void routesHook.refresh().catch(() => undefined);
          }}
        />
      )}
    </div>
  );
}

function rowStatus(
  routes: RouteOperationalListItem[],
  pendingCrates: number,
): RowStatus {
  if (routes.length === 0) return "sin_rutas";
  return pendingCrates > 0 ? "parcial" : "programado";
}

interface TrasladoOrderTableProps {
  orders: OperationalPurchaseOrder[];
  routesByOrderId: ReadonlyMap<string, RouteOperationalListItem[]>;
  assignRoutesEnabled: boolean;
  onAssignRoute: (order: OperationalPurchaseOrder) => void;
  onGoToRoutes: () => void;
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
          const pending = Math.max(order.totalCrates - assigned, 0);
          const status = rowStatus(routes, pending);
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
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase ${ROW_STATUS_CLASSES[status]}`}
                >
                  {ROW_STATUS_LABELS[status]}
                </span>
              </div>

              <dl className="mt-4 grid grid-cols-3 gap-3 text-xs">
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
                        onClick={onGoToRoutes}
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
                    onClick={onGoToRoutes}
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
            const pending = Math.max(order.totalCrates - assigned, 0);
            const status = rowStatus(routes, pending);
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
                          onClick={onGoToRoutes}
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
                    className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase ${ROW_STATUS_CLASSES[status]}`}
                  >
                    {ROW_STATUS_LABELS[status]}
                  </span>
                </td>
                <td className="px-5 py-4 text-right">
                  <div className="flex flex-col items-end gap-1.5">
                    {routes.length > 0 && (
                      <button
                        type="button"
                        onClick={onGoToRoutes}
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
