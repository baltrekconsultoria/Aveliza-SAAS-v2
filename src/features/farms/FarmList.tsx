import { Plus } from "lucide-react";
import type { FarmMaster } from "../../types/farms";
import type { SupplierMaster } from "../../types/suppliers";

interface FarmListProps {
  supplier: SupplierMaster | null;
  farms: FarmMaster[];
  canManage: boolean;
  isMutating: boolean;
  onCreate: () => void;
  onEdit: (farm: FarmMaster) => void;
  onToggleActive: (farm: FarmMaster) => void;
}

export function FarmList({ supplier, farms, canManage, isMutating, onCreate, onEdit, onToggleActive }: FarmListProps) {
  const supplierFarms = supplier
    ? farms.filter((farm) => farm.supplierSupabaseId === supplier.supabaseId)
    : [];

  return (
    <section className="min-w-0 space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-100">Granjas</h2>
          <p className="text-xs text-slate-400">{supplier ? `Proveedor: ${supplier.nombre}` : "Seleccione un proveedor"}</p>
        </div>
        {supplier && canManage && (
          <button type="button" onClick={onCreate} disabled={!supplier.activo || isMutating} className="rounded-lg bg-[#971d75] p-2 text-white disabled:opacity-50" aria-label="Crear granja">
            <Plus className="h-4 w-4" />
          </button>
        )}
      </div>

      {supplier && !supplier.activo && <p className="text-xs text-amber-300">El proveedor está inactivo: no puede crear ni reactivar granjas.</p>}
      {!supplier ? (
        <p className="py-12 text-center text-slate-400">Seleccione un proveedor para ver sus granjas.</p>
      ) : (
        <div className="space-y-2">
          {supplierFarms.map((farm) => (
            <div key={farm.supabaseId} className="rounded-xl border border-slate-800 p-3">
              <div className="flex justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-[#e772bb]">{farm.id_granja}</p>
                  <p className="truncate font-medium text-slate-100">{farm.nombre}</p>
                  <p className="truncate text-xs text-slate-400">{farm.zona}</p>
                </div>
                <div className="text-right">
                  <p className={farm.activo ? "text-xs text-emerald-400" : "text-xs text-rose-400"}>{farm.activo ? "Activa" : "Inactiva"}</p>
                  {canManage && (
                    <div className="mt-2 flex justify-end gap-3">
                      <button type="button" disabled={isMutating} onClick={() => onEdit(farm)} className="text-xs text-slate-300 underline disabled:opacity-40">
                        Editar
                      </button>
                      <button
                        type="button"
                        disabled={isMutating || (!farm.activo && !supplier.activo)}
                        onClick={() => onToggleActive(farm)}
                        className="text-xs text-slate-300 underline disabled:opacity-40"
                      >
                        {farm.activo ? "Desactivar" : "Activar"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
          {!supplierFarms.length && <p className="py-8 text-center text-slate-400">No hay granjas para este proveedor.</p>}
        </div>
      )}
    </section>
  );
}
