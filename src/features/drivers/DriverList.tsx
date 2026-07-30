import { Plus, RefreshCw } from "lucide-react";
import type { CarrierMaster } from "../../types/carriers";
import type {
  DriverMaster,
  DriverMasterStatus,
} from "../../types/fleetCloud";

interface DriverListProps {
  drivers: DriverMaster[];
  carrierDirectory: ReadonlyMap<string, CarrierMaster>;
  canManage: boolean;
  isLoading: boolean;
  isMutating: boolean;
  hasLoadError: boolean;
  onCreate: () => void;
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

export function DriverList({
  drivers,
  carrierDirectory,
  canManage,
  isLoading,
  isMutating,
  hasLoadError,
  onCreate,
  onChangeStatus,
  onRefresh,
}: DriverListProps) {
  const columnCount = canManage ? 8 : 7;

  return (
    <section className="min-w-0 space-y-5 rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm sm:p-6">
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Gestión de Choferes
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">
            Catálogo Cloud de datos personales, documentos y estado operativo.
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
              Agregar chofer
            </button>
          )}
        </div>
      </div>

      <div className="max-w-full overflow-x-auto rounded-xl border border-slate-800">
        <table className="w-full min-w-[1040px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-950 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <th className="px-4 py-4">Código</th>
              <th className="px-4 py-4">Nombre completo</th>
              <th className="px-4 py-4">Documento</th>
              <th className="px-4 py-4">Licencia</th>
              <th className="px-4 py-4">Categoría</th>
              <th className="px-4 py-4">Transportista</th>
              <th className="px-4 py-4">Estado</th>
              {canManage && (
                <th className="px-4 py-4 text-right">Acciones</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-sm">
            {drivers.map((driver) => (
              <tr
                key={driver.supabaseId}
                className="transition-colors hover:bg-slate-800/60"
              >
                <td className="px-4 py-4 font-mono text-xs font-bold tracking-wider text-[#e772bb]">
                  {driver.codigo}
                </td>
                <td className="max-w-xs break-words px-4 py-4 font-medium text-slate-200">
                  <span className="block">{driver.nombreCompleto}</span>
                  {driver.telefono && (
                    <span className="mt-1 block break-all text-xs font-normal text-slate-500">
                      {driver.telefono}
                    </span>
                  )}
                </td>
                <td className="break-words px-4 py-4 font-mono text-xs text-slate-300">
                  {driver.numeroDocumento}
                </td>
                <td className="break-words px-4 py-4 font-mono text-xs text-slate-300">
                  {driver.numeroLicencia}
                </td>
                <td className="break-words px-4 py-4 text-slate-300">
                  {driver.categoriaLicencia}
                </td>
                <td className="max-w-xs break-words px-4 py-4 text-slate-300">
                  {carrierLabel(driver.carrierId, carrierDirectory)}
                </td>
                <td className="px-4 py-4">
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${STATUS_CLASSES[driver.estado]}`}
                  >
                    {STATUS_LABELS[driver.estado]}
                  </span>
                </td>
                {canManage && (
                  <td className="px-4 py-4 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1">
                      {driver.estado === "active" && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeStatus(driver, "suspended")
                            }
                            disabled={isMutating}
                            className="min-h-11 rounded-lg px-3 text-xs font-bold text-amber-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Suspender
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeStatus(driver, "inactive")
                            }
                            disabled={isMutating}
                            className="min-h-11 rounded-lg px-3 text-xs font-bold text-rose-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Desactivar
                          </button>
                        </>
                      )}
                      {driver.estado === "suspended" && (
                        <>
                          <button
                            type="button"
                            onClick={() => onChangeStatus(driver, "active")}
                            disabled={isMutating}
                            className="min-h-11 rounded-lg px-3 text-xs font-bold text-emerald-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Activar
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeStatus(driver, "inactive")
                            }
                            disabled={isMutating}
                            className="min-h-11 rounded-lg px-3 text-xs font-bold text-rose-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Desactivar
                          </button>
                        </>
                      )}
                      {driver.estado === "inactive" && (
                        <button
                          type="button"
                          onClick={() => onChangeStatus(driver, "active")}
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
            {isLoading && drivers.length === 0 ? (
              <tr>
                <td
                  colSpan={columnCount}
                  className="px-4 py-10 text-center text-slate-400"
                >
                  Cargando choferes…
                </td>
              </tr>
            ) : hasLoadError && drivers.length === 0 ? (
              <tr>
                <td
                  colSpan={columnCount}
                  className="px-4 py-10 text-center text-slate-400"
                >
                  No se pudo cargar el catálogo de choferes.
                </td>
              </tr>
            ) : drivers.length === 0 ? (
              <tr>
                <td
                  colSpan={columnCount}
                  className="px-4 py-10 text-center text-slate-400"
                >
                  No hay choferes registrados.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}
