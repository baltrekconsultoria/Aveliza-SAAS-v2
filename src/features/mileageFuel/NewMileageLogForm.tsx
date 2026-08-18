import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, RefreshCw, X } from "lucide-react";
import type { DriverRouteSummary } from "../../types/driverRoutesCloud";
import type { CreateMileageLogRouteInput, FuelUnit, MileageLogVehicleResolution, TripDirection } from "../../types/mileageFuel";
import { listMyRoutes } from "../routes/driverRoutesRepository";
import { formatRouteDate } from "../routes/routeUiAdapters";
import { createMileageFuelLog, resolveMileageLogVehicle } from "./mileageFuelRepository";
import { MileageFuelRepositoryError, normalizeMileageFuelRepositoryError } from "./mileageFuelRepositorySupport";

interface NewMileageLogFormProps {
  onClose: () => void;
  onCreated: () => void;
}

const INPUT_CLASS =
  "min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]";
const LABEL_CLASS = "text-[10px] font-bold uppercase tracking-wider text-slate-500";

const TRIP_DIRECTION_LABELS: Record<TripDirection, string> = {
  outbound: "Sólo ida",
  return: "Sólo vuelta",
  round_trip: "Ida y vuelta",
};

interface PerRouteState {
  tripDirection: TripDirection;
  odometerStartKm: string;
  odometerEndKm: string;
  fuelQuantity: string;
  fuelUnit: FuelUnit;
}

function emptyPerRouteState(defaultStart: string): PerRouteState {
  return {
    tripDirection: "round_trip",
    odometerStartKm: defaultStart,
    odometerEndKm: "",
    fuelQuantity: "",
    fuelUnit: "liter",
  };
}

function todayIsoDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function parseNumber(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function previewDistance(state: PerRouteState): number | null {
  const start = parseNumber(state.odometerStartKm);
  const end = parseNumber(state.odometerEndKm);
  if (start === null || end === null || end < start) return null;
  return end - start;
}

function previewEfficiency(state: PerRouteState): number | null {
  const distance = previewDistance(state);
  const quantity = parseNumber(state.fuelQuantity);
  if (distance === null || quantity === null || quantity <= 0) return null;
  const liters = state.fuelUnit === "liter" ? quantity : quantity * 3.785411784;
  if (liters <= 0) return null;
  return distance / liters;
}

export function NewMileageLogForm({ onClose, onCreated }: NewMileageLogFormProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [routes, setRoutes] = useState<DriverRouteSummary[]>([]);
  const [isLoadingRoutes, setIsLoadingRoutes] = useState(true);
  const [routesError, setRoutesError] = useState<string | null>(null);

  const [selectedRouteIds, setSelectedRouteIds] = useState<string[]>([]);
  const [logDate, setLogDate] = useState(todayIsoDate());
  const [notes, setNotes] = useState("");
  const [perRoute, setPerRoute] = useState<Record<string, PerRouteState>>({});

  const [vehicle, setVehicle] = useState<MileageLogVehicleResolution | null>(null);
  const [isResolvingVehicle, setIsResolvingVehicle] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [selectedFuelTypeId, setSelectedFuelTypeId] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    listMyRoutes()
      .then((items) => {
        if (!cancelled) setRoutes(items);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setRoutesError(
            error instanceof MileageFuelRepositoryError
              ? error.message
              : normalizeMileageFuelRepositoryError(error).message,
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingRoutes(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Resolve vehicle + compatible fuel types whenever the selection changes.
  useEffect(() => {
    if (selectedRouteIds.length === 0) {
      setVehicle(null);
      setResolveError(null);
      setSelectedFuelTypeId("");
      return;
    }
    let cancelled = false;
    setIsResolvingVehicle(true);
    setResolveError(null);
    resolveMileageLogVehicle(selectedRouteIds)
      .then((resolution) => {
        if (cancelled) return;
        setVehicle(resolution);
        setSelectedFuelTypeId(resolution.fuelTypes.length === 1 ? resolution.fuelTypes[0].id : "");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setVehicle(null);
        setResolveError(
          error instanceof MileageFuelRepositoryError
            ? error.message
            : normalizeMileageFuelRepositoryError(error).message,
        );
      })
      .finally(() => {
        if (!cancelled) setIsResolvingVehicle(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedRouteIds]);

  const toggleRoute = (routeId: string) => {
    setSelectedRouteIds((current) => {
      if (current.includes(routeId)) {
        setPerRoute((currentPerRoute) => {
          const next = { ...currentPerRoute };
          delete next[routeId];
          return next;
        });
        return current.filter((id) => id !== routeId);
      }
      setPerRoute((currentPerRoute) => {
        if (currentPerRoute[routeId]) return currentPerRoute;
        const previousRouteId = current[current.length - 1];
        const suggestedStart = previousRouteId ? currentPerRoute[previousRouteId]?.odometerEndKm ?? "" : "";
        return { ...currentPerRoute, [routeId]: emptyPerRouteState(suggestedStart) };
      });
      return [...current, routeId];
    });
  };

  const updatePerRoute = (routeId: string, patch: Partial<PerRouteState>) => {
    setPerRoute((current) => ({ ...current, [routeId]: { ...current[routeId], ...patch } }));
  };

  const canSubmit =
    selectedRouteIds.length > 0 &&
    vehicle !== null &&
    vehicle.fuelTypes.length > 0 &&
    selectedFuelTypeId !== "" &&
    logDate !== "" &&
    selectedRouteIds.every((routeId) => {
      const state = perRoute[routeId];
      if (!state) return false;
      const start = parseNumber(state.odometerStartKm);
      const end = parseNumber(state.odometerEndKm);
      const quantity = parseNumber(state.fuelQuantity);
      return start !== null && start >= 0 && end !== null && end >= start && quantity !== null && quantity > 0;
    });

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitError(null);
    setIsSubmitting(true);
    try {
      const routesInput: CreateMileageLogRouteInput[] = selectedRouteIds.map((routeId) => {
        const state = perRoute[routeId];
        return {
          routeId,
          tripDirection: state.tripDirection,
          odometerStartKm: parseNumber(state.odometerStartKm) ?? 0,
          odometerEndKm: parseNumber(state.odometerEndKm) ?? 0,
          fuelQuantity: parseNumber(state.fuelQuantity) ?? 0,
          fuelUnit: state.fuelUnit,
        };
      });
      await createMileageFuelLog({
        logDate,
        fuelTypeId: selectedFuelTypeId,
        notes: notes.trim() || null,
        routes: routesInput,
      });
      onCreated();
    } catch (error) {
      const normalized =
        error instanceof MileageFuelRepositoryError ? error : normalizeMileageFuelRepositoryError(error);
      setSubmitError(normalized.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedRoutes = useMemo(
    () => selectedRouteIds.map((id) => routes.find((route) => route.supabaseId === id)).filter((r): r is DriverRouteSummary => Boolean(r)),
    [selectedRouteIds, routes],
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex min-h-full items-start justify-center sm:items-center">
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-mileage-log-title"
          className="flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
        >
          <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-800 px-4 py-4 sm:px-6">
            <h2 id="new-mileage-log-title" className="text-lg font-bold text-slate-100">
              Nuevo registro de kilometraje
            </h2>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </header>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
            <label className="block">
              <span className={LABEL_CLASS}>Fecha</span>
              <input
                type="date"
                value={logDate}
                max={todayIsoDate()}
                onChange={(event) => setLogDate(event.target.value)}
                className={`mt-1 ${INPUT_CLASS}`}
              />
            </label>

            <div>
              <span className={LABEL_CLASS}>Rutas</span>
              {isLoadingRoutes ? (
                <p className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Cargando tus rutas…
                </p>
              ) : routesError ? (
                <p className="mt-2 text-xs font-semibold text-red-300">{routesError}</p>
              ) : routes.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">No tienes rutas registradas todavía.</p>
              ) : (
                <div className="mt-2 max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/50 p-2">
                  {routes.map((route) => (
                    <label
                      key={route.supabaseId}
                      className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-slate-800/60"
                    >
                      <input
                        type="checkbox"
                        checked={selectedRouteIds.includes(route.supabaseId)}
                        onChange={() => toggleRoute(route.supabaseId)}
                        className="h-4 w-4 shrink-0 rounded border-slate-600 text-[#971d75] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                      />
                      <span className="min-w-0 flex-1 text-xs">
                        <span className="font-mono font-bold text-[#d455a9]">{route.code}</span>
                        {" · "}
                        <span className="text-slate-300">{route.origin} → {route.destination}</span>
                        <span className="ml-1 text-slate-500">({formatRouteDate(route.routeDate)})</span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {selectedRouteIds.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
                {isResolvingVehicle ? (
                  <p className="flex items-center gap-2 text-xs text-slate-500">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Resolviendo vehículo…
                  </p>
                ) : resolveError ? (
                  <p role="alert" className="flex items-start gap-2 text-xs font-semibold text-red-300">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    {resolveError}
                  </p>
                ) : vehicle ? (
                  <>
                    <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                      <div>
                        <dt className="text-slate-500">Unidad</dt>
                        <dd className="mt-0.5 font-semibold text-slate-200">{vehicle.fleetUnitPlate}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Tipo</dt>
                        <dd className="mt-0.5 font-semibold text-slate-200">
                          {vehicle.vehicleType === "tractor" ? "Tracto" : "Camión"}
                        </dd>
                      </div>
                      {vehicle.lastOdometerKm !== null && (
                        <div>
                          <dt className="text-slate-500">Último odómetro</dt>
                          <dd className="mt-0.5 font-semibold text-slate-200">
                            {vehicle.lastOdometerKm.toLocaleString("es-PE")} km
                          </dd>
                        </div>
                      )}
                    </dl>
                    {vehicle.fuelTypes.length === 0 ? (
                      <p role="alert" className="mt-3 flex items-start gap-2 text-xs font-semibold text-amber-300">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        Esta unidad no tiene un tipo de combustible configurado. Solicite al administrador
                        actualizar la unidad.
                      </p>
                    ) : vehicle.fuelTypes.length === 1 ? (
                      <p className="mt-3 text-xs text-slate-400">
                        Combustible: <span className="font-semibold text-slate-200">{vehicle.fuelTypes[0].name}</span>
                      </p>
                    ) : (
                      <label className="mt-3 block">
                        <span className={LABEL_CLASS}>Combustible</span>
                        <select
                          value={selectedFuelTypeId}
                          onChange={(event) => setSelectedFuelTypeId(event.target.value)}
                          className={`mt-1 ${INPUT_CLASS}`}
                        >
                          <option value="">Seleccionar combustible</option>
                          {vehicle.fuelTypes.map((option) => (
                            <option key={option.id} value={option.id}>
                              {option.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </>
                ) : null}
              </div>
            )}

            {selectedRoutes.map((route) => {
              const state = perRoute[route.supabaseId] ?? emptyPerRouteState("");
              const distance = previewDistance(state);
              const efficiency = previewEfficiency(state);
              return (
                <div key={route.supabaseId} className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
                  <p className="font-mono text-xs font-bold text-[#d455a9]">{route.code}</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {route.origin} → {route.destination}
                  </p>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label>
                      <span className={LABEL_CLASS}>Tipo de recorrido</span>
                      <select
                        value={state.tripDirection}
                        onChange={(event) =>
                          updatePerRoute(route.supabaseId, { tripDirection: event.target.value as TripDirection })
                        }
                        className={`mt-1 ${INPUT_CLASS}`}
                      >
                        {(Object.keys(TRIP_DIRECTION_LABELS) as TripDirection[]).map((direction) => (
                          <option key={direction} value={direction}>
                            {TRIP_DIRECTION_LABELS[direction]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div />
                    <label>
                      <span className={LABEL_CLASS}>Odómetro inicial</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step={0.1}
                        value={state.odometerStartKm}
                        onChange={(event) => updatePerRoute(route.supabaseId, { odometerStartKm: event.target.value })}
                        className={`mt-1 ${INPUT_CLASS}`}
                      />
                    </label>
                    <label>
                      <span className={LABEL_CLASS}>Odómetro final</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step={0.1}
                        value={state.odometerEndKm}
                        onChange={(event) => updatePerRoute(route.supabaseId, { odometerEndKm: event.target.value })}
                        className={`mt-1 ${INPUT_CLASS}`}
                      />
                    </label>
                    <label>
                      <span className={LABEL_CLASS}>Consumo</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step={0.01}
                        value={state.fuelQuantity}
                        onChange={(event) => updatePerRoute(route.supabaseId, { fuelQuantity: event.target.value })}
                        className={`mt-1 ${INPUT_CLASS}`}
                      />
                    </label>
                    <label>
                      <span className={LABEL_CLASS}>Unidad</span>
                      <select
                        value={state.fuelUnit}
                        onChange={(event) => updatePerRoute(route.supabaseId, { fuelUnit: event.target.value as FuelUnit })}
                        className={`mt-1 ${INPUT_CLASS}`}
                      >
                        <option value="liter">Litros</option>
                        <option value="gallon">Galones</option>
                      </select>
                    </label>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-4 text-xs">
                    <p className="text-slate-400">
                      Recorrido: <span className="font-semibold text-slate-200">{distance !== null ? `${distance.toFixed(1)} km` : "—"}</span>
                    </p>
                    <p className="text-slate-400">
                      Rendimiento: <span className="font-semibold text-slate-200">{efficiency !== null ? `${efficiency.toFixed(2)} km/L` : "—"}</span>
                    </p>
                  </div>
                </div>
              );
            })}

            <label className="block">
              <span className={LABEL_CLASS}>Notas (opcional)</span>
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={1000}
                rows={2}
                className={`mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]`}
              />
            </label>

            {submitError && (
              <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300">
                {submitError}
              </p>
            )}
          </div>

          <div className="shrink-0 border-t border-slate-800 px-4 py-4 sm:px-6">
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={!canSubmit || isSubmitting}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#971d75] px-4 text-sm font-bold text-white transition-colors hover:bg-[#801862] disabled:cursor-wait disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            >
              {isSubmitting && <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Guardar registro
            </button>
          </div>
        </section>
      </div>
    </div>,
    document.body,
  );
}
