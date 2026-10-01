import { createPortal } from "react-dom";
import type { SupplierMaster } from "../../types/suppliers";

export type SupplierFormMode = "create" | "edit";

interface SupplierFormModalProps {
  open: boolean;
  mode: SupplierFormMode;
  supplier: SupplierMaster | null;
  value: string;
  error: string | null;
  isSaving: boolean;
  onValueChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}

export function SupplierFormModal({ open, mode, supplier, value, error, isSaving, onValueChange, onSave, onCancel }: SupplierFormModalProps) {
  if (!open || (mode === "edit" && !supplier)) return null;

  const isEditing = mode === "edit";

  return createPortal(
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/70 p-4">
      <div className="flex min-h-full items-start justify-center sm:items-center">
        <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-xl" role="dialog" aria-modal="true" aria-labelledby="supplier-form-title">
        <div>
          <h2 id="supplier-form-title" className="text-xl font-bold text-slate-100">
            {isEditing ? "Editar proveedor" : "Nueva empresa proveedora"}
          </h2>
          <p className="text-xs text-slate-400">Ingrese el nombre del proveedor.</p>
        </div>
        {isEditing && supplier && (
          <p className="text-sm text-slate-300">
            Código: <span className="font-mono text-[#e772bb]">{supplier.id_proveedor}</span>
          </p>
        )}
        <label htmlFor="supplier-name" className="sr-only">Nombre del proveedor</label>
        <input
          id="supplier-name"
          value={value}
          onChange={(event) => onValueChange(event.target.value)}
          placeholder="Nombre del proveedor"
          className="min-w-0 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
        />
        {error && <p className="text-sm text-rose-300">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={isSaving} className="min-h-11 rounded-lg px-3 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50">Cancelar</button>
          <button type="button" onClick={onSave} disabled={isSaving} className="min-h-11 rounded-lg bg-[#971d75] px-3 text-sm text-white disabled:opacity-50">
            {isEditing ? "Guardar cambios" : "Crear proveedor"}
          </button>
        </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
