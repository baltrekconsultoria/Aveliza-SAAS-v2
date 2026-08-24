import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, RefreshCw, X } from "lucide-react";
import type {
  DriverFleetAssignment,
  FleetAssignmentConflict,
  ReactivateDriverFleetAssignmentInput,
  ReactivateDriverFleetAssignmentResult,
} from "../../types/fleetCloud";

interface ReactivateAssignmentModalProps {
  historicalAssignment: DriverFleetAssignment;
  driverLabel: string;
  fleetUnitLabel: string;
  trailerLabel: string | null;
  isMutating: boolean;
  onCancel: () => void;
  onReactivate: (
    input: ReactivateDriverFleetAssignmentInput,
  ) => Promise<ReactivateDriverFleetAssignmentResult>;
  onSuccess: (
    result: Extract<ReactivateDriverFleetAssignmentResult, { status: "ok" }>,
  ) => void;
}

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

function conflictLabel(conflict: FleetAssignmentConflict): {
  subject: string;
  detail: string;
} {
  if (conflict.resource === "driver") {
    return {
      subject: conflict.driverName,
      detail: `Actualmente asignado a: ${conflict.fleetUnitCode}`,
    };
  }
  if (conflict.resource === "fleet_unit") {
    return {
      subject: `Unidad ${conflict.fleetUnitCode}`,
      detail: `Actualmente asignada a: ${conflict.driverName}`,
    };
  }
  return {
    subject: `Carreta ${conflict.trailerCode ?? "—"}`,
    detail: `Actualmente asignada a: ${conflict.driverName} (Unidad ${conflict.fleetUnitCode})`,
  };
}

export function ReactivateAssignmentModal({
  historicalAssignment,
  driverLabel,
  fleetUnitLabel,
  trailerLabel,
  isMutating,
  onCancel,
  onReactivate,
  onSuccess,
}: ReactivateAssignmentModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);
  const submitLockRef = useRef(false);

  const [conflicts, setConflicts] = useState<FleetAssignmentConflict[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const activeElement = document.activeElement;
    previouslyFocusedElementRef.current =
      activeElement instanceof HTMLElement && activeElement !== document.body
        ? activeElement
        : null;
    closeButtonRef.current?.focus();

    const focusableElements = () => {
      const dialog = dialogRef.current;
      if (!dialog) return [];
      const elements: HTMLElement[] = [];
      dialog.querySelectorAll(FOCUSABLE_SELECTOR).forEach((element) => {
        if (
          element instanceof HTMLElement &&
          element.getClientRects().length > 0
        ) {
          elements.push(element);
        }
      });
      return elements;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!isMutating) onCancel();
        return;
      }
      if (event.key !== "Tab") return;
      const elements = focusableElements();
      const firstElement = elements[0];
      const lastElement = elements[elements.length - 1];
      if (!firstElement || !lastElement) return;
      if (elements.length === 1 || !dialogRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        firstElement.focus();
        return;
      }
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      const previouslyFocusedElement = previouslyFocusedElementRef.current;
      if (previouslyFocusedElement?.isConnected) {
        previouslyFocusedElement.focus();
      }
    };
  }, [isMutating, onCancel]);

  const attemptReactivation = async (finalizeConflicting: boolean) => {
    if (submitLockRef.current || isMutating) return;
    submitLockRef.current = true;
    setError(null);
    try {
      const result = await onReactivate({
        historicalAssignmentId: historicalAssignment.supabaseId,
        finalizeConflicting,
        endReason: finalizeConflicting ? "temporary_replacement" : undefined,
      });
      if (result.status === "ok") {
        onSuccess(result);
        return;
      }
      setConflicts(result.conflicts);
    } catch (caughtError) {
      const message =
        caughtError instanceof Error
          ? caughtError.message
          : "No se pudo reactivar el vínculo.";
      setError(message);
    } finally {
      submitLockRef.current = false;
    }
  };

  const summaryLabel = trailerLabel
    ? `${driverLabel} · ${fleetUnitLabel} · ${trailerLabel}`
    : `${driverLabel} · ${fleetUnitLabel}`;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isMutating) onCancel();
      }}
    >
      <div className="flex min-h-full items-start justify-center sm:items-center">
        <section
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="reactivate-assignment-title"
          className="flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
        >
          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-800 px-4 py-4 sm:px-6">
            <div className="min-w-0">
              <h2
                id="reactivate-assignment-title"
                className="text-lg font-bold text-slate-100"
              >
                Reactivar vínculo
              </h2>
              <p className="mt-1 text-xs text-slate-500">{summaryLabel}</p>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onCancel}
              disabled={isMutating}
              aria-label="Cerrar"
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </header>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
            {conflicts === null ? (
              <p className="text-sm text-slate-300">
                Se creará una nueva asignación activa para {driverLabel} con{" "}
                {fleetUnitLabel}
                {trailerLabel ? ` y ${trailerLabel}` : ""}, con fecha de inicio
                hoy. La asignación histórica no se modificará.
              </p>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-slate-300">
                  No es posible reactivar este vínculo directamente porque
                  existen asignaciones activas relacionadas:
                </p>
                <ul className="space-y-2">
                  {conflicts.map((conflict) => {
                    const { subject, detail } = conflictLabel(conflict);
                    return (
                      <li
                        key={`${conflict.resource}-${conflict.assignmentId}`}
                        className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3"
                      >
                        <p className="text-sm font-bold text-amber-200">{subject}</p>
                        <p className="mt-0.5 text-xs text-amber-300/90">{detail}</p>
                      </li>
                    );
                  })}
                </ul>
                <p className="text-xs text-slate-400">
                  Continuar finalizará automáticamente{" "}
                  {conflicts.length === 1
                    ? "la asignación anterior"
                    : "las asignaciones anteriores"}{" "}
                  listada{conflicts.length === 1 ? "" : "s"} arriba antes de
                  crear el nuevo vínculo.
                </p>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}
          </div>

          <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-800 px-4 py-4 min-[390px]:flex-row min-[390px]:justify-end sm:px-6">
            <button
              type="button"
              onClick={onCancel}
              disabled={isMutating}
              className="min-h-11 rounded-xl px-4 text-sm font-bold text-slate-300 transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void attemptReactivation(conflicts !== null)}
              disabled={isMutating}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#971d75] px-5 text-sm font-bold text-white transition-colors hover:bg-[#801460] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isMutating && (
                <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              {isMutating
                ? "Procesando…"
                : conflicts !== null
                  ? "Finalizar asignaciones actuales y reactivar"
                  : "Reactivar vínculo"}
            </button>
          </footer>
        </section>
      </div>
    </div>,
    document.body,
  );
}
