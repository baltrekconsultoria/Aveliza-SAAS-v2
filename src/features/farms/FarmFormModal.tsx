import type { SupplierMaster } from "../../types/suppliers";

interface FarmFormModalProps {
  open: boolean;
  supplier: SupplierMaster | null;
  name: string;
  zone: string;
  error: string | null;
  isSaving: boolean;
  onNameChange: (value: string) => void;
  onZoneChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}

export function FarmFormModal({ open, supplier, name, zone, error, isSaving, onNameChange, onZoneChange, onSave, onCancel }: FarmFormModalProps) {
  if (!open || !supplier) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4" role="dialog" aria-modal="true" aria-labelledby="farm-form-title">
      <div className="max-h-[calc(100vh-2rem)] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-xl">
        <div>
          <h2 id="farm-form-title" className="text-xl font-bold text-slate-100">Crear granja</h2>
          <p className="truncate text-xs text-slate-400">Proveedor: {supplier.nombre}</p>
        </div>
        <label htmlFor="farm-name" className="sr-only">Nombre de la granja</label>
        <input
          id="farm-name"
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
          placeholder="Nombre"
          className="min-w-0 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
        />
        <label htmlFor="farm-zone" className="sr-only">Zona de la granja</label>
        <input
          id="farm-zone"
          value={zone}
          onChange={(event) => onZoneChange(event.target.value)}
          placeholder="Zona"
          className="min-w-0 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
        />
        {error && <p className="text-sm text-rose-200">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={isSaving} className="min-h-11 rounded-lg px-3 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50">Cancelar</button>
          <button type="button" onClick={onSave} disabled={isSaving || !supplier.activo} className="min-h-11 rounded-lg bg-[#971d75] px-3 text-sm text-white disabled:opacity-50">Crear granja</button>
        </div>
      </div>
    </div>
  );
}
