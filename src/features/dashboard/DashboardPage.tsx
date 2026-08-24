import { useNavigate } from "react-router-dom";
import { AlertTriangle, Briefcase, Plus, RefreshCw, Truck, Users } from "lucide-react";
import type { AuthUser } from "../../types";
import { isAdmin, isProgrammer } from "../../config/roles";
import { pathForModule } from "../routing/moduleRoutes";
import { useDashboardData } from "./useDashboardData";
import type { DashboardRouteRow } from "./dashboardRepository";
import { currentMonthLabel, formatCount, formatKilometers, formatLiters } from "./dashboardUiAdapters";
import { displayOrDash, formatRouteDate, routeStatusLabel } from "../routes/routeUiAdapters";

interface DashboardPageProps {
  currentUser: AuthUser | null;
}

function statusBadgeClasses(status: DashboardRouteRow["status"]): string {
  switch (status) {
    case "completed":
      return "border-emerald-500/20 bg-emerald-500/15 text-emerald-400";
    case "cancelled":
    case "annulled":
      return "border-red-500/20 bg-red-500/15 text-red-400";
    case "moving":
    case "at_farm":
    case "loading":
      return "border-blue-500/20 bg-blue-500/15 text-blue-400";
    case "scheduled":
    default:
      return "border-slate-700 bg-slate-800 text-slate-300";
  }
}

function KpiCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-800 bg-slate-900 p-3 shadow-sm sm:p-5">
      <p className="text-[9px] font-bold uppercase tracking-widest text-slate-500 sm:text-[10px]">{label}</p>
      <p className="mt-2 text-2xl font-bold text-slate-200 sm:text-3xl">{value}</p>
      {hint && <p className="mt-2 text-[10px] text-slate-500 font-medium">{hint}</p>}
    </div>
  );
}

function RestrictedAction({ label, icon: Icon }: { label: string; icon: typeof Plus }) {
  return (
    <div
      className="w-full min-h-11 py-2.5 border border-slate-800/50 bg-slate-950/20 text-slate-500 font-semibold rounded-xl text-xs flex items-center justify-center gap-2 select-none"
      title="Acción restringida para tu rol"
    >
      <Icon className="w-4 h-4 text-slate-600" aria-hidden="true" />
      {label} (Restringido)
    </div>
  );
}

export function DashboardPage({ currentUser }: DashboardPageProps) {
  const navigate = useNavigate();
  const role = currentUser?.role ?? null;
  const { data, status, error, isLoading, isRefreshing, hasLoaded, refresh } = useDashboardData(Boolean(role), role);

  const admin = isAdmin(role);
  const programmer = isProgrammer(role);

  const goToModule = (moduleId: string) => {
    const path = pathForModule(moduleId);
    if (path) navigate(path);
  };

  const openRouteDetail = (routeId: string) => {
    const path = pathForModule("programacion");
    if (path) navigate(`${path}?route_id=${routeId}`);
  };

  return (
    <div className="flex flex-col gap-6 sm:gap-8 animate-fadeIn">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-200">Panel de Control</h1>
          <p className="text-slate-400 text-sm mt-1">Resumen operativo de compras, rutas y flota.</p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={isLoading || isRefreshing}
          className="min-h-11 self-start px-4 py-2 bg-blue-600 hover:bg-blue-600/90 transition-colors text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-md disabled:cursor-wait disabled:opacity-70 sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading || isRefreshing ? "animate-spin" : ""}`} aria-hidden="true" />
          {isRefreshing ? "Actualizando" : "Refrescar"}
        </button>
      </div>

      {isLoading && !hasLoaded && (
        <div
          role="status"
          className="flex min-h-[280px] items-center justify-center rounded-2xl border border-slate-800 bg-slate-900"
        >
          <div className="text-center">
            <RefreshCw className="mx-auto h-7 w-7 animate-spin text-blue-500" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-slate-300">Cargando panel…</p>
          </div>
        </div>
      )}

      {status === "error" && !hasLoaded && (
        <div
          role="alert"
          className="flex min-h-[280px] flex-col items-center justify-center gap-3 rounded-2xl border border-red-500/30 bg-red-500/5 p-6 text-center"
        >
          <AlertTriangle className="h-8 w-8 text-red-400" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-200">No se pudo cargar el Panel de Control.</p>
          <p className="max-w-md text-xs text-slate-400">{error}</p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="mt-2 min-h-11 rounded-xl bg-blue-600 px-5 text-xs font-bold text-white hover:bg-blue-600/90"
          >
            Reintentar
          </button>
        </div>
      )}

      {data && (
        <>
          {status === "error" && (
            <div
              role="alert"
              className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs font-semibold text-amber-300"
            >
              {error} Se conserva la última información disponible.
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-5">
            <KpiCard label="Pedidos Pendientes" value={formatCount(data.pendingPurchaseOrders)} hint="Con trabajo operativo pendiente" />
            <KpiCard label="Rutas Activas" value={formatCount(data.activeRoutes)} hint="Programadas o en ejecución" />
            <KpiCard label="Rutas Completadas" value={formatCount(data.completedRoutesThisMonth)} hint={`En ${currentMonthLabel()}`} />
            <KpiCard label="Choferes Activos" value={formatCount(data.activeDrivers)} />
            <KpiCard label="Unidades Activas" value={formatCount(data.activeFleetUnits)} />
          </div>

          {data.mileage && (
            <div className="grid grid-cols-2 gap-4 sm:max-w-md">
              <KpiCard label="Recorrido del mes" value={formatKilometers(data.mileage.distanceTotalKm)} />
              <KpiCard label="Consumo del mes" value={formatLiters(data.mileage.fuelTotalLiters)} />
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
            <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col shadow-sm">
              <div className="px-4 py-4 border-b border-slate-800 flex justify-between items-center sm:px-6">
                <h3 className="font-bold text-sm text-slate-200">Rutas próximas / recientes</h3>
                <button
                  type="button"
                  onClick={() => goToModule("programacion")}
                  className="text-xs text-blue-500 hover:text-blue-400 font-semibold"
                >
                  Ver todas &rarr;
                </button>
              </div>

              {data.routes.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">No hay rutas para mostrar.</div>
              ) : (
                <>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-950/40 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                          <th className="px-4 py-3 sm:px-6">Ruta</th>
                          <th className="px-4 py-3 sm:px-6">Fecha</th>
                          <th className="px-4 py-3 sm:px-6">Pedido</th>
                          <th className="px-4 py-3 sm:px-6">Granja</th>
                          <th className="px-4 py-3 sm:px-6">Chofer</th>
                          <th className="px-4 py-3 sm:px-6">Unidad</th>
                          <th className="px-4 py-3 sm:px-6">Estado</th>
                          <th className="px-4 py-3 text-right sm:px-6">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/50 text-xs">
                        {data.routes.map((route) => (
                          <tr key={route.supabaseId} className="hover:bg-slate-800/30 transition-colors">
                            <td className="px-4 py-4 font-bold text-blue-400 sm:px-6">{route.code}</td>
                            <td className="px-4 py-4 text-slate-300 sm:px-6">
                              {formatRouteDate(route.routeDate)} · #{route.departureOrder}
                            </td>
                            <td className="px-4 py-4 text-slate-400 sm:px-6">{route.purchaseOrderCode}</td>
                            <td className="px-4 py-4 text-slate-400 sm:px-6">{route.farmName}</td>
                            <td className="px-4 py-4 text-slate-300 sm:px-6">{displayOrDash(route.driverName)}</td>
                            <td className="px-4 py-4 text-slate-300 sm:px-6">{displayOrDash(route.fleetUnitPlate)}</td>
                            <td className="px-4 py-4 sm:px-6">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${statusBadgeClasses(route.status)}`}>
                                {routeStatusLabel(route.status)}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-right sm:px-6">
                              <button
                                type="button"
                                onClick={() => openRouteDetail(route.supabaseId)}
                                className="text-blue-400 hover:underline font-bold text-[10px] uppercase"
                              >
                                Ver detalle
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="divide-y divide-slate-800/60 md:hidden">
                    {data.routes.map((route) => (
                      <div key={route.supabaseId} className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-mono text-xs font-bold text-blue-400">{route.code}</p>
                            <p className="mt-1 text-xs text-slate-400">
                              {formatRouteDate(route.routeDate)} · Salida #{route.departureOrder}
                            </p>
                          </div>
                          <span className={`shrink-0 rounded text-[10px] font-bold border px-2 py-0.5 ${statusBadgeClasses(route.status)}`}>
                            {routeStatusLabel(route.status)}
                          </span>
                        </div>
                        <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <dt className="text-slate-500">Pedido</dt>
                            <dd className="text-slate-300">{route.purchaseOrderCode}</dd>
                          </div>
                          <div>
                            <dt className="text-slate-500">Granja</dt>
                            <dd className="text-slate-300">{route.farmName}</dd>
                          </div>
                          <div>
                            <dt className="text-slate-500">Chofer</dt>
                            <dd className="text-slate-300">{displayOrDash(route.driverName)}</dd>
                          </div>
                          <div>
                            <dt className="text-slate-500">Unidad</dt>
                            <dd className="text-slate-300">{displayOrDash(route.fleetUnitPlate)}</dd>
                          </div>
                        </dl>
                        <button
                          type="button"
                          onClick={() => openRouteDetail(route.supabaseId)}
                          className="mt-3 flex min-h-11 w-full items-center justify-center rounded-xl border border-blue-500/30 bg-blue-500/10 text-xs font-bold text-blue-400"
                        >
                          Ver detalle
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl flex flex-col shadow-sm h-fit">
              <h4 className="font-bold text-sm text-slate-200 mb-4">Accesos Rápidos</h4>
              <div className="flex flex-col gap-2">
                {admin ? (
                  <button
                    type="button"
                    onClick={() => goToModule("compras")}
                    className="w-full min-h-11 py-2.5 bg-blue-600 hover:bg-blue-600/90 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all shadow-md"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    Crear pedido
                  </button>
                ) : (
                  <RestrictedAction label="Crear pedido" icon={Plus} />
                )}

                {admin || programmer ? (
                  <button
                    type="button"
                    onClick={() => goToModule("traslado")}
                    className="w-full min-h-11 py-2.5 border border-slate-800 text-slate-300 font-bold rounded-xl text-xs hover:bg-slate-850 hover:text-slate-200 transition-all flex items-center justify-center gap-2"
                  >
                    <Truck className="w-4 h-4" aria-hidden="true" />
                    Crear ruta
                  </button>
                ) : (
                  <RestrictedAction label="Crear ruta" icon={Truck} />
                )}

                {admin || programmer ? (
                  <button
                    type="button"
                    onClick={() => goToModule("administracion")}
                    className="w-full min-h-11 py-2.5 border border-slate-800 text-slate-300 font-bold rounded-xl text-xs hover:bg-slate-850 hover:text-slate-200 transition-all flex items-center justify-center gap-2"
                  >
                    <Briefcase className="w-4 h-4" aria-hidden="true" />
                    Gestión de flota
                  </button>
                ) : (
                  <RestrictedAction label="Gestión de flota" icon={Briefcase} />
                )}

                {admin && (
                  <button
                    type="button"
                    onClick={() => goToModule("users")}
                    className="w-full min-h-11 py-2.5 border border-slate-800 text-slate-300 font-bold rounded-xl text-xs hover:bg-slate-850 hover:text-slate-200 transition-all flex items-center justify-center gap-2"
                  >
                    <Users className="w-4 h-4" aria-hidden="true" />
                    Usuarios
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
