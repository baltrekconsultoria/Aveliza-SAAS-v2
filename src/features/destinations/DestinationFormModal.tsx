import type { DestinationMaster } from "../../types/destinations";

interface DestinationFormModalProps {
  open: boolean;
  mode: "create" | "edit";
  destination: DestinationMaster | null;
  value: string;
  error: string | null;
  isSaving: boolean;
  onValueChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}

export function DestinationFormModal({
  open,
  mode,
  destination,
  value,
  error,
  isSaving,
  onValueChange,
  onSave,
  onCancel,
}: DestinationFormModalProps) {
  if (!open || (mode === "edit" && !destination)) return null;

  const characterCount = Array.from(value.trim()).length;
  const isEditing = mode === "edit";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="destination-form-title"
      aria-busy={isSaving}
    >
      <div className="max-h-[calc(100vh-1.5rem)] w-full max-w-md space-y-5 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-2xl sm:p-6">
        <div>
          <h2
            id="destination-form-title"
            className="text-xl font-bold text-slate-100"
          >
            {isEditing ? "Editar destino" : "Nuevo destino"}
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            {isEditing
              ? "Actualice el nombre sin modificar el código ni el estado."
              : "El sistema asignará el código automáticamente."}
          </p>
        </div>

        {isEditing && destination && (
          <div className="grid grid-cols-1 gap-3 min-[390px]:grid-cols-2">
            <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/50 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Código
              </p>
              <p className="mt-1 break-all font-mono text-sm font-bold text-[#e772bb]">
                {destination.id_destino}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Estado
              </p>
              <p
                className={`mt-1 text-sm font-bold ${
                  destination.activo ? "text-emerald-300" : "text-rose-300"
                }`}
              >
                {destination.activo ? "Activo" : "Inactivo"}
              </p>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <label
            htmlFor="destination-name"
            className="block text-xs font-bold uppercase tracking-wider text-slate-300"
          >
            Nombre del destino
          </label>
          <input
            id="destination-name"
            type="text"
            value={value}
            autoFocus
            disabled={isSaving}
            aria-invalid={error ? "true" : "false"}
            aria-describedby={error ? "destination-form-error" : "destination-name-help"}
            onChange={(event) => onValueChange(event.target.value)}
            placeholder="Ej. Bambúes"
            className="min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40 disabled:cursor-not-allowed disabled:opacity-60"
          />
          <div
            id="destination-name-help"
            className="flex justify-between gap-3 text-xs text-slate-500"
          >
            <span>Máximo 160 caracteres.</span>
            <span className={characterCount > 160 ? "text-rose-300" : ""}>
              {characterCount}/160
            </span>
          </div>
          {error && (
            <p
              id="destination-form-error"
              role="alert"
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300"
            >
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 min-[390px]:flex-row min-[390px]:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSaving}
            className="min-h-11 rounded-xl px-4 text-sm font-bold text-slate-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={isSaving}
            className="min-h-11 rounded-xl bg-[#971d75] px-5 text-sm font-bold text-white transition-colors hover:bg-[#801460] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving
              ? isEditing
                ? "Guardando…"
                : "Creando…"
              : isEditing
                ? "Guardar cambios"
                : "Crear destino"}
          </button>
        </div>
      </div>
    </div>
  );
}
