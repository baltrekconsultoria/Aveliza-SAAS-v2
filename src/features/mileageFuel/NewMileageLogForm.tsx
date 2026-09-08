import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Camera, RefreshCw, X } from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import type { FuelUnit, MileageLogVehicleOption, TripDirection } from "../../types/mileageFuel";
import { useMyRoutes } from "../routes/useMyRoutes";
import { createMileageFuelLog, getMileageLogVehicleOptions } from "./mileageFuelRepository";
import {
  isAllowedMileageFuelEvidenceFile,
  MILEAGE_FUEL_EVIDENCE_MAX_BYTES,
  uploadMileageFuelEvidence,
} from "./mileageFuelMediaRepository";
import { MileageFuelRepositoryError, normalizeMileageFuelRepositoryError } from "./mileageFuelRepositorySupport";

export interface NewMileageLogCreatedResult {
  evidenceWarnings: string[];
}

interface NewMileageLogFormProps {
  onClose: () => void;
  onCreated: (result: NewMileageLogCreatedResult) => void;
}

const INPUT_CLASS =
  "min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]";
const LABEL_CLASS = "text-[10px] font-bold uppercase tracking-wider text-slate-500";

const TRIP_DIRECTION_LABELS: Record<TripDirection, string> = {
  outbound: "Sólo ida",
  return: "Sólo vuelta",
  round_trip: "Ida y vuelta",
};

function parseNumber(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function validateEvidenceFile(file: File): string | null {
  if (isAllowedMileageFuelEvidenceFile(file)) return null;
  if (file.size > MILEAGE_FUEL_EVIDENCE_MAX_BYTES) {
    return "La imagen supera el tamaño máximo permitido (10 MB).";
  }
  return "Formato no permitido. Usa JPEG, PNG o WEBP.";
}

interface EvidenceUploadFieldProps {
  title: string;
  description: string;
  file: File | null;
  previewUrl: string | null;
  error: string | null;
  inputRef: RefObject<HTMLInputElement | null>;
  onChange: (file: File | null) => void;
}

function EvidenceUploadField({ title, description, file, previewUrl, error, inputRef, onChange }: EvidenceUploadFieldProps) {
  return (
    <div>
      <span className={LABEL_CLASS}>{title}</span>
      <p className="mt-1 text-[11px] text-slate-500">{description}</p>
      <div className="mt-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(event) => onChange(event.target.files?.[0] ?? null)}
          className="hidden"
        />
        {!file ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            aria-label={`${title}: tomar o seleccionar foto`}
            className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/40 hover:text-[#e17cbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            Tomar / seleccionar foto
          </button>
        ) : (
          <div className="flex items-center gap-3">
            {previewUrl && (
              <img
                src={previewUrl}
                alt={`Vista previa: ${title}`}
                className="h-20 w-20 rounded-xl border border-slate-800 object-cover"
              />
            )}
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="text-xs font-bold text-[#e17cbd] hover:underline"
              >
                Cambiar imagen
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  if (inputRef.current) inputRef.current.value = "";
                }}
                className="text-xs font-bold text-red-400 hover:underline"
              >
                Quitar imagen
              </button>
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="mt-1.5 text-xs font-semibold text-red-300">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

export function NewMileageLogForm({ onClose, onCreated }: NewMileageLogFormProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const odometerFileInputRef = useRef<HTMLInputElement>(null);
  const fuelReceiptFileInputRef = useRef<HTMLInputElement>(null);

  const [vehicles, setVehicles] = useState<MileageLogVehicleOption[]>([]);
  const [isLoadingVehicles, setIsLoadingVehicles] = useState(true);
  const [vehiclesError, setVehiclesError] = useState<string | null>(null);
  const [selectedFleetUnitId, setSelectedFleetUnitId] = useState("");
  const [selectedFuelTypeId, setSelectedFuelTypeId] = useState("");

  const [odometerKm, setOdometerKm] = useState("");
  const [fuelQuantity, setFuelQuantity] = useState("");
  const [fuelUnit, setFuelUnit] = useState<FuelUnit>("gallon");
  const [tripDirection, setTripDirection] = useState<TripDirection | "">("");
  const [notes, setNotes] = useState("");

  const myRoutesHook = useMyRoutes(true);
  const routes = myRoutesHook.items;
  const isLoadingRoutes = myRoutesHook.isLoading;
  const [selectedRouteIds, setSelectedRouteIds] = useState<string[]>([]);

  const [odometerEvidenceFile, setOdometerEvidenceFile] = useState<File | null>(null);
  const [odometerEvidencePreviewUrl, setOdometerEvidencePreviewUrl] = useState<string | null>(null);
  const [odometerEvidenceError, setOdometerEvidenceError] = useState<string | null>(null);

  const [fuelReceiptEvidenceFile, setFuelReceiptEvidenceFile] = useState<File | null>(null);
  const [fuelReceiptEvidencePreviewUrl, setFuelReceiptEvidencePreviewUrl] = useState<string | null>(null);
  const [fuelReceiptEvidenceError, setFuelReceiptEvidenceError] = useState<string | null>(null);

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
    getMileageLogVehicleOptions()
      .then((items) => {
        if (cancelled) return;
        setVehicles(items);
        if (items.length === 1) setSelectedFleetUnitId(items[0].fleetUnitId);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setVehiclesError(
            error instanceof MileageFuelRepositoryError
              ? error.message
              : normalizeMileageFuelRepositoryError(error).message,
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingVehicles(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedVehicle = useMemo(
    () => vehicles.find((vehicle) => vehicle.fleetUnitId === selectedFleetUnitId) ?? null,
    [vehicles, selectedFleetUnitId],
  );

  useEffect(() => {
    if (!selectedVehicle) {
      setSelectedFuelTypeId("");
      return;
    }
    setSelectedFuelTypeId(selectedVehicle.fuelTypes.length === 1 ? selectedVehicle.fuelTypes[0].id : "");
  }, [selectedVehicle]);

  useEffect(() => {
    if (!odometerEvidenceFile) {
      setOdometerEvidencePreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(odometerEvidenceFile);
    setOdometerEvidencePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [odometerEvidenceFile]);

  useEffect(() => {
    if (!fuelReceiptEvidenceFile) {
      setFuelReceiptEvidencePreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(fuelReceiptEvidenceFile);
    setFuelReceiptEvidencePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [fuelReceiptEvidenceFile]);

  const handleOdometerEvidenceChange = (selected: File | null) => {
    setOdometerEvidenceError(null);
    if (!selected) {
      setOdometerEvidenceFile(null);
      return;
    }
    const error = validateEvidenceFile(selected);
    if (error) {
      setOdometerEvidenceFile(null);
      setOdometerEvidenceError(error);
      return;
    }
    setOdometerEvidenceFile(selected);
  };

  const handleFuelReceiptEvidenceChange = (selected: File | null) => {
    setFuelReceiptEvidenceError(null);
    if (!selected) {
      setFuelReceiptEvidenceFile(null);
      return;
    }
    const error = validateEvidenceFile(selected);
    if (error) {
      setFuelReceiptEvidenceFile(null);
      setFuelReceiptEvidenceError(error);
      return;
    }
    setFuelReceiptEvidenceFile(selected);
  };

  const toggleRoute = (routeId: string) => {
    setSelectedRouteIds((current) =>
      current.includes(routeId) ? current.filter((id) => id !== routeId) : [...current, routeId],
    );
  };

  const parsedOdometer = parseNumber(odometerKm);
  const parsedFuelQuantity = parseNumber(fuelQuantity);
  const previewDistance =
    selectedVehicle?.lastOdometerKm != null && parsedOdometer !== null && parsedOdometer >= selectedVehicle.lastOdometerKm
      ? parsedOdometer - selectedVehicle.lastOdometerKm
      : null;
  const isBaseline = selectedVehicle != null && selectedVehicle.lastOdometerKm === null;
  const previewEfficiency = (() => {
    if (previewDistance === null || parsedFuelQuantity === null || parsedFuelQuantity <= 0) return null;
    const liters = fuelUnit === "liter" ? parsedFuelQuantity : parsedFuelQuantity * 3.785411784;
    if (liters <= 0) return null;
    return previewDistance / liters;
  })();

  const canSubmit =
    selectedVehicle !== null &&
    selectedVehicle.fuelTypes.length > 0 &&
    selectedFuelTypeId !== "" &&
    parsedOdometer !== null &&
    parsedOdometer >= 0 &&
    parsedFuelQuantity !== null &&
    parsedFuelQuantity > 0 &&
    odometerEvidenceFile !== null &&
    fuelReceiptEvidenceFile !== null;

  const handleSubmit = async () => {
    if (
      !canSubmit ||
      !selectedVehicle ||
      parsedOdometer === null ||
      parsedFuelQuantity === null ||
      !odometerEvidenceFile ||
      !fuelReceiptEvidenceFile
    ) {
      return;
    }
    setSubmitError(null);
    setIsSubmitting(true);

    let result: Awaited<ReturnType<typeof createMileageFuelLog>>;
    try {
      result = await createMileageFuelLog({
        fleetUnitId: selectedVehicle.fleetUnitId,
        odometerKm: parsedOdometer,
        fuelTypeId: selectedFuelTypeId,
        fuelQuantity: parsedFuelQuantity,
        fuelUnit,
        tripDirection: tripDirection || null,
        routeIds: selectedRouteIds,
        notes: notes.trim() || null,
      });
    } catch (error) {
      const normalized = error instanceof MileageFuelRepositoryError ? error : normalizeMileageFuelRepositoryError(error);
      setSubmitError(normalized.message);
      setIsSubmitting(false);
      return;
    }

    // The log row already exists at this point (create-first). Evidence
    // upload failures below are collected as warnings and must never be
    // presented as a CREATE failure — the record was already saved.
    const evidenceWarnings: string[] = [];

    try {
      await uploadMileageFuelEvidence(result.id, "odometer", odometerEvidenceFile);
    } catch (error) {
      const normalized = error instanceof MileageFuelRepositoryError ? error : normalizeMileageFuelRepositoryError(error);
      evidenceWarnings.push(`No fue posible subir la evidencia del odómetro: ${normalized.message}`);
    }

    try {
      await uploadMileageFuelEvidence(result.id, "fuel_receipt", fuelReceiptEvidenceFile);
    } catch (error) {
      const normalized = error instanceof MileageFuelRepositoryError ? error : normalizeMileageFuelRepositoryError(error);
      evidenceWarnings.push(`No fue posible subir la boleta de galonaje: ${normalized.message}`);
    }

    setIsSubmitting(false);
    onCreated({ evidenceWarnings });
  };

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
            <div className="text-sm text-slate-300">
              Fecha: <span className="font-semibold text-slate-100">{new Date().toLocaleDateString("es-PE")}</span>
            </div>

            <div>
              <span className={LABEL_CLASS}>Vehículo</span>
              {isLoadingVehicles ? (
                <p className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Cargando tu unidad asignada…
                </p>
              ) : vehiclesError ? (
                <p role="alert" className="mt-2 text-xs font-semibold text-red-300">
                  {vehiclesError}
                </p>
              ) : vehicles.length === 0 ? (
                <p role="alert" className="mt-2 flex items-start gap-2 text-xs font-semibold text-amber-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  No tienes una unidad asignada actualmente. Contacte a un administrador.
                </p>
              ) : vehicles.length === 1 ? (
                <p className="mt-1 text-sm font-semibold text-slate-200">
                  {vehicles[0].fleetUnitPlate} · {vehicles[0].fleetUnitCode}
                </p>
              ) : (
                <SearchableSelect
                  value={selectedFleetUnitId}
                  onChange={setSelectedFleetUnitId}
                  placeholder="Seleccionar unidad"
                  options={vehicles.map((vehicle) => ({
                    value: vehicle.fleetUnitId,
                    label: `${vehicle.fleetUnitPlate} · ${vehicle.fleetUnitCode}`,
                    searchText: vehicle.fleetUnitCode,
                  }))}
                  className={`mt-1 ${INPUT_CLASS}`}
                />
              )}
            </div>

            {selectedVehicle && (
              <>
                {selectedVehicle.fuelTypes.length === 0 ? (
                  <p role="alert" className="flex items-start gap-2 text-xs font-semibold text-amber-300">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    Esta unidad no tiene un tipo de combustible configurado. Solicite al administrador actualizar
                    la unidad.
                  </p>
                ) : selectedVehicle.fuelTypes.length === 1 ? (
                  <p className="text-xs text-slate-400">
                    Combustible: <span className="font-semibold text-slate-200">{selectedVehicle.fuelTypes[0].name}</span>
                  </p>
                ) : (
                  <label className="block">
                    <span className={LABEL_CLASS}>Combustible</span>
                    <select
                      value={selectedFuelTypeId}
                      onChange={(event) => setSelectedFuelTypeId(event.target.value)}
                      className={`mt-1 ${INPUT_CLASS}`}
                    >
                      <option value="">Seleccionar combustible</option>
                      {selectedVehicle.fuelTypes.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div>
                  <span className={LABEL_CLASS}>Último odómetro registrado</span>
                  <p className="mt-1 text-sm font-semibold text-slate-200">
                    {selectedVehicle.lastOdometerKm !== null
                      ? `${selectedVehicle.lastOdometerKm.toLocaleString("es-PE")} km`
                      : "Sin registros previos"}
                  </p>
                </div>

                <label className="block">
                  <span className={LABEL_CLASS}>Odómetro actual</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={0.1}
                    value={odometerKm}
                    onChange={(event) => setOdometerKm(event.target.value)}
                    className={`mt-1 ${INPUT_CLASS}`}
                  />
                </label>

                {isBaseline ? (
                  <p className="rounded-lg border border-slate-700 bg-slate-950/50 px-3 py-2 text-xs text-slate-400">
                    Esta será la lectura inicial de referencia para esta unidad.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-4 text-xs">
                    <p className="text-slate-400">
                      Recorrido calculado:{" "}
                      <span className="font-semibold text-slate-200">
                        {previewDistance !== null ? `${previewDistance.toFixed(1)} km` : "—"}
                      </span>
                    </p>
                  </div>
                )}

                <label className="block">
                  <span className={LABEL_CLASS}>Tipo de recorrido (opcional)</span>
                  <select
                    value={tripDirection}
                    onChange={(event) => setTripDirection(event.target.value as TripDirection | "")}
                    className={`mt-1 ${INPUT_CLASS}`}
                  >
                    <option value="">Sin especificar</option>
                    {(Object.keys(TRIP_DIRECTION_LABELS) as TripDirection[]).map((direction) => (
                      <option key={direction} value={direction}>
                        {TRIP_DIRECTION_LABELS[direction]}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label>
                    <span className={LABEL_CLASS}>Consumo</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step={0.01}
                      value={fuelQuantity}
                      onChange={(event) => setFuelQuantity(event.target.value)}
                      className={`mt-1 ${INPUT_CLASS}`}
                    />
                  </label>
                  <label>
                    <span className={LABEL_CLASS}>Unidad</span>
                    <select
                      value={fuelUnit}
                      onChange={(event) => setFuelUnit(event.target.value as FuelUnit)}
                      className={`mt-1 ${INPUT_CLASS}`}
                    >
                      <option value="gallon">Galones</option>
                      <option value="liter">Litros</option>
                    </select>
                  </label>
                </div>

                {!isBaseline && (
                  <p className="text-xs text-slate-400">
                    Rendimiento estimado:{" "}
                    <span className="font-semibold text-slate-200">
                      {previewEfficiency !== null ? `${previewEfficiency.toFixed(2)} km/L` : "—"}
                    </span>
                  </p>
                )}

                <div>
                  <span className={LABEL_CLASS}>Rutas relacionadas (opcional)</span>
                  <p className="mt-1 text-[11px] text-slate-500">Puede dejar este campo vacío.</p>
                  {isLoadingRoutes ? (
                    <p className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Cargando tus rutas…
                    </p>
                  ) : routes.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">No tienes rutas registradas todavía.</p>
                  ) : (
                    <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/50 p-2">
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
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                <EvidenceUploadField
                  title="Evidencia del odómetro"
                  description="Fotografía clara de la lectura actual del odómetro."
                  file={odometerEvidenceFile}
                  previewUrl={odometerEvidencePreviewUrl}
                  error={odometerEvidenceError}
                  inputRef={odometerFileInputRef}
                  onChange={handleOdometerEvidenceChange}
                />

                <EvidenceUploadField
                  title="Boleta de galonaje"
                  description="Fotografía clara de la boleta o comprobante del abastecimiento."
                  file={fuelReceiptEvidenceFile}
                  previewUrl={fuelReceiptEvidencePreviewUrl}
                  error={fuelReceiptEvidenceError}
                  inputRef={fuelReceiptFileInputRef}
                  onChange={handleFuelReceiptEvidenceChange}
                />

                <label className="block">
                  <span className={LABEL_CLASS}>Notas (opcional)</span>
                  <textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    maxLength={1000}
                    rows={2}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                  />
                </label>
              </>
            )}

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
