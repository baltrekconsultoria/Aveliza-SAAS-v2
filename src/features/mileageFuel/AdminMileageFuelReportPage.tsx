import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, Camera, Download, Fuel, Gauge, RefreshCw, Route as RouteIcon, X } from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import type { MileageFuelReportDetailRow, MonthlyMileageFuelReport } from "../../types/mileageFuel";
import type { DriverMaster, FleetUnitMaster } from "../../types/fleetCloud";
import { listDrivers } from "../drivers/driversRepository";
import { listFleetUnits } from "../fleetUnits/fleetUnitsRepository";
import { PhotoLightbox } from "../../components/PhotoLightbox";
import { resolveMileageFuelEvidenceAccessUrl, resolveOdometerPhotoSignedUrl } from "./mileageFuelMediaRepository";
import { getMonthlyMileageFuelReport } from "./mileageFuelRepository";
import { MileageFuelRepositoryError, normalizeMileageFuelRepositoryError } from "./mileageFuelRepositorySupport";
import { buildMileageFuelReportCsv, mileageFuelReportCsvFilename } from "./mileageFuelReportCsv";
import type { AppRole } from "../../types";

const INPUT_CLASS =
  "min-h-11 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]";
const MONTH_LABELS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

function currentYear(): number {
  return new Date().getFullYear();
}

function formatKm(value: number): string {
  return `${value.toLocaleString("es-PE", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} km`;
}

function formatLiters(value: number): string {
  return `${value.toLocaleString("es-PE", { maximumFractionDigits: 2, minimumFractionDigits: 2 })} L`;
}

function formatEfficiency(value: number | null): string {
  if (value === null) return "—";
  return `${value.toFixed(2)} km/L`;
}

function formatOriginalFuel(quantity: number, unit: "liter" | "gallon"): string {
  return unit === "gallon" ? `${quantity.toFixed(2)} gal` : `${quantity.toFixed(2)} L`;
}

const TRIP_DIRECTION_LABELS: Record<string, string> = {
  outbound: "Sólo ida",
  return: "Sólo vuelta",
  round_trip: "Ida y vuelta",
};

// Generic on-demand evidence viewer: resolves an access URL only when "Ver"
// is pressed (never eagerly for the whole table, so the 60s R2 TTL is never
// wasted on rows the admin never opens), shows a small loading/error state,
// and clears the URL from state as soon as the lightbox closes.
function EvidenceViewButton({ resolve, caption }: { resolve: () => Promise<string>; caption: string }) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleOpen = () => {
    setError(null);
    setIsLoading(true);
    resolve()
      .then((url) => {
        setSignedUrl(url);
        setIsLightboxOpen(true);
      })
      .catch((caughtError: unknown) => {
        const normalized =
          caughtError instanceof MileageFuelRepositoryError ? caughtError : normalizeMileageFuelRepositoryError(caughtError);
        setError(normalized.message);
      })
      .finally(() => setIsLoading(false));
  };

  const handleClose = () => {
    setIsLightboxOpen(false);
    setSignedUrl(null);
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={handleOpen}
        disabled={isLoading}
        className="flex items-center gap-1 text-[#e17cbd] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-wait disabled:opacity-60"
      >
        {isLoading ? (
          <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Camera className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        Ver
      </button>
      {error && (
        <span role="alert" className="text-[10px] font-semibold text-red-300">
          {error}
        </span>
      )}
      <PhotoLightbox imageUrl={isLightboxOpen ? signedUrl : null} caption={caption} onClose={handleClose} />
    </div>
  );
}

async function resolveLegacyOdometerPhotoUrl(bucket: string, path: string): Promise<string> {
  const url = await resolveOdometerPhotoSignedUrl(bucket, path);
  if (!url) {
    throw new MileageFuelRepositoryError("invalid_response", "No fue posible abrir la evidencia en este momento.");
  }
  return url;
}

// R2 (odometerFileId) always takes priority over the legacy Storage
// fallback (odometerPhotoBucket/odometerPhotoPath) - never both at once.
function OdometerEvidenceCell({ row, canViewLegacyEvidence }: { row: MileageFuelReportDetailRow; canViewLegacyEvidence: boolean }) {
  if (row.odometerFileId) {
    const fileId = row.odometerFileId;
    return (
      <EvidenceViewButton
        resolve={() => resolveMileageFuelEvidenceAccessUrl(fileId)}
        caption="Evidencia del odómetro"
      />
    );
  }
  if (row.odometerPhotoBucket && row.odometerPhotoPath) {
    if (!canViewLegacyEvidence) {
      return <span className="text-xs text-amber-300">Evidencia histórica no disponible para este rol.</span>;
    }
    const bucket = row.odometerPhotoBucket;
    const path = row.odometerPhotoPath;
    return (
      <EvidenceViewButton
        resolve={() => resolveLegacyOdometerPhotoUrl(bucket, path)}
        caption="Evidencia del odómetro"
      />
    );
  }
  return <span className="text-slate-600">—</span>;
}

// No legacy Storage fallback for the fuel receipt - it only ever exists as
// R2 evidence.
function FuelReceiptEvidenceCell({ row }: { row: MileageFuelReportDetailRow }) {
  if (!row.fuelReceiptFileId) {
    return <span className="text-slate-600">—</span>;
  }
  const fileId = row.fuelReceiptFileId;
  return <EvidenceViewButton resolve={() => resolveMileageFuelEvidenceAccessUrl(fileId)} caption="Boleta de galonaje" />;
}

export function AdminMileageFuelReportPage({ viewerRole }: { viewerRole: AppRole | null | undefined }) {
  const [year, setYear] = useState(currentYear());
  const [month, setMonth] = useState<number | null>(null);
  const [fleetUnitId, setFleetUnitId] = useState<string>("");
  const [driverId, setDriverId] = useState<string>("");

  const [fleetUnits, setFleetUnits] = useState<FleetUnitMaster[]>([]);
  const [drivers, setDrivers] = useState<DriverMaster[]>([]);

  const [report, setReport] = useState<MonthlyMileageFuelReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<MileageFuelRepositoryError | null>(null);
  const [loadedFilterKey, setLoadedFilterKey] = useState<string | null>(null);

  const currentFilterKey = `${year}:${month ?? "all"}:${fleetUnitId || "all"}:${driverId || "all"}`;

  useEffect(() => {
    listFleetUnits()
      .then(setFleetUnits)
      .catch(() => undefined);
    listDrivers()
      .then(setDrivers)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    const requestFilterKey = `${year}:${month ?? "all"}:${fleetUnitId || "all"}:${driverId || "all"}`;
    getMonthlyMileageFuelReport({
      year,
      month,
      fleetUnitId: fleetUnitId || null,
      driverId: driverId || null,
    })
      .then((result) => {
        if (!cancelled) {
          setReport(result);
          setLoadedFilterKey(requestFilterKey);
        }
      })
      .catch((caughtError: unknown) => {
        if (!cancelled) {
          setError(
            caughtError instanceof MileageFuelRepositoryError
              ? caughtError
              : normalizeMileageFuelRepositoryError(caughtError),
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [year, month, fleetUnitId, driverId]);

  const chartData = useMemo(
    () =>
      (report?.monthlySeries ?? []).map((point) => ({
        name: MONTH_LABELS[point.month - 1] ?? String(point.month),
        km: Number(point.distanceTotalKm.toFixed(1)),
        litros: Number(point.fuelTotalLiters.toFixed(2)),
      })),
    [report],
  );

  const hasActiveFilters = month !== null || fleetUnitId !== "" || driverId !== "";
  const clearFilters = () => {
    setMonth(null);
    setFleetUnitId("");
    setDriverId("");
  };

  const yearOptions = Array.from({ length: 4 }, (_, index) => currentYear() - index);
  const canDownload = Boolean(
    report && !isLoading && !error && report.details.length > 0 && loadedFilterKey === currentFilterKey,
  );
  const selectedVehicle = fleetUnits.find((unit) => unit.supabaseId === fleetUnitId);
  const selectedDriver = drivers.find((driver) => driver.supabaseId === driverId);

  const downloadCsv = () => {
    if (!report || !canDownload) return;
    const blob = new Blob([buildMileageFuelReportCsv(report.details)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = mileageFuelReportCsvFilename({
      year,
      month,
      vehicle: selectedVehicle ? `${selectedVehicle.codigo}-${selectedVehicle.placa}` : "todos",
      driver: selectedDriver?.nombreCompleto ?? "todos",
    });
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
          Reporte mensual de kilometraje y combustible
        </h1>
        <p className="mt-1 text-sm text-slate-400">Recorrido, consumo y rendimiento por vehículo.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm">
        <label>
          <span className="sr-only">Año</span>
          <select value={year} onChange={(event) => setYear(Number(event.target.value))} className={INPUT_CLASS}>
            {yearOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Mes</span>
          <select
            value={month ?? ""}
            onChange={(event) => setMonth(event.target.value === "" ? null : Number(event.target.value))}
            className={INPUT_CLASS}
          >
            <option value="">Todos los meses</option>
            {MONTH_LABELS.map((label, index) => (
              <option key={label} value={index + 1}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className="w-full min-w-0 sm:w-auto">
          <span className="sr-only">Vehículo</span>
          <SearchableSelect
            value={fleetUnitId}
            onChange={setFleetUnitId}
            placeholder="Todos los vehículos"
            options={fleetUnits.map((unit) => ({
              value: unit.supabaseId,
              label: `${unit.codigo} · ${unit.placa}`,
              searchText: unit.placa,
            }))}
            className={`${INPUT_CLASS} w-full sm:w-56`}
            wrapperClassName="relative w-full min-w-0 sm:w-56"
          />
        </div>
        <div className="w-full min-w-0 sm:w-auto">
          <span className="sr-only">Chofer</span>
          <SearchableSelect
            value={driverId}
            onChange={setDriverId}
            placeholder="Todos los choferes"
            options={drivers.map((driver) => ({
              value: driver.supabaseId,
              label: driver.nombreCompleto,
            }))}
            className={`${INPUT_CLASS} w-full sm:w-56`}
            wrapperClassName="relative w-full min-w-0 sm:w-56"
          />
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-700 px-3 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/40 hover:text-[#e17cbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Limpiar filtros
          </button>
        )}
        <button
          type="button"
          onClick={downloadCsv}
          disabled={!canDownload}
          className="flex min-h-11 items-center gap-1.5 rounded-xl bg-[#971d75] px-3 text-xs font-bold text-white transition-colors hover:bg-[#b3268f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Descargar CSV
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-3 rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-300">
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
          {error.message}
        </div>
      )}

      {isLoading && !report && (
        <div role="status" className="flex min-h-[240px] items-center justify-center rounded-2xl border border-slate-800 bg-slate-900">
          <RefreshCw className="h-7 w-7 animate-spin text-[#d455a9]" aria-hidden="true" />
        </div>
      )}

      {report && (
        <>
          {report.vehicleSummary && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Vehículo seleccionado</h3>
              <dl className="mt-3 grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
                <div>
                  <dt className="text-slate-500">Placa / código</dt>
                  <dd className="mt-1 font-semibold text-slate-200">
                    {report.vehicleSummary.fleetUnitPlate} · {report.vehicleSummary.fleetUnitCode}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Tipo</dt>
                  <dd className="mt-1 font-semibold text-slate-200">
                    {report.vehicleSummary.vehicleType === "tractor" ? "Tracto" : "Camión"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Combustible(s)</dt>
                  <dd className="mt-1 font-semibold text-slate-200">
                    {report.vehicleSummary.fuelTypes.map((fuelType) => fuelType.name).join(", ") || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Chofer más reciente</dt>
                  <dd className="mt-1 font-semibold text-slate-200">
                    {report.vehicleSummary.mostRecentDriverName ?? "—"}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-sm">
              <RouteIcon className="h-5 w-5 text-[#e17cbd]" aria-hidden="true" />
              <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Recorrido total</p>
              <p className="mt-1 text-2xl font-bold text-slate-100">{formatKm(report.summary.distanceTotalKm)}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-sm">
              <Fuel className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Consumo total</p>
              <p className="mt-1 text-2xl font-bold text-slate-100">{formatLiters(report.summary.fuelTotalLiters)}</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 shadow-sm">
              <Gauge className="h-5 w-5 text-blue-400" aria-hidden="true" />
              <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">Rendimiento promedio</p>
              <p className="mt-1 text-2xl font-bold text-slate-100">{formatEfficiency(report.summary.efficiencyKmPerLiter)}</p>
              <p className="mt-1 text-[10px] text-slate-500">
                Excluye combustible de lecturas base (sin lectura anterior)
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Kilometraje y consumo mensual ({year})
            </h3>
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                  <YAxis yAxisId="left" stroke="#94a3b8" fontSize={12} label={{ value: "km", angle: -90, position: "insideLeft", fill: "#94a3b8", fontSize: 11 }} />
                  <YAxis yAxisId="right" orientation="right" stroke="#94a3b8" fontSize={12} label={{ value: "L", angle: 90, position: "insideRight", fill: "#94a3b8", fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} labelStyle={{ color: "#e2e8f0" }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar yAxisId="left" dataKey="km" name="Recorrido (km)" fill="#971d75" radius={[4, 4, 0, 0]} />
                  <Line yAxisId="right" type="monotone" dataKey="litros" name="Consumo (L)" stroke="#34d399" strokeWidth={2} dot={{ r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1180px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Vehículo</th>
                    <th className="px-4 py-3">Chofer</th>
                    <th className="px-4 py-3">Ruta(s)</th>
                    <th className="px-4 py-3">Tipo recorrido</th>
                    <th className="px-4 py-3 text-right">Odóm. actual</th>
                    <th className="px-4 py-3 text-right">Odóm. anterior</th>
                    <th className="px-4 py-3 text-right">Recorrido</th>
                    <th className="px-4 py-3 text-right">Consumo</th>
                    <th className="px-4 py-3 text-right">Rendimiento</th>
                    <th className="px-4 py-3">Odómetro</th>
                    <th className="px-4 py-3">Boleta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {report.details.length === 0 && (
                    <tr>
                      <td colSpan={12} className="px-4 py-6 text-center text-slate-500">
                        No hay registros para los filtros seleccionados.
                      </td>
                    </tr>
                  )}
                  {report.details.map((row) => (
                    <tr key={row.logId}>
                      <td className="px-4 py-3 text-slate-300">{row.logDate}</td>
                      <td className="px-4 py-3 text-slate-300">
                        {row.fleetUnitPlate} · {row.fleetUnitCode}
                      </td>
                      <td className="px-4 py-3 text-slate-300">{row.driverName}</td>
                      <td className="px-4 py-3">
                        {row.routes.length === 0 ? (
                          <span className="text-slate-500">Sin ruta asociada</span>
                        ) : (
                          row.routes.map((route) => (
                            <p key={route.routeId} className="font-mono font-bold text-[#d455a9]">
                              {route.routeCode}
                            </p>
                          ))
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        {row.tripDirection ? (TRIP_DIRECTION_LABELS[row.tripDirection] ?? row.tripDirection) : "—"}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-300">{row.odometerKm.toLocaleString("es-PE")}</td>
                      <td className="px-4 py-3 text-right text-slate-300">
                        {row.previousOdometerKm !== null ? row.previousOdometerKm.toLocaleString("es-PE") : "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-200">
                        {row.distanceKm !== null ? row.distanceKm.toFixed(1) : "Línea base"}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-300">
                        {formatOriginalFuel(row.fuelQuantity, row.fuelUnit)}
                        {row.fuelUnit === "gallon" && (
                          <span className="ml-1 text-slate-500">({row.fuelQuantityLiters.toFixed(2)} L)</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-200">
                        {formatEfficiency(row.efficiencyKmPerLiter)}
                      </td>
                      <td className="px-4 py-3">
                        <OdometerEvidenceCell row={row} canViewLegacyEvidence={viewerRole === "administrator"} />
                      </td>
                      <td className="px-4 py-3">
                        <FuelReceiptEvidenceCell row={row} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
