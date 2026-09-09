import { Pencil, Plus, RefreshCw } from "lucide-react";
import { PageSizeSelect, PaginationControls } from "../../components/Pagination";
import { SearchableSelect, type SearchableSelectOption } from "../../components/SearchableSelect";
import type { CarrierMaster } from "../../types/carriers";
import type {
  FleetAssetStatus,
  TrailerAssetType,
  TrailerMaster,
} from "../../types/fleetCloud";

export type TrailerStatusFilter = "all" | FleetAssetStatus;
export type TrailerTypeFilter = "all" | TrailerAssetType;
export type TrailerCarrierFilter =
  | { kind: "all" }
  | { kind: "none" }
  | { kind: "unavailable" }
  | { kind: "carrier"; carrierId: string };

export interface TrailerCarrierFilterOption {
  supabaseId: string;
  label: string;
}

interface TrailerListProps {
  trailers: TrailerMaster[];
  totalTrailers: number;
  // Count after search+filters, before pagination - trailers above is
  // already the current page's slice, so this is what the result count and
  // "Mostrando X-Y de Z" text must use, never trailers.length.
  filteredCount: number;
  hasActiveFilters: boolean;
  search: string;
  statusFilter: TrailerStatusFilter;
  typeFilter: TrailerTypeFilter;
  carrierFilter: TrailerCarrierFilter;
  carrierFilterOptions: TrailerCarrierFilterOption[];
  hasUnavailableCarrier: boolean;
  carrierDirectory: ReadonlyMap<string, CarrierMaster>;
  canManage: boolean;
  isLoading: boolean;
  isMutating: boolean;
  hasLoadError: boolean;
  onSearchChange: (value: string) => void;
  onStatusFilterChange: (value: TrailerStatusFilter) => void;
  onTypeFilterChange: (value: TrailerTypeFilter) => void;
  onCarrierFilterChange: (value: TrailerCarrierFilter) => void;
  onCreate: () => void;
  onEdit: (trailer: TrailerMaster) => void;
  onChangeStatus: (
    trailer: TrailerMaster,
    status: FleetAssetStatus,
  ) => void;
  onRefresh: () => void;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

export const TRAILER_TYPE_LABELS: Record<
  TrailerAssetType,
  string
> = {
  trailer: "Carreta",
  container: "Contenedor",
  other: "Otro",
};

const STATUS_LABELS: Record<FleetAssetStatus, string> = {
  active: "Activo",
  maintenance: "En mantenimiento",
  inactive: "Inactivo",
};

const STATUS_CLASSES: Record<FleetAssetStatus, string> = {
  active: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  maintenance: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  inactive: "border-rose-500/30 bg-rose-500/10 text-rose-300",
};

function carrierLabel(
  carrierId: string | null,
  carrierDirectory: ReadonlyMap<string, CarrierMaster>,
): string {
  if (!carrierId) return "Sin transportista";
  const carrier = carrierDirectory.get(carrierId);
  return carrier
    ? `${carrier.id_transportista} · ${carrier.nombre}`
    : "Transportista no disponible";
}

function carrierFilterValue(filter: TrailerCarrierFilter): string {
  switch (filter.kind) {
    case "carrier":
      return `carrier:${filter.carrierId}`;
    case "none":
      return "none";
    case "unavailable":
      return "unavailable";
    default:
      return "all";
  }
}

export function TrailerList({
  trailers,
  totalTrailers,
  filteredCount,
  hasActiveFilters,
  search,
  statusFilter,
  typeFilter,
  carrierFilter,
  carrierFilterOptions,
  hasUnavailableCarrier,
  carrierDirectory,
  canManage,
  isLoading,
  isMutating,
  hasLoadError,
  onSearchChange,
  onStatusFilterChange,
  onTypeFilterChange,
  onCarrierFilterChange,
  onCreate,
  onEdit,
  onChangeStatus,
  onRefresh,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: TrailerListProps) {
  const resultCount = hasActiveFilters
    ? `${filteredCount} de ${totalTrailers} activos`
    : totalTrailers === 1
      ? "1 activo registrado"
      : `${totalTrailers} activos registrados`;
  const columnCount = canManage ? 8 : 7;

  return (
    <section className="min-w-0 space-y-5 rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm sm:p-6">
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Carretas y activos remolcados
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">
            Catálogo de carretas, contenedores y otros activos.
          </p>
          <p
            role="status"
            className="mt-2 text-sm font-medium text-slate-300"
          >
            {resultCount}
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
              Agregar activo
            </button>
          )}
        </div>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(14rem,1fr)_10rem_10rem_13rem_8rem] xl:items-end">
        <div className="min-w-0 space-y-1.5">
          <label
            htmlFor="trailer-search"
            className="block text-xs font-bold uppercase tracking-wider text-slate-300"
          >
            Buscar activo
          </label>
          <input
            id="trailer-search"
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Buscar por código, placa, descripción, tipo o transportista"
            className="min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40"
          />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label
            htmlFor="trailer-status-filter"
            className="block text-xs font-bold uppercase tracking-wider text-slate-300"
          >
            Estado
          </label>
          <select
            id="trailer-status-filter"
            value={statusFilter}
            onChange={(event) =>
              onStatusFilterChange(
                event.target.value as TrailerStatusFilter,
              )
            }
            className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40"
          >
            <option value="all">Todos los estados</option>
            <option value="active">Activo</option>
            <option value="maintenance">En mantenimiento</option>
            <option value="inactive">Inactivo</option>
          </select>
        </div>
        <div className="min-w-0 space-y-1.5">
          <label
            htmlFor="trailer-type-filter"
            className="block text-xs font-bold uppercase tracking-wider text-slate-300"
          >
            Tipo
          </label>
          <select
            id="trailer-type-filter"
            value={typeFilter}
            onChange={(event) =>
              onTypeFilterChange(
                event.target.value as TrailerTypeFilter,
              )
            }
            className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40"
          >
            <option value="all">Todos los tipos</option>
            <option value="trailer">Carreta</option>
            <option value="container">Contenedor</option>
            <option value="other">Otro</option>
          </select>
        </div>
        <div className="min-w-0 space-y-1.5">
          <label
            htmlFor="trailer-carrier-filter"
            className="block text-xs font-bold uppercase tracking-wider text-slate-300"
          >
            Transportista
          </label>
          <SearchableSelect
            id="trailer-carrier-filter"
            value={carrierFilterValue(carrierFilter)}
            onChange={(value) => {
              if (value === "none") {
                onCarrierFilterChange({ kind: "none" });
                return;
              }
              if (value === "unavailable") {
                onCarrierFilterChange({ kind: "unavailable" });
                return;
              }
              if (value.startsWith("carrier:")) {
                onCarrierFilterChange({
                  kind: "carrier",
                  carrierId: value.slice("carrier:".length),
                });
                return;
              }
              onCarrierFilterChange({ kind: "all" });
            }}
            options={[
              { value: "all", label: "Todos los transportistas" },
              { value: "none", label: "Sin transportista" },
              ...carrierFilterOptions.map<SearchableSelectOption>((carrier) => ({
                value: `carrier:${carrier.supabaseId}`,
                label: carrier.label,
              })),
              ...(hasUnavailableCarrier
                ? [{ value: "unavailable", label: "Transportista no disponible" }]
                : []),
            ]}
            className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40"
          />
        </div>
        <PageSizeSelect id="trailer-page-size" value={pageSize} onChange={onPageSizeChange} />
      </div>

      <div className="max-w-full overflow-x-auto rounded-xl border border-slate-800">
        <table className="w-full min-w-[1080px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-950 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <th className="px-4 py-4">Código</th>
              <th className="px-4 py-4">Tipo</th>
              <th className="px-4 py-4">Placa</th>
              <th className="px-4 py-4">Capacidad</th>
              <th className="px-4 py-4">Descripción</th>
              <th className="px-4 py-4">Transportista</th>
              <th className="px-4 py-4">Estado</th>
              {canManage && (
                <th className="px-4 py-4 text-right">Acciones</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-sm">
            {trailers.map((trailer) => (
              <tr
                key={trailer.supabaseId}
                className="transition-colors hover:bg-slate-800/60"
              >
                <td className="px-4 py-4 font-mono text-xs font-bold tracking-wider text-[#e772bb]">
                  {trailer.codigo}
                </td>
                <td className="px-4 py-4 text-slate-300">
                  {TRAILER_TYPE_LABELS[trailer.tipoActivo]}
                </td>
                <td className="break-words px-4 py-4 font-mono text-xs text-slate-200">
                  {trailer.placa ?? "Sin placa"}
                </td>
                <td className="px-4 py-4 text-xs text-slate-300">
                  {trailer.capacidadJabas !== null || trailer.capacidadMaximaKg !== null ? (
                    <div className="space-y-0.5">
                      {trailer.capacidadJabas !== null && (
                        <p>{trailer.capacidadJabas} jabas</p>
                      )}
                      {trailer.capacidadMaximaKg !== null && (
                        <p>{trailer.capacidadMaximaKg.toLocaleString("es-PE")} kg</p>
                      )}
                    </div>
                  ) : (
                    <span className="text-slate-500">Sin definir</span>
                  )}
                </td>
                <td className="max-w-xs break-words px-4 py-4 text-slate-300">
                  {trailer.descripcion ?? "Sin descripción"}
                </td>
                <td className="max-w-xs break-words px-4 py-4 text-slate-300">
                  {carrierLabel(
                    trailer.carrierId,
                    carrierDirectory,
                  )}
                </td>
                <td className="px-4 py-4">
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${STATUS_CLASSES[trailer.estado]}`}
                  >
                    {STATUS_LABELS[trailer.estado]}
                  </span>
                </td>
                {canManage && (
                  <td className="px-4 py-4 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => onEdit(trailer)}
                        disabled={isMutating}
                        aria-label={`Editar ${trailer.codigo}`}
                        className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-xs font-bold text-[#e772bb] transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Pencil
                          aria-hidden="true"
                          className="h-3.5 w-3.5"
                        />
                        Editar
                      </button>
                      {trailer.estado === "active" && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeStatus(
                                trailer,
                                "maintenance",
                              )
                            }
                            disabled={isMutating}
                            className="min-h-11 rounded-lg px-3 text-xs font-bold text-amber-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Enviar a mantenimiento
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeStatus(trailer, "inactive")
                            }
                            disabled={isMutating}
                            className="min-h-11 rounded-lg px-3 text-xs font-bold text-rose-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Desactivar
                          </button>
                        </>
                      )}
                      {trailer.estado === "maintenance" && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeStatus(trailer, "active")
                            }
                            disabled={isMutating}
                            className="min-h-11 rounded-lg px-3 text-xs font-bold text-emerald-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Activar
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeStatus(trailer, "inactive")
                            }
                            disabled={isMutating}
                            className="min-h-11 rounded-lg px-3 text-xs font-bold text-rose-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Desactivar
                          </button>
                        </>
                      )}
                      {trailer.estado === "inactive" && (
                        <button
                          type="button"
                          onClick={() =>
                            onChangeStatus(trailer, "active")
                          }
                          disabled={isMutating}
                          className="min-h-11 rounded-lg px-3 text-xs font-bold text-emerald-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Activar
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {isLoading && totalTrailers === 0 ? (
              <tr>
                <td
                  colSpan={columnCount}
                  className="px-4 py-10 text-center text-slate-400"
                >
                  Cargando activos…
                </td>
              </tr>
            ) : hasLoadError && filteredCount === 0 ? (
              <tr>
                <td
                  colSpan={columnCount}
                  className="px-4 py-10 text-center text-slate-400"
                >
                  No se pudo cargar el catálogo de activos.
                </td>
              </tr>
            ) : filteredCount === 0 ? (
              <tr>
                <td
                  colSpan={columnCount}
                  className="px-4 py-10 text-center text-slate-400"
                >
                  {totalTrailers === 0
                    ? "No hay carretas ni activos remolcados registrados."
                    : "No se encontraron activos con los filtros aplicados."}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {filteredCount > 0 && (
        <PaginationControls
          page={page}
          pageSize={pageSize}
          totalItems={filteredCount}
          itemLabelSingular="activo"
          itemLabelPlural="activos"
          onPageChange={onPageChange}
        />
      )}
    </section>
  );
}
