import { Pencil, Plus, RefreshCw } from "lucide-react";
import type { DestinationMaster } from "../../types/destinations";

export type DestinationStatusFilter = "all" | "active" | "inactive";

function destinationStatusFilterFromValue(value: string): DestinationStatusFilter {
  return value === "active" || value === "inactive" ? value : "all";
}

interface DestinationListProps {
  destinations: DestinationMaster[];
  totalDestinationCount: number;
  search: string;
  statusFilter: DestinationStatusFilter;
  canManage: boolean;
  isLoading: boolean;
  isMutating: boolean;
  hasLoadError: boolean;
  onSearchChange: (value: string) => void;
  onStatusFilterChange: (value: DestinationStatusFilter) => void;
  onCreate: () => void;
  onEdit: (supabaseId: string) => void;
  onToggleActive: (destination: DestinationMaster) => void;
  onRefresh: () => void;
}

export function DestinationList({
  destinations,
  totalDestinationCount,
  search,
  statusFilter,
  canManage,
  isLoading,
  isMutating,
  hasLoadError,
  onSearchChange,
  onStatusFilterChange,
  onCreate,
  onEdit,
  onToggleActive,
  onRefresh,
}: DestinationListProps) {
  return (
    <section className="min-w-0 space-y-5 rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Gestión de Destinos
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Catálogo de destinos disponibles para las Rutas.
          </p>
        </div>
        <div className="flex flex-col gap-2 min-[390px]:flex-row">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading || isMutating}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
            />
            Actualizar
          </button>
          {canManage && (
            <button
              type="button"
              onClick={onCreate}
              disabled={isMutating}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#971d75] px-4 text-xs font-bold text-white transition-colors hover:bg-[#801460] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              Nuevo destino
            </button>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3 sm:flex-row">
        <div className="min-w-0 flex-1 space-y-1.5">
          <label
            htmlFor="destination-search"
            className="block text-xs font-bold text-slate-300"
          >
            Buscar destinos
          </label>
          <input
            id="destination-search"
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Buscar por código o nombre"
            className="min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40"
          />
        </div>
        <div className="min-w-0 space-y-1.5 sm:w-44">
          <label
            htmlFor="destination-status-filter"
            className="block text-xs font-bold text-slate-300"
          >
            Estado
          </label>
          <select
            id="destination-status-filter"
            value={statusFilter}
            onChange={(event) =>
              onStatusFilterChange(
                destinationStatusFilterFromValue(event.target.value),
              )
            }
            className="min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40"
          >
            <option value="all">Todos</option>
            <option value="active">Activos</option>
            <option value="inactive">Inactivos</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/50 p-2.5 sm:p-4">
          <p className="truncate text-[9px] font-bold uppercase tracking-widest text-slate-500 sm:text-[10px]">
            Total
          </p>
          <p className="mt-1 text-lg font-bold text-slate-200 sm:text-2xl">
            {destinations.length === totalDestinationCount
              ? totalDestinationCount
              : `${destinations.length} de ${totalDestinationCount}`}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/50 p-2.5 sm:p-4">
          <p className="truncate text-[9px] font-bold uppercase tracking-widest text-slate-500 sm:text-[10px]">
            Activos
          </p>
          <p className="mt-1 text-lg font-bold text-emerald-400 sm:text-2xl">
            {destinations.filter((destination) => destination.activo).length}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/50 p-2.5 sm:p-4">
          <p className="truncate text-[9px] font-bold uppercase tracking-widest text-slate-500 sm:text-[10px]">
            Inactivos
          </p>
          <p className="mt-1 text-lg font-bold text-rose-400 sm:text-2xl">
            {destinations.filter((destination) => !destination.activo).length}
          </p>
        </div>
      </div>

      {isLoading && totalDestinationCount === 0 ? (
        <p className="px-4 py-10 text-center text-slate-400">Cargando destinos…</p>
      ) : hasLoadError && destinations.length === 0 ? (
        <p className="px-4 py-10 text-center text-slate-400">No se pudo cargar el catálogo de destinos.</p>
      ) : destinations.length === 0 && totalDestinationCount === 0 ? (
        <p className="px-4 py-10 text-center text-slate-400">No hay destinos registrados.</p>
      ) : destinations.length === 0 ? (
        <p className="px-4 py-10 text-center text-slate-400">No se encontraron destinos con los filtros seleccionados.</p>
      ) : (
        <>
          {/* Mobile <= sm: cards derived from the same `destinations` dataset as the table below. */}
          <div className="space-y-3 sm:hidden">
            {destinations.map((destination) => (
              <article key={destination.supabaseId} className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-xs font-bold tracking-wider text-[#e772bb]">
                    {destination.id_destino}
                  </span>
                  <span
                    className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
                      destination.activo
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                    }`}
                  >
                    {destination.activo ? "Activo" : "Inactivo"}
                  </span>
                </div>
                <p className="mt-1.5 break-words font-medium text-slate-100">{destination.nombre}</p>
                {canManage && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-800 pt-3">
                    <button
                      type="button"
                      onClick={() => onEdit(destination.supabaseId)}
                      disabled={isMutating}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-700 px-3 text-xs font-bold text-[#e772bb] transition-colors hover:bg-slate-800 hover:text-pink-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleActive(destination)}
                      disabled={isMutating}
                      className="min-h-11 rounded-lg border border-slate-700 px-3 text-xs font-bold text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {destination.activo ? "Desactivar" : "Activar"}
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>

          {/* Desktop/tablet > sm: existing table, unchanged. */}
          <div className="hidden max-w-full overflow-x-auto rounded-xl border border-slate-800 sm:block">
            <table className="w-full min-w-[620px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-4">Código</th>
                  <th className="px-4 py-4">Nombre</th>
                  <th className="px-4 py-4">Estado</th>
                  {canManage && (
                    <th className="px-4 py-4 text-right">Acciones</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-sm">
                {destinations.map((destination) => (
                  <tr
                    key={destination.supabaseId}
                    className="transition-colors hover:bg-slate-800/60"
                  >
                    <td className="px-4 py-4 font-mono text-xs font-bold tracking-wider text-[#e772bb]">
                      {destination.id_destino}
                    </td>
                    <td className="max-w-xs break-words px-4 py-4 font-medium text-slate-200">
                      {destination.nombre}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
                          destination.activo
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                            : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                        }`}
                      >
                        {destination.activo ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    {canManage && (
                      <td className="px-4 py-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEdit(destination.supabaseId)}
                            disabled={isMutating}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-bold text-[#e772bb] transition-colors hover:bg-slate-800 hover:text-pink-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleActive(destination)}
                            disabled={isMutating}
                            className="min-h-11 rounded-lg px-3 text-xs font-bold text-slate-300 underline decoration-slate-600 underline-offset-4 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {destination.activo ? "Desactivar" : "Activar"}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
