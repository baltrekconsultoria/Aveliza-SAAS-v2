import { Pencil, Plus, RefreshCw } from "lucide-react";
import { SearchableSelect, type SearchableSelectOption } from "../../components/SearchableSelect";
import type { CarrierMaster } from "../../types/carriers";
import type {
  FleetAssetStatus,
  FleetUnitMaster,
  FleetUnitVehicleType,
} from "../../types/fleetCloud";

export type FleetUnitStatusFilter = "all" | FleetAssetStatus;
export type FleetUnitCarrierFilter =
  | { kind: "all" }
  | { kind: "none" }
  | { kind: "unavailable" }
  | { kind: "carrier"; carrierId: string };

export interface FleetUnitCarrierFilterOption {
  supabaseId: string;
  label: string;
}

interface FleetUnitListProps {
  fleetUnits: FleetUnitMaster[];
  totalFleetUnits: number;
  hasActiveFilters: boolean;
  search: string;
  statusFilter: FleetUnitStatusFilter;
  carrierFilter: FleetUnitCarrierFilter;
  carrierFilterOptions: FleetUnitCarrierFilterOption[];
  hasUnavailableCarrier: boolean;
  carrierDirectory: ReadonlyMap<string, CarrierMaster>;
  canManage: boolean;
  isLoading: boolean;
  isMutating: boolean;
  hasLoadError: boolean;
  onSearchChange: (value: string) => void;
  onStatusFilterChange: (value: FleetUnitStatusFilter) => void;
  onCarrierFilterChange: (value: FleetUnitCarrierFilter) => void;
  onCreate: () => void;
  onEdit: (fleetUnit: FleetUnitMaster) => void;
  onChangeStatus: (
    fleetUnit: FleetUnitMaster,
    status: FleetAssetStatus,
  ) => void;
  onRefresh: () => void;
}

const STATUS_LABELS: Record<FleetAssetStatus, string> = {
  active: "Activa",
  maintenance: "En mantenimiento",
  inactive: "Inactiva",
};

const STATUS_CLASSES: Record<FleetAssetStatus, string> = {
  active: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  maintenance: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  inactive: "border-rose-500/30 bg-rose-500/10 text-rose-300",
};

const VEHICLE_TYPE_LABELS: Record<FleetUnitVehicleType, string> = {
  truck: "Camión",
  tractor: "Tracto",
};

function capacitySummary(fleetUnit: FleetUnitMaster): string[] {
  const lines: string[] = [];
  if (fleetUnit.capacidadJabas !== null) {
    lines.push(`${fleetUnit.capacidadJabas} jabas`);
  }
  if (fleetUnit.capacidadMaximaKg !== null) {
    lines.push(`${fleetUnit.capacidadMaximaKg.toLocaleString("es-PE")} kg`);
  }
  return lines;
}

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

function carrierFilterValue(
  filter: FleetUnitCarrierFilter,
): string {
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

export function FleetUnitList({
  fleetUnits,
  totalFleetUnits,
  hasActiveFilters,
  search,
  statusFilter,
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
  onCarrierFilterChange,
  onCreate,
  onEdit,
  onChangeStatus,
  onRefresh,
}: FleetUnitListProps) {
  const resultCount = hasActiveFilters
    ? `${fleetUnits.length} de ${totalFleetUnits} unidades`
    : totalFleetUnits === 1
      ? "1 unidad registrada"
      : `${totalFleetUnits} unidades registradas`;

  return (
    <section className="min-w-0 space-y-5 rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm sm:p-6">
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Flota de Unidades
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">
            Catálogo de unidades motrices y estado operativo.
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
              Agregar unidad
            </button>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1 space-y-1.5">
          <label
            htmlFor="fleet-unit-search"
            className="block text-xs font-bold uppercase tracking-wider text-slate-300"
          >
            Buscar unidad
          </label>
          <input
            id="fleet-unit-search"
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Buscar por código, placa, descripción o transportista"
            className="min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40"
          />
        </div>
        <div className="min-w-0 space-y-1.5 sm:w-48">
          <label
            htmlFor="fleet-unit-status-filter"
            className="block text-xs font-bold uppercase tracking-wider text-slate-300"
          >
            Estado
          </label>
          <select
            id="fleet-unit-status-filter"
            value={statusFilter}
            onChange={(event) =>
              onStatusFilterChange(
                event.target.value as FleetUnitStatusFilter,
              )
            }
            className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40"
          >
            <option value="all">Todos los estados</option>
            <option value="active">Activa</option>
            <option value="maintenance">En mantenimiento</option>
            <option value="inactive">Inactiva</option>
          </select>
        </div>
        <div className="min-w-0 space-y-1.5 sm:w-60">
          <label
            htmlFor="fleet-unit-carrier-filter"
            className="block text-xs font-bold uppercase tracking-wider text-slate-300"
          >
            Transportista
          </label>
          <SearchableSelect
            id="fleet-unit-carrier-filter"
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
      </div>

      {isLoading && totalFleetUnits === 0 ? (
        <p className="px-4 py-10 text-center text-slate-400">Cargando unidades…</p>
      ) : hasLoadError && fleetUnits.length === 0 ? (
        <p className="px-4 py-10 text-center text-slate-400">No se pudo cargar el catálogo de unidades.</p>
      ) : fleetUnits.length === 0 ? (
        <p className="px-4 py-10 text-center text-slate-400">
          {totalFleetUnits === 0
            ? "No hay unidades registradas."
            : "No se encontraron unidades con los filtros aplicados."}
        </p>
      ) : (
        <>
          {/* Mobile <= sm: cards derived from the same `fleetUnits` dataset as the table below. */}
          <div className="space-y-3 sm:hidden">
            {fleetUnits.map((fleetUnit) => (
              <article key={fleetUnit.supabaseId} className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-xs font-bold tracking-wider text-[#e772bb]">{fleetUnit.codigo}</span>
                  <span className={`inline-flex shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${STATUS_CLASSES[fleetUnit.estado]}`}>
                    {STATUS_LABELS[fleetUnit.estado]}
                  </span>
                </div>
                <p className="mt-1.5 break-words font-mono text-sm font-bold text-slate-100">{fleetUnit.placa}</p>
                <p className="mt-0.5 text-xs text-slate-400">{VEHICLE_TYPE_LABELS[fleetUnit.tipoVehiculo]}</p>
                {fleetUnit.descripcion && (
                  <p className="mt-1 break-words text-xs text-slate-400">{fleetUnit.descripcion}</p>
                )}
                <dl className="mt-3 grid grid-cols-2 gap-x-2 gap-y-2 text-xs">
                  <div className="col-span-2 min-w-0">
                    <dt className="text-slate-500">Transportista</dt>
                    <dd className="mt-0.5 break-words text-slate-300">{carrierLabel(fleetUnit.carrierId, carrierDirectory)}</dd>
                  </div>
                  <div className="col-span-2 min-w-0">
                    <dt className="text-slate-500">Capacidad</dt>
                    <dd className="mt-0.5 text-slate-300">
                      {fleetUnit.tipoVehiculo === "tractor" ? (
                        <span className="text-slate-500">Sin capacidad propia</span>
                      ) : capacitySummary(fleetUnit).length > 0 ? (
                        <div className="space-y-0.5">
                          {capacitySummary(fleetUnit).map((line) => (
                            <p key={line}>{line}</p>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-500">Sin definir</span>
                      )}
                    </dd>
                  </div>
                </dl>
                {canManage && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-800 pt-3">
                    <button type="button" onClick={() => onEdit(fleetUnit)} disabled={isMutating} aria-label={`Editar ${fleetUnit.placa}`} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-700 px-3 text-xs font-bold text-[#e772bb] transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">
                      <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                      Editar
                    </button>
                    {fleetUnit.estado === "active" && (
                      <>
                        <button type="button" onClick={() => onChangeStatus(fleetUnit, "maintenance")} disabled={isMutating} className="min-h-11 rounded-lg border border-slate-700 px-3 text-xs font-bold text-amber-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">
                          Enviar a mantenimiento
                        </button>
                        <button type="button" onClick={() => onChangeStatus(fleetUnit, "inactive")} disabled={isMutating} className="min-h-11 rounded-lg border border-slate-700 px-3 text-xs font-bold text-rose-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">
                          Desactivar
                        </button>
                      </>
                    )}
                    {fleetUnit.estado === "maintenance" && (
                      <>
                        <button type="button" onClick={() => onChangeStatus(fleetUnit, "active")} disabled={isMutating} className="min-h-11 rounded-lg border border-slate-700 px-3 text-xs font-bold text-emerald-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">
                          Activar
                        </button>
                        <button type="button" onClick={() => onChangeStatus(fleetUnit, "inactive")} disabled={isMutating} className="min-h-11 rounded-lg border border-slate-700 px-3 text-xs font-bold text-rose-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">
                          Desactivar
                        </button>
                      </>
                    )}
                    {fleetUnit.estado === "inactive" && (
                      <button type="button" onClick={() => onChangeStatus(fleetUnit, "active")} disabled={isMutating} className="min-h-11 rounded-lg border border-slate-700 px-3 text-xs font-bold text-emerald-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">
                        Activar
                      </button>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>

          {/* Desktop/tablet > sm: existing table, unchanged. */}
          <div className="hidden max-w-full overflow-x-auto rounded-xl border border-slate-800 sm:block">
            <table className="w-full min-w-[1020px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-4">Código</th>
                  <th className="px-4 py-4">Placa</th>
                  <th className="px-4 py-4">Tipo</th>
                  <th className="px-4 py-4">Descripción</th>
                  <th className="px-4 py-4">Transportista</th>
                  <th className="px-4 py-4">Capacidad</th>
                  <th className="px-4 py-4">Estado</th>
                  {canManage && (
                    <th className="px-4 py-4 text-right">Acciones</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-sm">
            {fleetUnits.map((fleetUnit) => (
              <tr
                key={fleetUnit.supabaseId}
                className="transition-colors hover:bg-slate-800/60"
              >
                <td className="px-4 py-4 font-mono text-xs font-bold tracking-wider text-[#e772bb]">
                  {fleetUnit.codigo}
                </td>
                <td className="break-words px-4 py-4 font-mono text-xs font-bold text-slate-200">
                  {fleetUnit.placa}
                </td>
                <td className="px-4 py-4 text-xs text-slate-300">
                  {VEHICLE_TYPE_LABELS[fleetUnit.tipoVehiculo]}
                </td>
                <td className="max-w-xs break-words px-4 py-4 text-slate-300">
                  {fleetUnit.descripcion ?? "Sin descripción"}
                </td>
                <td className="max-w-xs break-words px-4 py-4 text-slate-300">
                  {carrierLabel(
                    fleetUnit.carrierId,
                    carrierDirectory,
                  )}
                </td>
                <td className="px-4 py-4 text-xs text-slate-300">
                  {fleetUnit.tipoVehiculo === "tractor" ? (
                    <span className="text-slate-500">Sin capacidad propia</span>
                  ) : capacitySummary(fleetUnit).length > 0 ? (
                    <div className="space-y-0.5">
                      {capacitySummary(fleetUnit).map((line) => (
                        <p key={line}>{line}</p>
                      ))}
                    </div>
                  ) : (
                    <span className="text-slate-500">Sin definir</span>
                  )}
                </td>
                <td className="px-4 py-4">
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${STATUS_CLASSES[fleetUnit.estado]}`}
                  >
                    {STATUS_LABELS[fleetUnit.estado]}
                  </span>
                </td>
                {canManage && (
                  <td className="px-4 py-4 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => onEdit(fleetUnit)}
                        disabled={isMutating}
                        aria-label={`Editar ${fleetUnit.placa}`}
                        className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-xs font-bold text-[#e772bb] transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Pencil
                          aria-hidden="true"
                          className="h-3.5 w-3.5"
                        />
                        Editar
                      </button>
                      {fleetUnit.estado === "active" && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeStatus(
                                fleetUnit,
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
                              onChangeStatus(fleetUnit, "inactive")
                            }
                            disabled={isMutating}
                            className="min-h-11 rounded-lg px-3 text-xs font-bold text-rose-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Desactivar
                          </button>
                        </>
                      )}
                      {fleetUnit.estado === "maintenance" && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeStatus(fleetUnit, "active")
                            }
                            disabled={isMutating}
                            className="min-h-11 rounded-lg px-3 text-xs font-bold text-emerald-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Activar
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeStatus(fleetUnit, "inactive")
                            }
                            disabled={isMutating}
                            className="min-h-11 rounded-lg px-3 text-xs font-bold text-rose-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Desactivar
                          </button>
                        </>
                      )}
                      {fleetUnit.estado === "inactive" && (
                        <button
                          type="button"
                          onClick={() =>
                            onChangeStatus(fleetUnit, "active")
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
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
