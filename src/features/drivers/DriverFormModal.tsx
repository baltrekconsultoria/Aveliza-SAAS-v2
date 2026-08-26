import { useEffect, useRef } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { SearchableSelect } from "../../components/SearchableSelect";
import type { CarrierMaster } from "../../types/carriers";

export type DriverFormField =
  | "nombreCompleto"
  | "numeroDocumento"
  | "numeroLicencia"
  | "categoriaLicencia"
  | "telefono"
  | "correo"
  | "carrierId"
  | "observaciones";

export interface DriverFormValues {
  nombreCompleto: string;
  numeroDocumento: string;
  numeroLicencia: string;
  categoriaLicencia: string;
  telefono: string;
  correo: string;
  carrierId: string;
  observaciones: string;
}

export type DriverFormErrors = Partial<
  Record<DriverFormField | "general", string>
>;

export interface CurrentCarrierOption {
  supabaseId: string;
  label: string;
}

interface DriverFormModalProps {
  mode: "create" | "edit";
  open: boolean;
  values: DriverFormValues;
  errors: DriverFormErrors;
  activeCarriers: CarrierMaster[];
  currentCarrierOption: CurrentCarrierOption | null;
  isLoadingCarriers: boolean;
  carrierWarning: string | null;
  isSaving: boolean;
  onValueChange: (field: DriverFormField, value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}

interface FieldProps {
  id: string;
  label: string;
  field: DriverFormField;
  value: string;
  error?: string;
  disabled: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  onValueChange: (field: DriverFormField, value: string) => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

function focusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter((element) => !element.hasAttribute("aria-hidden"));
}

function TextField({
  id,
  label,
  field,
  value,
  error,
  disabled,
  placeholder,
  autoFocus,
  onValueChange,
}: FieldProps) {
  const errorId = `${id}-error`;

  return (
    <div className="min-w-0 space-y-1.5">
      <label
        htmlFor={id}
        className="block text-xs font-bold uppercase tracking-wider text-slate-300"
      >
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        autoFocus={autoFocus}
        disabled={disabled}
        aria-invalid={error ? "true" : "false"}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => onValueChange(field, event.target.value)}
        placeholder={placeholder}
        className="min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40 disabled:cursor-not-allowed disabled:opacity-60"
      />
      {error && (
        <p id={errorId} role="alert" className="text-xs text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}

export function DriverFormModal({
  mode,
  open,
  values,
  errors,
  activeCarriers,
  currentCarrierOption,
  isLoadingCarriers,
  carrierWarning,
  isSaving,
  onValueChange,
  onSave,
  onCancel,
}: DriverFormModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const keepFocusInDialog = (event: FocusEvent) => {
      const dialog = dialogRef.current;
      if (!dialog || !(event.target instanceof Node)) return;
      if (dialog.contains(event.target)) return;
      // SearchableSelect (and any similar combobox) portals its dropdown to
      // document.body to escape overflow/z-index clipping, so it is never a
      // DOM descendant of `dialog` even while logically part of this form -
      // never snap focus away from it.
      if (
        event.target instanceof Element &&
        event.target.closest("[data-searchable-select-panel]")
      ) {
        return;
      }

      const firstFocusable = focusableElements(dialog)[0];
      (firstFocusable ?? dialog).focus();
    };

    const dialog = dialogRef.current;
    if (dialog && !dialog.contains(document.activeElement)) {
      const firstFocusable = focusableElements(dialog)[0];
      (firstFocusable ?? dialog).focus();
    }

    document.addEventListener("focusin", keepFocusInDialog);
    return () => {
      document.removeEventListener("focusin", keepFocusInDialog);
    };
  }, [isSaving, open]);

  const handleDialogKeyDown = (
    event: ReactKeyboardEvent<HTMLDivElement>,
  ) => {
    if (event.key !== "Tab") return;

    const dialog = dialogRef.current;
    if (!dialog) return;
    const elements = focusableElements(dialog);
    if (elements.length === 0) {
      event.preventDefault();
      dialog.focus();
      return;
    }

    const first = elements[0];
    const last = elements[elements.length - 1];
    const activeElement = document.activeElement;
    if (
      event.shiftKey &&
      (activeElement === first || !dialog.contains(activeElement))
    ) {
      event.preventDefault();
      last.focus();
    } else if (
      !event.shiftKey &&
      (activeElement === last || !dialog.contains(activeElement))
    ) {
      event.preventDefault();
      first.focus();
    }
  };

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/80 p-3 backdrop-blur-sm sm:p-4"
    >
      <div className="flex min-h-full items-start justify-center sm:items-center">
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="driver-form-title"
          aria-busy={isSaving}
          tabIndex={-1}
          onKeyDown={handleDialogKeyDown}
          className="flex max-h-[calc(100dvh-2rem)] w-full min-w-0 max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
        >
          <div className="shrink-0 border-b border-slate-800 p-4 sm:px-6 sm:py-5">
            <h2
              id="driver-form-title"
              className="text-xl font-bold text-slate-100"
            >
              {mode === "edit" ? "Editar chofer" : "Nuevo chofer"}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {mode === "edit"
                ? "Actualice los datos sin modificar el código ni el estado."
                : "El sistema asignará el código automáticamente."}
            </p>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto p-4 sm:p-6">
            <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField
                id="driver-full-name"
                label="Nombre completo"
                field="nombreCompleto"
                value={values.nombreCompleto}
                error={errors.nombreCompleto}
                disabled={isSaving}
                autoFocus
                onValueChange={onValueChange}
              />
              <TextField
                id="driver-document-number"
                label="Número de documento"
                field="numeroDocumento"
                value={values.numeroDocumento}
                error={errors.numeroDocumento}
                disabled={isSaving}
                onValueChange={onValueChange}
              />
              <TextField
                id="driver-license-number"
                label="Número de licencia"
                field="numeroLicencia"
                value={values.numeroLicencia}
                error={errors.numeroLicencia}
                disabled={isSaving}
                onValueChange={onValueChange}
              />
              <TextField
                id="driver-license-category"
                label="Categoría de licencia"
                field="categoriaLicencia"
                value={values.categoriaLicencia}
                error={errors.categoriaLicencia}
                disabled={isSaving}
                onValueChange={onValueChange}
              />
              <TextField
                id="driver-phone"
                label="Teléfono (opcional)"
                field="telefono"
                value={values.telefono}
                error={errors.telefono}
                disabled={isSaving}
                onValueChange={onValueChange}
              />
              <div className="min-w-0 space-y-1.5">
                <label
                  htmlFor="driver-email"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-300"
                >
                  Correo (opcional)
                </label>
                <input
                  id="driver-email"
                  type="email"
                  value={values.correo}
                  disabled={isSaving}
                  aria-invalid={errors.correo ? "true" : "false"}
                  aria-describedby={
                    errors.correo ? "driver-email-error" : undefined
                  }
                  onChange={(event) =>
                    onValueChange("correo", event.target.value)
                  }
                  className="min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40 disabled:cursor-not-allowed disabled:opacity-60"
                />
                {errors.correo && (
                  <p
                    id="driver-email-error"
                    role="alert"
                    className="text-xs text-rose-300"
                  >
                    {errors.correo}
                  </p>
                )}
              </div>

              <div className="min-w-0 space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="driver-carrier"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-300"
                >
                  Transportista (opcional)
                </label>
                <SearchableSelect
                  id="driver-carrier"
                  value={values.carrierId}
                  disabled={isSaving || isLoadingCarriers}
                  aria-describedby={
                    errors.carrierId ? "driver-carrier-error" : undefined
                  }
                  onChange={(value) => onValueChange("carrierId", value)}
                  placeholder="Sin transportista"
                  options={[
                    { value: "", label: "Sin transportista" },
                    ...(currentCarrierOption
                      ? [
                          {
                            value: currentCarrierOption.supabaseId,
                            label: currentCarrierOption.label,
                          },
                        ]
                      : []),
                    ...activeCarriers.map((carrier) => ({
                      value: carrier.supabaseId,
                      label: `${carrier.id_transportista} · ${carrier.nombre}`,
                      searchText: carrier.id_transportista,
                    })),
                  ]}
                  className="min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40 disabled:cursor-not-allowed disabled:opacity-60"
                />
                {errors.carrierId && (
                  <p
                    id="driver-carrier-error"
                    role="alert"
                    className="text-xs text-rose-300"
                  >
                    {errors.carrierId}
                  </p>
                )}
                {isLoadingCarriers && (
                  <p role="status" className="text-xs text-slate-400">
                    Cargando transportistas…
                  </p>
                )}
                {!isLoadingCarriers &&
                  !carrierWarning &&
                  activeCarriers.length === 0 && (
                    <p role="status" className="text-xs text-slate-400">
                      No hay transportistas activos disponibles. Puede crear el
                      chofer sin transportista.
                    </p>
                  )}
                {carrierWarning && (
                  <p role="status" className="text-xs text-amber-300">
                    {carrierWarning}
                  </p>
                )}
              </div>

              <div className="min-w-0 space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="driver-observations"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-300"
                >
                  Observaciones (opcional)
                </label>
                <textarea
                  id="driver-observations"
                  value={values.observaciones}
                  disabled={isSaving}
                  rows={4}
                  aria-invalid={errors.observaciones ? "true" : "false"}
                  aria-describedby={
                    errors.observaciones
                      ? "driver-observations-error"
                      : undefined
                  }
                  onChange={(event) =>
                    onValueChange("observaciones", event.target.value)
                  }
                  className="w-full min-w-0 resize-y rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-slate-100 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40 disabled:cursor-not-allowed disabled:opacity-60"
                />
                {errors.observaciones && (
                  <p
                    id="driver-observations-error"
                    role="alert"
                    className="text-xs text-rose-300"
                  >
                    {errors.observaciones}
                  </p>
                )}
              </div>
            </div>

            {errors.general && (
              <p
                role="alert"
                className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300"
              >
                {errors.general}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-800 bg-slate-900 p-4 min-[390px]:flex-row min-[390px]:justify-end sm:px-6">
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
                ? mode === "edit"
                  ? "Guardando…"
                  : "Creando…"
                : mode === "edit"
                  ? "Guardar cambios"
                  : "Crear chofer"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
