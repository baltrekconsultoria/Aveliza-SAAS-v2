import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, X } from "lucide-react";
import type { DriverRouteDetail } from "../../types/driverRoutesCloud";
import { DriverGeolocationError, requestDriverLocation } from "./driverGeolocation";
import {
  finishLoadingAndDepart,
  updateCompletedRouteActuals,
  type DriverTransitionOutcome,
} from "./driverRoutesRepository";
import {
  DriverRouteRepositoryError,
  normalizeDriverRouteRepositoryError,
} from "./driverRoutesRepositorySupport";
import { sortByProductPriority } from "../products/productPriorityOrder";
import { buildDriverDestinationEtaValue } from "./driverDestinationEta";
import { formatRouteDateTimeLima, isoToDatetimeLocalLima } from "./routeDateTime";

// "finalize" records the Route's first real collection and completes it in
// the same step; "editActuals" corrects those same fields afterwards on a
// Route that is already 'completed', without touching its status/lifecycle
// (checkpoint DRIVER ROUTE LIFECYCLE SIMPLIFICATION). Same form, same line
// identifiers (purchase_order_item_id) - only the copy, prefill and target
// RPC differ.
export type FinalizeLoadingModalMode = "finalize" | "editActuals";

interface FinalizeLoadingModalProps {
  route: DriverRouteDetail;
  mode: FinalizeLoadingModalMode;
  onClose: () => void;
  onSuccess: (outcome: DriverTransitionOutcome) => void;
}

interface LineDraft {
  purchaseOrderItemId: string;
  productName: string;
  productCode: string;
  assignedCrates: number;
  birdsPerCrate: number;
  plannedAverageWeightKg: number | null;
  actualCratesInput: string;
}

function parseNonNegativeInteger(input: string): number | null {
  const trimmed = input.trim();
  if (!/^[0-9]+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : null;
}

// Peso Bruto: strictly positive, never zero/negative/NaN, and always
// required from this form - unlike the retired per-line weight input it
// replaces, there is no "leave it empty" option here.
function parsePositiveWeight(input: string): number | null {
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value <= 0) return null;
  return value;
}

export function FinalizeLoadingModal({ route, mode, onClose, onSuccess }: FinalizeLoadingModalProps) {
  const [lines, setLines] = useState<LineDraft[]>(() =>
    route.lines.map((line) => ({
      purchaseOrderItemId: line.purchaseOrderItemId,
      productName: line.productName,
      productCode: line.productCode,
      assignedCrates: line.assignedCrates,
      birdsPerCrate: line.birdsPerCrate,
      plannedAverageWeightKg: line.plannedAverageWeightKg,
      // "finalize": nothing recorded yet, default to what was assigned.
      // "editActuals": start from what's already on record, ready to correct.
      actualCratesInput: String(mode === "editActuals" ? line.actualCrates : line.assignedCrates),
    })),
  );
  // Peso Bruto: one value for the whole load, not per product line.
  // "editActuals" prefills whatever is already on record so it can be
  // corrected; "finalize" always starts empty and requires an explicit,
  // strictly positive entry.
  const [grossWeightKgInput, setGrossWeightKgInput] = useState(
    mode === "editActuals" && route.grossWeightKg !== null ? String(route.grossWeightKg) : "",
  );
  const [isModifyingDestinationEta, setIsModifyingDestinationEta] = useState(false);
  const [destinationEtaInput, setDestinationEtaInput] = useState(() =>
    isoToDatetimeLocalLima(
      route.estimatedDestinationArrivalDriverAt ?? route.estimatedDestinationArrivalT1At,
    ),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const updateLine = (purchaseOrderItemId: string, patch: Partial<LineDraft>) => {
    setLines((previous) =>
      previous.map((line) =>
        line.purchaseOrderItemId === purchaseOrderItemId ? { ...line, ...patch } : line,
      ),
    );
  };
  const visibleLines = sortByProductPriority<LineDraft>(
    lines,
    (line) => line.productName,
  );

  const handleSubmit = async () => {
    setError(null);
    const parsedLines: { purchaseOrderItemId: string; actualCrates: number; actualAverageWeightKg: number | null }[] = [];
    for (const line of lines) {
      const actualCrates = parseNonNegativeInteger(line.actualCratesInput);
      if (actualCrates === null) {
        setError(`Ingrese un número entero válido de jabas reales para ${line.productName}.`);
        return;
      }
      parsedLines.push({
        purchaseOrderItemId: line.purchaseOrderItemId,
        actualCrates,
        // Legacy per-line field - this form no longer collects it.
        actualAverageWeightKg: null,
      });
    }
    const grossWeightKg = parsePositiveWeight(grossWeightKgInput);
    if (grossWeightKg === null) {
      setError("Ingrese el peso bruto (kg) del camión cargado. Debe ser mayor a cero.");
      return;
    }
    let estimatedDestinationArrivalDriverAt: string | null = null;
    if (mode === "finalize") {
      try {
        estimatedDestinationArrivalDriverAt = buildDriverDestinationEtaValue({
          estimatedDestinationArrivalT1At: route.estimatedDestinationArrivalT1At,
          isModifying: isModifyingDestinationEta,
          datetimeLocalValue: destinationEtaInput,
        });
      } catch (caughtError) {
        setError(caughtError instanceof Error ? caughtError.message : "La hora estimada de llegada no es válida.");
        return;
      }
    }
    setIsSubmitting(true);
    try {
      let outcome: DriverTransitionOutcome;
      if (mode === "finalize") {
        const location = await requestDriverLocation();
        outcome = await finishLoadingAndDepart(
          route.supabaseId,
          route.version,
          parsedLines,
          route.code,
          grossWeightKg,
          location,
          estimatedDestinationArrivalDriverAt,
        );
      } else {
        outcome = await updateCompletedRouteActuals(
          route.supabaseId,
          route.version,
          parsedLines,
          route.code,
          grossWeightKg,
        );
      }
      onSuccess(outcome);
    } catch (caughtError) {
      const normalized =
        caughtError instanceof DriverRouteRepositoryError || caughtError instanceof DriverGeolocationError
          ? caughtError
          : normalizeDriverRouteRepositoryError(caughtError);
      setError(normalized.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[110] overflow-y-auto bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="flex min-h-full items-start justify-center sm:items-center">
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="finalize-loading-title"
          className="flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
        >
          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-800 px-4 py-4 sm:px-6">
            <div className="min-w-0">
              <p className="font-mono text-xs font-bold text-[#d455a9]">{route.code}</p>
              <h2 id="finalize-loading-title" className="mt-1 text-lg font-bold text-slate-100">
                {mode === "finalize" ? "Registrar carga" : "Editar datos reales"}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {mode === "finalize"
                  ? "Registra las jabas reales recogidas y el peso bruto del camión."
                  : "Corrija las jabas reales y el peso bruto registrados para esta Ruta ya completada."}
              </p>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              aria-label="Cerrar"
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:opacity-50"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
            <div className="space-y-3">
              {visibleLines.map((line) => {
                const actualCrates = parseNonNegativeInteger(line.actualCratesInput);
                const differsFromAssigned =
                  actualCrates !== null && actualCrates !== line.assignedCrates;
                return (
                  <div
                    key={line.purchaseOrderItemId}
                    className="rounded-xl border border-slate-800 bg-slate-950/50 p-4"
                  >
                    <p className="text-sm font-bold text-slate-200">{line.productName}</p>
                    <p className="font-mono text-[10px] text-slate-500">{line.productCode}</p>
                    <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                      <div>
                        <dt className="text-slate-500">Asignadas</dt>
                        <dd className="mt-1 font-semibold text-slate-300">{line.assignedCrates} jabas</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Aves/jaba</dt>
                        <dd className="mt-1 font-semibold text-slate-300">{line.birdsPerCrate}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Peso planificado</dt>
                        <dd className="mt-1 font-semibold text-slate-300">
                          {line.plannedAverageWeightKg === null
                            ? "—"
                            : `${line.plannedAverageWeightKg.toFixed(3)} kg`}
                        </dd>
                      </div>
                    </dl>
                    <div className="mt-3 max-w-xs">
                      <label className="block">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Jabas reales
                        </span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={1}
                          value={line.actualCratesInput}
                          disabled={isSubmitting}
                          onChange={(event) =>
                            updateLine(line.purchaseOrderItemId, { actualCratesInput: event.target.value })
                          }
                          className="mt-1 w-full min-h-11 rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                        />
                      </label>
                    </div>
                    {differsFromAssigned && (
                      <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-amber-400">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        El recojo real difiere de lo programado.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
              <label className="block">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Peso bruto (kg)
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.001"
                  placeholder="0.000"
                  value={grossWeightKgInput}
                  disabled={isSubmitting}
                  onChange={(event) => setGrossWeightKgInput(event.target.value)}
                  className="mt-1 w-full min-h-11 max-w-xs rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                />
              </label>
              <p className="mt-1.5 text-[11px] text-slate-500">
                Peso total del camión cargado según la guía.
              </p>
            </div>

            {mode === "finalize" && (
              <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Hora estimada de llegada al destino
                </p>
                {route.estimatedDestinationArrivalT1At !== null ? (
                  <>
                    <p className="mt-1 text-xs text-slate-300">
                      Programada por T1: {formatRouteDateTimeLima(route.estimatedDestinationArrivalT1At)}
                    </p>
                    {route.estimatedDestinationArrivalDriverAt !== null && (
                      <p className="mt-1 text-[11px] text-slate-500">
                        Hora informada anteriormente por el chofer: {formatRouteDateTimeLima(route.estimatedDestinationArrivalDriverAt)}
                      </p>
                    )}
                    <div className="mt-3 space-y-2 text-sm text-slate-200">
                      <label className="flex min-h-8 items-center gap-2">
                        <input
                          type="radio"
                          name="destination-eta-choice"
                          checked={!isModifyingDestinationEta}
                          disabled={isSubmitting}
                          onChange={() => setIsModifyingDestinationEta(false)}
                        />
                        Mantener hora programada
                      </label>
                      <label className="flex min-h-8 items-center gap-2">
                        <input
                          type="radio"
                          name="destination-eta-choice"
                          checked={isModifyingDestinationEta}
                          disabled={isSubmitting}
                          onChange={() => setIsModifyingDestinationEta(true)}
                        />
                        Modificar hora
                      </label>
                    </div>
                    {isModifyingDestinationEta && (
                      <label className="mt-3 block max-w-xs">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Hora de Perú</span>
                        <input
                          type="datetime-local"
                          value={destinationEtaInput}
                          disabled={isSubmitting}
                          onChange={(event) => setDestinationEtaInput(event.target.value)}
                          className="mt-1 min-h-11 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                        />
                      </label>
                    )}
                  </>
                ) : (
                  <>
                    <p className="mt-1 text-xs text-slate-500">Opcional · Hora de Perú</p>
                    <label className="mt-3 block max-w-xs">
                      <span className="sr-only">Hora estimada de llegada al destino</span>
                      <input
                        type="datetime-local"
                        value={destinationEtaInput}
                        disabled={isSubmitting}
                        onChange={(event) => setDestinationEtaInput(event.target.value)}
                        className="min-h-11 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                      />
                    </label>
                  </>
                )}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
              >
                {error}
              </div>
            )}
          </div>

          <footer className="flex shrink-0 items-center justify-end gap-3 border-t border-slate-800 px-4 py-4 sm:px-6">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="min-h-11 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:border-slate-600 disabled:cursor-wait disabled:opacity-60"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={isSubmitting}
              className="min-h-11 rounded-xl bg-[#971d75] px-5 text-xs font-bold text-white transition-colors hover:bg-[#801862] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            >
              {isSubmitting ? "Guardando…" : mode === "finalize" ? "Confirmar carga" : "Guardar cambios"}
            </button>
          </footer>
        </section>
      </div>
    </div>,
    document.body,
  );
}
