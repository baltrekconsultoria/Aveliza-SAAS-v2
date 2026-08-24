import { Pencil, Plus, RefreshCw } from "lucide-react";
import { SearchableSelect, type SearchableSelectOption } from "../../components/SearchableSelect";
import type { CarrierMaster } from "../../types/carriers";
import type {
  DriverMaster,
  DriverMasterStatus,
} from "../../types/fleetCloud";

export type DriverStatusFilter = "all" | DriverMasterStatus;
export type DriverCarrierFilter =
  | { kind: "all" }
  | { kind: "none" }
  | { kind: "unavailable" }
  | { kind: "carrier"; carrierId: string };

export interface DriverCarrierFilterOption {
  supabaseId: string;
  label: string;
}

interface DriverListProps {
  drivers: DriverMaster[];
  totalDrivers: number;
  hasActiveFilters: boolean;
  search: string;
  statusFilter: DriverStatusFilter;
  carrierFilter: DriverCarrierFilter;
  carrierFilterOptions: DriverCarrierFilterOption[];
  hasUnavailableCarrier: boolean;
  carrierDirectory: ReadonlyMap<string, CarrierMaster>;
  canManage: boolean;
  isLoading: boolean;
  isMutating: boolean;
  hasLoadError: boolean;
  onSearchChange: (value: string) => void;
  onStatusFilterChange: (value: DriverStatusFilter) => void;
  onCarrierFilterChange: (value: DriverCarrierFilter) => void;
  onCreate: () => void;
  onEdit: (driver: DriverMaster) => void;
  onChangeStatus: (
    driver: DriverMaster,
    status: DriverMasterStatus,
  ) => void;
  onRefresh: () => void;
}

const STATUS_LABELS: Record<DriverMasterStatus, string> = {
  active: "Activo",
  suspended: "Suspendido",
  inactive: "Inactivo",
};

const STATUS_CLASSES: Record<DriverMasterStatus, string> = {
  active: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  suspended: "border-amber-500/30 bg-amber-500/10 text-amber-300",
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

function carrierFilterValue(filter: DriverCarrierFilter): string {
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

export function DriverList({
  drivers,
  totalDrivers,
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
}: DriverListProps) {
  const resultCount = hasActiveFilters
    ? `${drivers.length} de ${totalDrivers} choferes`
    : totalDrivers === 1
      ? "1 chofer registrado"
      : `${totalDrivers} choferes registrados`;

  return (
    <section className="min-w-0 space-y-5 rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm sm:p-6">
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Gestión de Choferes
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">
            Catálogo de datos personales, documentos y estado operativo.
          </p>
          <p role="status" className="mt-2 text-sm font-medium text-slate-300">
            {resultCount}
          </p>
        </div>
        <div className="flex flex-col gap-2 min-[390px]:flex-row">
          <button type="button" onClick={onRefresh} disabled={isLoading || isMutating} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">
            <RefreshCw aria-hidden="true" className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
            Actualizar
          </button>
          {canManage && (
            <button type="button" onClick={onCreate} disabled={isMutating} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#971d75] px-4 text-xs font-bold text-white transition-colors hover:bg-[#801460] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">
              <Plus aria-hidden="true" className="h-4 w-4" />
              Agregar chofer
            </button>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1 space-y-1.5">
          <label htmlFor="driver-search" className="block text-xs font-bold uppercase tracking-wider text-slate-300">Buscar chofer</label>
          <input id="driver-search" type="search" value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Buscar por código, nombre, documento o licencia" className="min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40" />
        </div>
        <div className="min-w-0 space-y-1.5 sm:w-44">
          <label htmlFor="driver-status-filter" className="block text-xs font-bold uppercase tracking-wider text-slate-300">Estado</label>
          <select id="driver-status-filter" value={statusFilter} onChange={(event) => onStatusFilterChange(event.target.value as DriverStatusFilter)} className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40">
            <option value="all">Todos los estados</option>
            <option value="active">Activo</option>
            <option value="suspended">Suspendido</option>
            <option value="inactive">Inactivo</option>
          </select>
        </div>
        <div className="min-w-0 space-y-1.5 sm:w-56">
          <label htmlFor="driver-carrier-filter" className="block text-xs font-bold uppercase tracking-wider text-slate-300">Transportista</label>
          <SearchableSelect
            id="driver-carrier-filter"
            value={carrierFilterValue(carrierFilter)}
            onChange={(value) => {
              if (value === "none") return onCarrierFilterChange({ kind: "none" });
              if (value === "unavailable") return onCarrierFilterChange({ kind: "unavailable" });
              if (value.startsWith("carrier:")) return onCarrierFilterChange({ kind: "carrier", carrierId: value.slice("carrier:".length) });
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

      {isLoading && totalDrivers === 0 ? (
        <p className="px-4 py-10 text-center text-slate-400">Cargando choferes…</p>
      ) : hasLoadError && totalDrivers === 0 ? (
        <p className="px-4 py-10 text-center text-slate-400">No se pudo cargar el catálogo de choferes.</p>
      ) : drivers.length === 0 ? (
        <p className="px-4 py-10 text-center text-slate-400">
          {totalDrivers === 0 ? "No hay choferes registrados." : "No se encontraron choferes con los filtros aplicados."}
        </p>
      ) : (
        <>
          {/* Mobile <= sm: cards derived from the same `drivers` dataset as the table below. */}
          <div className="space-y-3 sm:hidden">
            {drivers.map((driver) => (
              <article key={driver.supabaseId} className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-xs font-bold tracking-wider text-[#e772bb]">{driver.codigo}</span>
                  <span className={`inline-flex shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${STATUS_CLASSES[driver.estado]}`}>
                    {STATUS_LABELS[driver.estado]}
                  </span>
                </div>
                <p className="mt-1.5 break-words font-medium text-slate-100">{driver.nombreCompleto}</p>
                {(driver.numeroDocumento || driver.telefono) && (
                  <p className="mt-0.5 break-words font-mono text-xs text-slate-400">
                    {driver.numeroDocumento}
                    {driver.numeroDocumento && driver.telefono ? " · " : ""}
                    {driver.telefono}
                  </p>
                )}
                <dl className="mt-3 grid grid-cols-2 gap-x-2 gap-y-2 text-xs">
                  <div className="min-w-0">
                    <dt className="text-slate-500">Licencia</dt>
                    <dd className="mt-0.5 break-words font-mono text-slate-300">{driver.numeroLicencia}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-slate-500">Categoría</dt>
                    <dd className="mt-0.5 break-words text-slate-300">{driver.categoriaLicencia}</dd>
                  </div>
                  <div className="col-span-2 min-w-0">
                    <dt className="text-slate-500">Transportista</dt>
                    <dd className="mt-0.5 break-words text-slate-300">{carrierLabel(driver.carrierId, carrierDirectory)}</dd>
                  </div>
                </dl>
                {canManage && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-800 pt-3">
                    <button type="button" onClick={() => onEdit(driver)} disabled={isMutating} aria-label={`Editar ${driver.nombreCompleto}`} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-700 px-3 text-xs font-bold text-[#e772bb] transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">
                      <Pencil aria-hidden="true" className="h-3.5 w-3.5" />Editar
                    </button>
                    {driver.estado === "active" && <><button type="button" onClick={() => onChangeStatus(driver, "suspended")} disabled={isMutating} className="min-h-11 rounded-lg border border-slate-700 px-3 text-xs font-bold text-amber-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">Suspender</button><button type="button" onClick={() => onChangeStatus(driver, "inactive")} disabled={isMutating} className="min-h-11 rounded-lg border border-slate-700 px-3 text-xs font-bold text-rose-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">Desactivar</button></>}
                    {driver.estado === "suspended" && <><button type="button" onClick={() => onChangeStatus(driver, "active")} disabled={isMutating} className="min-h-11 rounded-lg border border-slate-700 px-3 text-xs font-bold text-emerald-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">Activar</button><button type="button" onClick={() => onChangeStatus(driver, "inactive")} disabled={isMutating} className="min-h-11 rounded-lg border border-slate-700 px-3 text-xs font-bold text-rose-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">Desactivar</button></>}
                    {driver.estado === "inactive" && <button type="button" onClick={() => onChangeStatus(driver, "active")} disabled={isMutating} className="min-h-11 rounded-lg border border-slate-700 px-3 text-xs font-bold text-emerald-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">Activar</button>}
                  </div>
                )}
              </article>
            ))}
          </div>

          {/* Desktop/tablet > sm: existing table, unchanged. */}
          <div className="hidden max-w-full overflow-x-auto rounded-xl border border-slate-800 sm:block">
            <table className="w-full min-w-[1040px] border-collapse text-left">
              <thead><tr className="border-b border-slate-800 bg-slate-950 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-4 py-4">Código</th><th className="px-4 py-4">Nombre completo</th><th className="px-4 py-4">Documento</th><th className="px-4 py-4">Licencia</th><th className="px-4 py-4">Categoría</th><th className="px-4 py-4">Transportista</th><th className="px-4 py-4">Estado</th>{canManage && <th className="px-4 py-4 text-right">Acciones</th>}
              </tr></thead>
              <tbody className="divide-y divide-slate-800 text-sm">
                {drivers.map((driver) => <tr key={driver.supabaseId} className="transition-colors hover:bg-slate-800/60">
                  <td className="px-4 py-4 font-mono text-xs font-bold tracking-wider text-[#e772bb]">{driver.codigo}</td>
                  <td className="max-w-xs break-words px-4 py-4 font-medium text-slate-200"><span className="block">{driver.nombreCompleto}</span>{driver.telefono && <span className="mt-1 block break-all text-xs font-normal text-slate-500">{driver.telefono}</span>}</td>
                  <td className="break-words px-4 py-4 font-mono text-xs text-slate-300">{driver.numeroDocumento}</td><td className="break-words px-4 py-4 font-mono text-xs text-slate-300">{driver.numeroLicencia}</td><td className="break-words px-4 py-4 text-slate-300">{driver.categoriaLicencia}</td><td className="max-w-xs break-words px-4 py-4 text-slate-300">{carrierLabel(driver.carrierId, carrierDirectory)}</td>
                  <td className="px-4 py-4"><span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${STATUS_CLASSES[driver.estado]}`}>{STATUS_LABELS[driver.estado]}</span></td>
                  {canManage && <td className="px-4 py-4 text-right"><div className="inline-flex flex-wrap justify-end gap-1">
                    <button type="button" onClick={() => onEdit(driver)} disabled={isMutating} aria-label={`Editar ${driver.nombreCompleto}`} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-xs font-bold text-[#e772bb] transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"><Pencil aria-hidden="true" className="h-3.5 w-3.5" />Editar</button>
                    {driver.estado === "active" && <><button type="button" onClick={() => onChangeStatus(driver, "suspended")} disabled={isMutating} className="min-h-11 rounded-lg px-3 text-xs font-bold text-amber-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">Suspender</button><button type="button" onClick={() => onChangeStatus(driver, "inactive")} disabled={isMutating} className="min-h-11 rounded-lg px-3 text-xs font-bold text-rose-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">Desactivar</button></>}
                    {driver.estado === "suspended" && <><button type="button" onClick={() => onChangeStatus(driver, "active")} disabled={isMutating} className="min-h-11 rounded-lg px-3 text-xs font-bold text-emerald-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">Activar</button><button type="button" onClick={() => onChangeStatus(driver, "inactive")} disabled={isMutating} className="min-h-11 rounded-lg px-3 text-xs font-bold text-rose-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">Desactivar</button></>}
                    {driver.estado === "inactive" && <button type="button" onClick={() => onChangeStatus(driver, "active")} disabled={isMutating} className="min-h-11 rounded-lg px-3 text-xs font-bold text-emerald-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50">Activar</button>}
                  </div></td>}
                </tr>)}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
