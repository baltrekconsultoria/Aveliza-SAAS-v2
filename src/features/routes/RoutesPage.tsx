import { useState } from "react";
import { AlertTriangle, ChevronDown, RefreshCw, Truck } from "lucide-react";
import type { AuthUser } from "../../types";
import { canViewRoutes } from "./routePermissions";
import { RouteDetailModal } from "./RouteDetailModal";
import { RouteList } from "./RouteList";
import { useRoutesOperationalList } from "./useRoutesOperationalList";

interface RoutesPageProps {
  currentUser: AuthUser | null;
}

export function RoutesPage({ currentUser }: RoutesPageProps) {
  const allowed = canViewRoutes(currentUser);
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
  } = useRoutesOperationalList(allowed);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);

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
  const isEmpty = hasLoaded && items.length === 0;
  const refresh_ = () => {
    void refresh();
  };

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d455a9]">
            Supabase Cloud · Solo lectura
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Programación de rutas
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Listado operativo de Rutas confirmadas por PostgreSQL.
          </p>
        </div>
        <button
          type="button"
          onClick={refresh_}
          disabled={isLoading}
          className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] sm:self-auto"
        >
          <RefreshCw
            className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          {isLoading && hasLoaded ? "Actualizando" : "Actualizar"}
        </button>
      </div>

      {status === "error" && hasLoaded && error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100 sm:flex-row sm:items-center sm:justify-between"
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

      {isEmpty && (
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

      {!isInitialLoading && !isInitialError && !isEmpty && (
        <>
          <RouteList items={items} onViewDetail={setSelectedRouteId} />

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
        onClose={() => setSelectedRouteId(null)}
      />
    </div>
  );
}
