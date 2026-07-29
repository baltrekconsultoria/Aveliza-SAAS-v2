import { Plus, RefreshCw } from "lucide-react";
import type { SupplierMaster } from "../../types/suppliers";

export type SupplierStatusFilter = "all" | "active" | "inactive";

function supplierStatusFilterFromValue(value: string): SupplierStatusFilter {
  return value === "active" || value === "inactive" ? value : "all";
}

interface SupplierListProps {
  suppliers: SupplierMaster[];
  totalSupplierCount: number;
  selectedSupplierId?: string;
  farmsCountBySupplier: (supplierId: string) => number;
  search: string;
  statusFilter: SupplierStatusFilter;
  canManage: boolean;
  isLoading: boolean;
  isMutating: boolean;
  onSearchChange: (value: string) => void;
  onStatusFilterChange: (value: SupplierStatusFilter) => void;
  onSelect: (supplier: SupplierMaster) => void;
  onCreate: () => void;
  onEdit: (supplier: SupplierMaster) => void;
  onToggleActive: (supplier: SupplierMaster) => void;
  onRefresh: () => void;
}

export function SupplierList({
  suppliers,
  totalSupplierCount,
  selectedSupplierId,
  farmsCountBySupplier,
  search,
  statusFilter,
  canManage,
  isLoading,
  isMutating,
  onSearchChange,
  onStatusFilterChange,
  onSelect,
  onCreate,
  onEdit,
  onToggleActive,
  onRefresh,
}: SupplierListProps) {
  return (
    <section className="min-w-0 space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-100">Proveedores</h1>
          <p className="text-xs text-slate-400">
            {suppliers.length === totalSupplierCount
              ? totalSupplierCount
              : `${suppliers.length} de ${totalSupplierCount}`} registrados
          </p>
        </div>
        <div className="flex gap-2">
          {canManage && (
            <button type="button" onClick={onCreate} disabled={isMutating} className="rounded-lg bg-[#971d75] p-2 text-white disabled:opacity-50" aria-label="Crear proveedor">
              <Plus className="h-4 w-4" />
            </button>
          )}
          <button type="button" onClick={onRefresh} className="rounded-lg p-2 text-slate-300 hover:bg-slate-800" aria-label="Actualizar proveedores">
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
        <div className="min-w-0 flex-1">
          <label htmlFor="supplier-search" className="sr-only">Buscar proveedores</label>
          <input
            id="supplier-search"
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Buscar por código o nombre"
            className="min-h-11 w-full min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-500"
          />
        </div>
        <div className="sm:w-36">
          <label htmlFor="supplier-status-filter" className="sr-only">Filtrar proveedores por estado</label>
          <select
            id="supplier-status-filter"
            value={statusFilter}
            onChange={(event) => onStatusFilterChange(supplierStatusFilterFromValue(event.target.value))}
            className="min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100"
          >
            <option value="all">Todos</option>
            <option value="active">Activos</option>
            <option value="inactive">Inactivos</option>
          </select>
        </div>
      </div>

      {isLoading && totalSupplierCount === 0 ? (
        <p className="text-slate-400">Cargando proveedores…</p>
      ) : (
        <div className="space-y-2">
          {suppliers.map((supplier) => (
            <div
              key={supplier.supabaseId}
              className={`w-full rounded-xl border ${selectedSupplierId === supplier.supabaseId ? "border-[#971d75] bg-[#971d75]/10" : "border-slate-800 hover:bg-slate-800"}`}
            >
              <button type="button" onClick={() => onSelect(supplier)} className="w-full p-3 text-left" aria-pressed={selectedSupplierId === supplier.supabaseId}>
              <div className="flex justify-between gap-2">
                <span className="font-mono text-xs text-[#e772bb]">{supplier.id_proveedor}</span>
                <span className={supplier.activo ? "text-xs text-emerald-400" : "text-xs text-rose-400"}>{supplier.activo ? "Activo" : "Inactivo"}</span>
              </div>
              <p className="truncate font-medium text-slate-100">{supplier.nombre}</p>
              <p className="text-xs text-slate-400">{farmsCountBySupplier(supplier.supabaseId)} granjas</p>
              </button>
              {canManage && (
                <div className="mb-3 ml-3 flex gap-3">
                  <button type="button" disabled={isMutating} onClick={() => onEdit(supplier)} className="text-xs text-slate-300 underline disabled:opacity-40">
                    Editar
                  </button>
                  <button type="button" disabled={isMutating} onClick={() => onToggleActive(supplier)} className="text-xs text-slate-300 underline disabled:opacity-40">
                    {supplier.activo ? "Desactivar" : "Activar"}
                  </button>
                </div>
              )}
            </div>
          ))}
          {!suppliers.length && (
            <p className="py-8 text-center text-slate-400">
              {totalSupplierCount === 0
                ? "No hay proveedores registrados."
                : "No se encontraron proveedores con los filtros seleccionados."}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
