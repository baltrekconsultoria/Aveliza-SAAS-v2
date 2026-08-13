import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RefreshCw, X } from "lucide-react";
import type { CarrierMaster } from "../../types/carriers";
import type {
  CreateDriverFleetAssignmentInput,
  DriverMaster,
  FleetUnitMaster,
  TrailerMaster,
} from "../../types/fleetCloud";

interface NewFleetAssignmentModalProps {
  drivers: DriverMaster[];
  carriers: CarrierMaster[];
  fleetUnits: FleetUnitMaster[];
  trailers: TrailerMaster[];
  activeDriverIds: ReadonlySet<string>;
  activeFleetUnitIds: ReadonlySet<string>;
  activeTrailerIds: ReadonlySet<string>;
  isSaving: boolean;
  submitError: string | null;
  onCancel: () => void;
  onSubmit: (input: CreateDriverFleetAssignmentInput) => Promise<void>;
}

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

const INPUT_CLASS =
  "min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40 disabled:cursor-not-allowed disabled:opacity-60";
const LABEL_CLASS =
  "block text-xs font-bold uppercase tracking-wider text-slate-300";

function todayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function NewFleetAssignmentModal({
  drivers,
  carriers,
  fleetUnits,
  trailers,
  activeDriverIds,
  activeFleetUnitIds,
  activeTrailerIds,
  isSaving,
  submitError,
  onCancel,
  onSubmit,
}: NewFleetAssignmentModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);
  const submitLockRef = useRef(false);

  const [driverId, setDriverId] = useState("");
  const [carrierId, setCarrierId] = useState("");
  const [fleetUnitId, setFleetUnitId] = useState("");
  const [trailerId, setTrailerId] = useState("");
  const [startDate, setStartDate] = useState(todayIsoDate);
  const [observations, setObservations] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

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
        if (!isSaving) onCancel();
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
  }, [isSaving, onCancel]);

  const availableCarriers = useMemo(
    () => carriers.filter((carrier) => carrier.activo),
    [carriers],
  );
  const availableDrivers = useMemo(
    () =>
      drivers.filter(
        (driver) =>
          driver.estado === "active" &&
          !activeDriverIds.has(driver.supabaseId) &&
          (!carrierId || driver.carrierId === carrierId || driver.carrierId === null),
      ),
    [activeDriverIds, carrierId, drivers],
  );
  const availableFleetUnits = useMemo(
    () =>
      fleetUnits.filter(
        (unit) =>
          unit.estado === "active" &&
          !activeFleetUnitIds.has(unit.supabaseId) &&
          (!carrierId || unit.carrierId === carrierId || unit.carrierId === null),
      ),
    [activeFleetUnitIds, carrierId, fleetUnits],
  );
  const availableTrailers = useMemo(
    () =>
      trailers.filter(
        (trailer) =>
          trailer.estado === "active" &&
          !activeTrailerIds.has(trailer.supabaseId) &&
          (!carrierId || trailer.carrierId === carrierId || trailer.carrierId === null),
      ),
    [activeTrailerIds, carrierId, trailers],
  );

  const selectDriver = (value: string) => {
    setDriverId(value);
    if (!value) return;
    const driver = drivers.find((candidate) => candidate.supabaseId === value);
    if (driver?.carrierId && !carrierId) {
      setCarrierId(driver.carrierId);
    }
  };

  const canSubmit =
    Boolean(driverId) &&
    Boolean(carrierId) &&
    Boolean(fleetUnitId) &&
    Boolean(startDate) &&
    !isSaving;

  const handleSubmit = async () => {
    if (submitLockRef.current || !canSubmit) return;
    submitLockRef.current = true;
    setLocalError(null);
    try {
      await onSubmit({
        driverId,
        carrierId,
        fleetUnitId,
        trailerId: trailerId || null,
        startDate,
        observations: observations.trim() || null,
      });
    } catch {
      // submitError (from the parent) already reflects the failure.
    } finally {
      submitLockRef.current = false;
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSaving) onCancel();
      }}
    >
      <div className="flex min-h-full items-start justify-center sm:items-center">
        <section
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-fleet-assignment-title"
          className="flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
        >
          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-800 px-4 py-4 sm:px-6">
            <div className="min-w-0">
              <h2
                id="new-fleet-assignment-title"
                className="text-lg font-bold text-slate-100"
              >
                Nueva asignación
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Relacione Chofer, Transportista, Unidad y Carreta.
              </p>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onCancel}
              disabled={isSaving}
              aria-label="Cerrar"
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </header>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
            <div>
              <label htmlFor="assignment-carrier" className={LABEL_CLASS}>
                Transportista
              </label>
              <select
                id="assignment-carrier"
                value={carrierId}
                disabled={isSaving}
                onChange={(event) => setCarrierId(event.target.value)}
                className={`mt-1.5 ${INPUT_CLASS}`}
              >
                <option value="">Seleccionar transportista</option>
                {availableCarriers.map((carrier) => (
                  <option key={carrier.supabaseId} value={carrier.supabaseId}>
                    {carrier.id_transportista} · {carrier.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="assignment-driver" className={LABEL_CLASS}>
                Chofer
              </label>
              <select
                id="assignment-driver"
                value={driverId}
                disabled={isSaving}
                onChange={(event) => selectDriver(event.target.value)}
                className={`mt-1.5 ${INPUT_CLASS}`}
              >
                <option value="">Seleccionar chofer</option>
                {availableDrivers.map((driver) => (
                  <option key={driver.supabaseId} value={driver.supabaseId}>
                    {driver.nombreCompleto} ({driver.codigo})
                  </option>
                ))}
              </select>
              {availableDrivers.length === 0 && (
                <p className="mt-1 text-xs text-slate-500">
                  No hay choferes activos disponibles para este transportista.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="assignment-fleet-unit" className={LABEL_CLASS}>
                Camión / Unidad
              </label>
              <select
                id="assignment-fleet-unit"
                value={fleetUnitId}
                disabled={isSaving}
                onChange={(event) => setFleetUnitId(event.target.value)}
                className={`mt-1.5 ${INPUT_CLASS}`}
              >
                <option value="">Seleccionar unidad</option>
                {availableFleetUnits.map((unit) => (
                  <option key={unit.supabaseId} value={unit.supabaseId}>
                    {unit.placa} ({unit.codigo})
                  </option>
                ))}
              </select>
              {availableFleetUnits.length === 0 && (
                <p className="mt-1 text-xs text-slate-500">
                  No hay unidades activas disponibles para este transportista.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="assignment-trailer" className={LABEL_CLASS}>
                Carreta / Trailer (opcional)
              </label>
              <select
                id="assignment-trailer"
                value={trailerId}
                disabled={isSaving}
                onChange={(event) => setTrailerId(event.target.value)}
                className={`mt-1.5 ${INPUT_CLASS}`}
              >
                <option value="">Sin carreta</option>
                {availableTrailers.map((trailer) => (
                  <option key={trailer.supabaseId} value={trailer.supabaseId}>
                    {trailer.placa ?? trailer.codigo}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="assignment-start-date" className={LABEL_CLASS}>
                Fecha inicio
              </label>
              <input
                id="assignment-start-date"
                type="date"
                value={startDate}
                disabled={isSaving}
                onChange={(event) => setStartDate(event.target.value)}
                className={`mt-1.5 ${INPUT_CLASS}`}
              />
            </div>

            <div>
              <label htmlFor="assignment-observations" className={LABEL_CLASS}>
                Observaciones (opcional)
              </label>
              <textarea
                id="assignment-observations"
                value={observations}
                disabled={isSaving}
                rows={3}
                onChange={(event) => setObservations(event.target.value)}
                className="mt-1.5 w-full resize-y rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-[#971d75] focus:outline-none focus:ring-2 focus:ring-[#971d75]/40 disabled:cursor-not-allowed disabled:opacity-60"
              />
            </div>

            {(submitError || localError) && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300"
              >
                {submitError ?? localError}
              </div>
            )}
          </div>

          <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-800 px-4 py-4 min-[390px]:flex-row min-[390px]:justify-end sm:px-6">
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
              onClick={() => void handleSubmit()}
              disabled={!canSubmit}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#971d75] px-5 text-sm font-bold text-white transition-colors hover:bg-[#801460] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e772bb] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSaving && (
                <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              {isSaving ? "Guardando…" : "Crear asignación"}
            </button>
          </footer>
        </section>
      </div>
    </div>,
    document.body,
  );
}
