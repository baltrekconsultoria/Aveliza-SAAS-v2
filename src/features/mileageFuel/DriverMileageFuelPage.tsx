import { useMemo, useState } from "react";
import { AlertTriangle, Camera, Fuel, Plus, RefreshCw, Search, X } from "lucide-react";
import { useCreationSuccess } from "../../components/creationSuccess/CreationSuccessContext";
import type { MyMileageLog } from "../../types/mileageFuel";
import { formatRouteDate } from "../routes/routeUiAdapters";
import { NewMileageLogForm } from "./NewMileageLogForm";
import { useMyMileageFuelLogs } from "./useMyMileageFuelLogs";

type DateFilterMode = "all" | "today" | "month";

const DATE_FILTER_LABELS: Record<DateFilterMode, string> = {
  all: "Todos",
  today: "Hoy",
  month: "Este mes",
};

function todayIsoDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function matchesDateFilter(log: MyMileageLog, mode: DateFilterMode): boolean {
  if (mode === "all") return true;
  const today = todayIsoDate();
  if (mode === "today") return log.logDate === today;
  return log.logDate.slice(0, 7) === today.slice(0, 7);
}

function matchesSearch(log: MyMileageLog, normalizedSearch: string): boolean {
  if (normalizedSearch === "") return true;
  const haystack = [log.fleetUnitCode, log.fleetUnitPlate, ...log.routes.map((route) => route.routeCode)];
  return haystack.some((field) => field.toLowerCase().includes(normalizedSearch));
}

export function DriverMileageFuelPage() {
  const { showSuccess: showCreationSuccess } = useCreationSuccess();
  const { items, status, error, isLoading, hasLoaded, refresh } = useMyMileageFuelLogs(true);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>("all");

  const normalizedSearch = searchText.trim().toLowerCase();
  const filteredItems = useMemo(
    () => items.filter((log) => matchesDateFilter(log, dateFilterMode) && matchesSearch(log, normalizedSearch)),
    [items, dateFilterMode, normalizedSearch],
  );
  const hasActiveFilters = normalizedSearch !== "" || dateFilterMode !== "all";

  const isInitialLoading = !hasLoaded && status === "loading";
  const isInitialError = status === "error" && !hasLoaded;
  const isEmpty = hasLoaded && items.length === 0;
  const isFilteredEmpty = hasLoaded && items.length > 0 && filteredItems.length === 0;
  const refresh_ = () => void refresh();

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Kilometraje y combustible
          </h1>
          <p className="mt-1 text-sm text-slate-400">Mis registros de recorrido.</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={refresh_}
            disabled={isLoading}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setIsFormOpen(true)}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#971d75] px-4 text-xs font-bold text-white transition-colors hover:bg-[#801862] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] sm:flex-none"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Registrar recorrido
          </button>
        </div>
      </div>

      {status === "error" && hasLoaded && error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{error.message} Se conserva la última lista disponible.</span>
          <button
            type="button"
            onClick={refresh_}
            className="min-h-11 rounded-lg border border-amber-400/30 px-3 text-xs font-bold hover:bg-amber-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            Reintentar
          </button>
        </div>
      )}

      {hasLoaded && items.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm">
          <label className="relative min-w-0">
            <span className="sr-only">Buscar</span>
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input
              type="search"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Ruta o unidad"
              className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-10 pr-4 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Filtrar por fecha" className="flex flex-wrap gap-1.5">
              {(Object.keys(DATE_FILTER_LABELS) as DateFilterMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={dateFilterMode === mode}
                  onClick={() => setDateFilterMode(mode)}
                  className={`min-h-11 rounded-xl border px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] ${
                    dateFilterMode === mode
                      ? "border-[#971d75]/60 bg-[#971d75]/15 text-[#e17cbd]"
                      : "border-slate-700 text-slate-300 hover:border-[#971d75]/40 hover:text-[#e17cbd]"
                  }`}
                >
                  {DATE_FILTER_LABELS[mode]}
                </button>
              ))}
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchText("");
                  setDateFilterMode("all");
                }}
                className="flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-700 px-3 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/40 hover:text-[#e17cbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Limpiar filtros
              </button>
            )}
          </div>
        </div>
      )}

      {isInitialLoading && (
        <div role="status" className="flex min-h-[320px] items-center justify-center rounded-2xl border border-slate-800 bg-slate-900">
          <div className="text-center">
            <RefreshCw className="mx-auto h-7 w-7 animate-spin text-[#d455a9]" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-slate-300">Cargando tus registros…</p>
          </div>
        </div>
      )}

      {isInitialError && (
        <div role="alert" className="flex min-h-[320px] items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/5 p-6 text-center">
          <div>
            <AlertTriangle className="mx-auto h-8 w-8 text-red-400" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold text-slate-100">No se pudo cargar tu historial</h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">{error?.message}</p>
            <button
              type="button"
              onClick={refresh_}
              className="mt-5 min-h-11 rounded-xl bg-[#971d75] px-5 text-xs font-bold text-white transition-colors hover:bg-[#801862] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            >
              Reintentar
            </button>
          </div>
        </div>
      )}

      {isEmpty && (
        <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-900 p-6 text-center">
          <div>
            <Fuel className="mx-auto h-9 w-9 text-slate-500" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold text-slate-200">Aún no tienes registros de kilometraje y combustible.</h2>
            <button
              type="button"
              onClick={() => setIsFormOpen(true)}
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#971d75] px-5 text-xs font-bold text-white transition-colors hover:bg-[#801862] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Registrar recorrido
            </button>
          </div>
        </div>
      )}

      {isFilteredEmpty && (
        <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-900 p-6 text-center">
          <div>
            <Search className="mx-auto h-8 w-8 text-slate-500" aria-hidden="true" />
            <h2 className="mt-4 text-base font-bold text-slate-200">No se encontraron registros con los filtros seleccionados.</h2>
          </div>
        </div>
      )}

      {!isInitialLoading && !isInitialError && !isEmpty && !isFilteredEmpty && (
        <div className="space-y-3">
          {filteredItems.map((log) => (
            <article key={log.id} className="rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-200">{formatRouteDate(log.logDate)}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{log.fleetUnitPlate} · {log.fleetUnitCode}</p>
                </div>
                {log.odometerPhotoPath && (
                  <span className="flex shrink-0 items-center gap-1 rounded-full border border-slate-700 bg-slate-800 px-2.5 py-1 text-[10px] font-bold uppercase text-slate-300">
                    <Camera className="h-3 w-3" aria-hidden="true" />
                    Foto
                  </span>
                )}
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div>
                  <dt className="text-slate-500">Odómetro</dt>
                  <dd className="mt-1 font-semibold text-slate-200">{log.odometerKm.toLocaleString("es-PE")} km</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Recorrido</dt>
                  <dd className="mt-1 font-semibold text-slate-200">
                    {log.distanceKm !== null ? `${log.distanceKm.toFixed(1)} km` : "Línea base"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Combustible</dt>
                  <dd className="mt-1 font-semibold text-slate-200">
                    {log.fuelQuantityLiters.toFixed(2)} L {log.fuelTypeName}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Rendimiento</dt>
                  <dd className="mt-1 font-semibold text-slate-200">
                    {log.efficiencyKmPerLiter !== null ? `${log.efficiencyKmPerLiter.toFixed(2)} km/L` : "—"}
                  </dd>
                </div>
              </dl>

              <p className="mt-3 text-xs text-slate-400">
                {log.routes.length === 0 ? (
                  "Sin ruta asociada"
                ) : (
                  <>
                    {log.routes.length === 1 ? "Ruta: " : "Rutas: "}
                    {log.routes.map((route) => (
                      <span key={route.routeId} className="font-mono font-bold text-[#d455a9]">
                        {route.routeCode}{" "}
                      </span>
                    ))}
                  </>
                )}
              </p>
            </article>
          ))}
        </div>
      )}

      {isFormOpen && (
        <NewMileageLogForm
          onClose={() => setIsFormOpen(false)}
          onCreated={(result) => {
            setIsFormOpen(false);
            refresh_();
            if (result.evidenceWarnings.length === 0) {
              showCreationSuccess({ title: "Registro guardado correctamente" });
            } else {
              showCreationSuccess({
                title: "Registro guardado con observaciones",
                message: `El recorrido fue registrado, pero una o más evidencias no pudieron cargarse. ${result.evidenceWarnings.join(" ")}`,
                durationMs: 7000,
              });
            }
          }}
        />
      )}
    </div>
  );
}
