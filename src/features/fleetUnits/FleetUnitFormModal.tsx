import { useEffect, useRef } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { SearchableSelect } from "../../components/SearchableSelect";
import type { CarrierMaster } from "../../types/carriers";
import type { FleetUnitFuelTypeOption } from "../../types/fleetCloud";

export type FleetUnitFormField =
  | "placa"
  | "descripcion"
  | "carrierId"
  | "tipoVehiculo"
  | "capacidadJabas"
  | "capacidadMaximaKg";

export interface FleetUnitFormValues {
  placa: string;
  descripcion: string;
  carrierId: string;
  tipoVehiculo: string;
  capacidadJabas: string;
  capacidadMaximaKg: string;
}

export type FleetUnitFormErrors = Partial<
  Record<FleetUnitFormField | "general", string>
>;

export interface CurrentCarrierOption {
  supabaseId: string;
  label: string;
}

interface FleetUnitFormModalProps {
  mode: "create" | "edit";
  open: boolean;
  values: FleetUnitFormValues;
  errors: FleetUnitFormErrors;
  activeCarriers: CarrierMaster[];
  currentCarrierOption: CurrentCarrierOption | null;
  isLoadingCarriers: boolean;
  carrierWarning: string | null;
  isSaving: boolean;
  onValueChange: (field: FleetUnitFormField, value: string) => void;
  onSave: () => void;
  onCancel: () => void;
  // Fuel type configuration - mode === "edit" only, loaded on-demand.
  fuelTypeOptions: FleetUnitFuelTypeOption[];
  selectedFuelTypeIds: string[];
  isLoadingFuelConfig: boolean;
  fuelConfigError: string | null;
  fuelSelectionError: string | null;
  onToggleFuelType: (fuelTypeId: string) => void;
  onRetryFuelConfig: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

function focusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter((element) => !element.hasAttribute("aria-hidden"));
}

export function FleetUnitFormModal({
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
  fuelTypeOptions,
  selectedFuelTypeIds,
  isLoadingFuelConfig,
  fuelConfigError,
  fuelSelectionError,
  onToggleFuelType,
  onRetryFuelConfig,
}: FleetUnitFormModalProps) {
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
      // SearchableSelect portals its dropdown to document.body, so it is
      // never a DOM descendant of `dialog` even while logically part of
      // this form - never snap focus away from it.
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

  // Guardar stays disabled while the fuel configuration is loading or failed
  // to load - there is no safe baseline to diff against otherwise (edit
  // mode only; create mode never loads fuel configuration).
  const disableSave =
    isSaving || (mode === "edit" && (isLoadingFuelConfig || fuelConfigError !== null));

  return createPortal(
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/80 p-3 backdrop-blur-sm sm:p-4">
      <div className="flex min-h-full items-start justify-center sm:items-center">
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="fleet-unit-form-title"
          aria-busy={isSaving}
          tabIndex={-1}
          onKeyDown={handleDialogKeyDown}
          className="flex max-h-[calc(100dvh-2rem)] w-full min-w-0 max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
        >
          <div className="shrink-0 border-b border-slate-800 p-4 sm:px-6 sm:py-5">
            <h2
              id="fleet-unit-form-title"
              className="text-xl font-bold text-slate-100"
            >
              {mode === "edit" ? "Editar unidad" : "Nueva unidad"}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {mode === "edit"
                ? "Actualice los datos sin modificar el código ni el estado."
                : "El sistema asignará el código automáticamente."}
            </p>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto p-4 sm:p-6">
            <div className="space-y-1.5">
              <label
                htmlFor="fleet-unit-plate"
                className="block text-xs font-bold uppercase tracking-wider text-slate-300"
              >
                Placa
              </label>
              <input
                id="fleet-unit-plate"
                type="text"
                autoFocus
                value={values.placa}
                disabled={isSaving}
                aria-invalid={errors.placa ? "true" : "false"}
                aria-describedby={
                  errors.placa ? "fleet-unit-plate-error" : undefined
                }
                onChange={(event) =>
                  onValueChange("placa", event.target.value)
                }
                className="min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40 disabled:cursor-not-allowed disabled:opacity-60"
              />
              {errors.placa && (
                <p
                  id="fleet-unit-plate-error"
                  role="alert"
                  className="text-xs text-rose-300"
                >
                  {errors.placa}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="fleet-unit-vehicle-type"
                className="block text-xs font-bold uppercase tracking-wider text-slate-300"
              >
                Tipo de vehículo
              </label>
              <select
                id="fleet-unit-vehicle-type"
                value={values.tipoVehiculo}
                disabled={isSaving}
                aria-invalid={errors.tipoVehiculo ? "true" : "false"}
                aria-describedby={
                  errors.tipoVehiculo ? "fleet-unit-vehicle-type-error" : undefined
                }
                onChange={(event) =>
                  onValueChange("tipoVehiculo", event.target.value)
                }
                className="min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <option value="truck">Camión</option>
                <option value="tractor">Tracto</option>
              </select>
              {errors.tipoVehiculo && (
                <p
                  id="fleet-unit-vehicle-type-error"
                  role="alert"
                  className="text-xs text-rose-300"
                >
                  {errors.tipoVehiculo}
                </p>
              )}
              {values.tipoVehiculo === "tractor" && (
                <p className="text-xs text-slate-400">
                  Un Tracto no tiene capacidad propia; necesita una Carreta
                  asignada en Gestión de Flota para poder transportar carga.
                </p>
              )}
            </div>

            {mode === "edit" && (
              <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Tipo(s) de combustible
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Seleccione los combustibles compatibles con esta unidad.
                  </p>
                </div>

                {isLoadingFuelConfig && (
                  <p role="status" className="text-xs text-slate-400">
                    Cargando tipos de combustible…
                  </p>
                )}

                {!isLoadingFuelConfig && fuelConfigError && (
                  <div className="space-y-2">
                    <p role="alert" className="text-xs text-rose-300">
                      {fuelConfigError}
                    </p>
                    <button
                      type="button"
                      onClick={onRetryFuelConfig}
                      disabled={isSaving}
                      className="min-h-9 rounded-lg border border-slate-700 px-3 text-xs font-bold text-slate-200 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Reintentar
                    </button>
                  </div>
                )}

                {!isLoadingFuelConfig && !fuelConfigError && (
                  <div className="space-y-1">
                    {fuelTypeOptions.map((option) => {
                      const isChecked = selectedFuelTypeIds.includes(option.id);
                      return (
                        <label
                          key={option.id}
                          className="flex min-h-9 cursor-pointer items-start gap-2.5 rounded-lg px-1 py-1 hover:bg-slate-800/40"
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={isSaving}
                            onChange={() => onToggleFuelType(option.id)}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-600 text-[#971d75] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb]"
                          />
                          <span className="text-sm text-slate-200">
                            {option.name}
                            {!option.isActive && (
                              <span className="block text-[11px] font-normal text-amber-300">
                                Inactivo · asignación existente
                              </span>
                            )}
                          </span>
                        </label>
                      );
                    })}
                    {fuelSelectionError && (
                      <p role="alert" className="text-xs text-rose-300">
                        {fuelSelectionError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="fleet-unit-description"
                className="block text-xs font-bold uppercase tracking-wider text-slate-300"
              >
                Descripción (opcional)
              </label>
              <textarea
                id="fleet-unit-description"
                value={values.descripcion}
                disabled={isSaving}
                rows={4}
                aria-invalid={errors.descripcion ? "true" : "false"}
                aria-describedby={
                  errors.descripcion
                    ? "fleet-unit-description-error"
                    : undefined
                }
                onChange={(event) =>
                  onValueChange("descripcion", event.target.value)
                }
                className="w-full min-w-0 resize-y rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-slate-100 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40 disabled:cursor-not-allowed disabled:opacity-60"
              />
              {errors.descripcion && (
                <p
                  id="fleet-unit-description-error"
                  role="alert"
                  className="text-xs text-rose-300"
                >
                  {errors.descripcion}
                </p>
              )}
            </div>

            {values.tipoVehiculo === "truck" && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="fleet-unit-capacity-crates"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-300"
                >
                  Capacidad de jabas
                </label>
                <input
                  id="fleet-unit-capacity-crates"
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  value={values.capacidadJabas}
                  disabled={isSaving}
                  aria-invalid={errors.capacidadJabas ? "true" : "false"}
                  aria-describedby={
                    errors.capacidadJabas
                      ? "fleet-unit-capacity-crates-error"
                      : undefined
                  }
                  onChange={(event) =>
                    onValueChange("capacidadJabas", event.target.value)
                  }
                  className="min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40 disabled:cursor-not-allowed disabled:opacity-60"
                />
                {errors.capacidadJabas && (
                  <p
                    id="fleet-unit-capacity-crates-error"
                    role="alert"
                    className="text-xs text-rose-300"
                  >
                    {errors.capacidadJabas}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="fleet-unit-max-payload"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-300"
                >
                  Capacidad máxima de carga (kg)
                </label>
                <input
                  id="fleet-unit-max-payload"
                  type="number"
                  min={1}
                  step={0.01}
                  inputMode="decimal"
                  value={values.capacidadMaximaKg}
                  disabled={isSaving}
                  aria-invalid={errors.capacidadMaximaKg ? "true" : "false"}
                  aria-describedby={
                    errors.capacidadMaximaKg
                      ? "fleet-unit-max-payload-error"
                      : undefined
                  }
                  onChange={(event) =>
                    onValueChange("capacidadMaximaKg", event.target.value)
                  }
                  className="min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40 disabled:cursor-not-allowed disabled:opacity-60"
                />
                {errors.capacidadMaximaKg && (
                  <p
                    id="fleet-unit-max-payload-error"
                    role="alert"
                    className="text-xs text-rose-300"
                  >
                    {errors.capacidadMaximaKg}
                  </p>
                )}
              </div>
            </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="fleet-unit-carrier"
                className="block text-xs font-bold uppercase tracking-wider text-slate-300"
              >
                Transportista (opcional)
              </label>
              <SearchableSelect
                id="fleet-unit-carrier"
                value={values.carrierId}
                disabled={isSaving || isLoadingCarriers}
                aria-describedby={
                  errors.carrierId
                    ? "fleet-unit-carrier-error"
                    : undefined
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
                  id="fleet-unit-carrier-error"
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
                    No hay transportistas activos disponibles. Puede guardar
                    la unidad sin transportista.
                  </p>
                )}
              {carrierWarning && (
                <p role="status" className="text-xs text-amber-300">
                  {carrierWarning}
                </p>
              )}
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
              disabled={disableSave}
              className="min-h-11 rounded-xl bg-[#971d75] px-5 text-sm font-bold text-white transition-colors hover:bg-[#801460] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSaving
                ? mode === "edit"
                  ? "Guardando…"
                  : "Creando…"
                : mode === "edit"
                  ? "Guardar cambios"
                  : "Crear unidad"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
