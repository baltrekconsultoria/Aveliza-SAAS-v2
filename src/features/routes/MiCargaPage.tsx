import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, Eye, RefreshCw, Search, Truck, X } from "lucide-react";
import type { AuthUser } from "../../types";
import { isDriver } from "../../config/roles";
import { MyRouteDetailModal } from "./MyRouteDetailModal";
import {
  displayOrDash,
  driverRouteStatusLabel,
  formatCrateCapacity,
  formatRouteDate,
} from "./routeUiAdapters";
import type { DriverRouteStatus, DriverRouteSummary } from "../../types/driverRoutesCloud";
import { useMyRoutes } from "./useMyRoutes";
import { getCurrentDriverProfileId } from "./driverRoutesRepository";
import { useDriverOfflineSync } from "../offline/useDriverOfflineSync";
import { OfflineStatus } from "../offline/OfflineStatus";
import { PendingSyncIndicator } from "../offline/PendingSyncIndicator";
import { Toast } from "../../components/Toast";

interface MiCargaPageProps {
  currentUser: AuthUser | null;
}

function statusClasses(status: DriverRouteStatus): string {
  switch (status) {
    case "completed":
      return "border-emerald-500/20 bg-emerald-500/15 text-emerald-400";
    case "moving":
    case "at_farm":
    case "loading":
      return "border-blue-500/20 bg-blue-500/15 text-blue-400";
    case "cancelled":
    case "annulled":
      return "border-red-500/20 bg-red-500/15 text-red-400";
    case "scheduled":
    default:
      return "border-slate-700 bg-slate-800 text-slate-300";
  }
}

type DateFilterMode = "all" | "today" | "tomorrow" | "specific";

const DATE_FILTER_LABELS: Record<Exclude<DateFilterMode, "specific">, string> = {
  all: "Todos",
  today: "Hoy",
  tomorrow: "Mañana",
};

// "moving" is a single backend status but two distinct business states for
// the Driver (mirrors driverRouteStatusLabel's own departedFarmAt branch) -
// the status filter needs to offer both separately.
type MiCargaStatusFilter =
  | "all"
  | "scheduled"
  | "moving_to_farm"
  | "at_farm"
  | "loading"
  | "moving_to_destination"
  | "completed"
  | "cancelled"
  | "annulled";

const STATUS_FILTER_OPTIONS: Array<{ value: Exclude<MiCargaStatusFilter, "all">; label: string }> = [
  { value: "scheduled", label: "Programada" },
  { value: "moving_to_farm", label: "En ruta a granja" },
  { value: "at_farm", label: "En granja" },
  { value: "loading", label: "Cargando" },
  { value: "moving_to_destination", label: "En ruta a destino" },
  { value: "completed", label: "Completada" },
  { value: "cancelled", label: "Cancelada" },
  { value: "annulled", label: "Anulada" },
];

function displayStatusKey(item: DriverRouteSummary): Exclude<MiCargaStatusFilter, "all"> {
  if (item.status === "moving") {
    return item.departedFarmAt ? "moving_to_destination" : "moving_to_farm";
  }
  return item.status;
}

function todayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addIsoDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00`);
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normalizeSearchText(value: string): string {
  return value.trim().toLowerCase();
}

function formatCachedAt(epochMs: number): string {
  return new Date(epochMs).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" });
}

function matchesSearch(item: DriverRouteSummary, normalizedSearch: string): boolean {
  if (normalizedSearch === "") return true;
  const haystack = [
    item.code,
    item.purchaseOrderCode,
    item.supplierName,
    item.farmName,
    item.destination,
    item.fleetUnitCode ?? "",
    item.fleetUnitPlate ?? "",
  ];
  return haystack.some((field) => field.toLowerCase().includes(normalizedSearch));
}

export function MiCargaPage({ currentUser }: MiCargaPageProps) {
  const allowed = isDriver(currentUser?.role);
  const { items, status, error, isLoading, hasLoaded, isFromCache, cachedAt, refresh } = useMyRoutes(allowed);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchText, setSearchText] = useState("");
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>("all");
  const [specificDate, setSpecificDate] = useState("");
  const [statusFilter, setStatusFilter] = useState<MiCargaStatusFilter>("all");
  const [driverProfileId, setDriverProfileId] = useState<string | null>(null);

  // Resolved from the locally-persisted session (works offline) - used only
  // to scope the offline queue/cache to this Driver, never as an auth check.
  useEffect(() => {
    if (!allowed) {
      setDriverProfileId(null);
      return;
    }
    let cancelled = false;
    void getCurrentDriverProfileId().then((profileId) => {
      if (!cancelled) setDriverProfileId(profileId);
    });
    return () => {
      cancelled = true;
    };
  }, [allowed]);

  const { pendingOperations, isSyncing, syncNow, justFullySynced, acknowledgeFullySynced } =
    useDriverOfflineSync(driverProfileId);

  // Opens the Route named by a notification's "Ver ruta" link
  // (/mi-carga?route_id=<uuid>) once it shows up in the loaded list, then
  // drops the query param so a manual refresh doesn't keep reopening it.
  useEffect(() => {
    if (!hasLoaded) return;
    const requestedRouteId = searchParams.get("route_id");
    if (!requestedRouteId) return;
    if (items.some((item) => item.supabaseId === requestedRouteId)) {
      setSelectedRouteId(requestedRouteId);
    }
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.delete("route_id");
        return next;
      },
      { replace: true },
    );
  }, [hasLoaded, items, searchParams, setSearchParams]);

  const normalizedSearch = normalizeSearchText(searchText);
  const today = todayIsoDate();
  const tomorrow = addIsoDays(today, 1);
  const activeDateValue: string | null =
    dateFilterMode === "today"
      ? today
      : dateFilterMode === "tomorrow"
        ? tomorrow
        : dateFilterMode === "specific" && specificDate
          ? specificDate
          : null;

  // Single filtered dataset: search/estado/fecha all narrow the same array,
  // combinable per the checkpoint (F9). driver_my_routes already returns at
  // most 200 Routes, most-recent-first - useMemo over the in-memory list
  // rather than a new RPC, per the checkpoint's own preference.
  const filteredItems = useMemo(
    () =>
      items
        .filter(
          (item) =>
            matchesSearch(item, normalizedSearch) &&
            (activeDateValue === null || item.routeDate === activeDateValue) &&
            (statusFilter === "all" || displayStatusKey(item) === statusFilter),
        )
        // Within a single day (dateFilterMode === "today"), items.map is
        // already route_date desc/departure_order asc from the backend, but
        // this guarantees "Salida #1, #2, #3…" order explicitly rather than
        // relying on that incidentally.
        .sort((a, b) => (dateFilterMode === "today" ? a.departureOrder - b.departureOrder : 0)),
    [items, normalizedSearch, activeDateValue, statusFilter, dateFilterMode],
  );

  const hasActiveFilters = normalizedSearch !== "" || dateFilterMode !== "all" || statusFilter !== "all";
  const clearFilters = () => {
    setSearchText("");
    setDateFilterMode("all");
    setSpecificDate("");
    setStatusFilter("all");
  };

  if (!allowed) {
    return (
      <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center">
        <div>
          <AlertTriangle className="mx-auto h-8 w-8 text-amber-400" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-bold text-slate-100">
            Mi Carga no disponible
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Su rol no tiene acceso a Mi Carga.
          </p>
        </div>
      </div>
    );
  }

  const isInitialLoading = !hasLoaded && status === "loading";
  const isInitialError = status === "error" && !hasLoaded;
  const isEmpty = hasLoaded && items.length === 0;
  const isFilteredEmpty = hasLoaded && items.length > 0 && filteredItems.length === 0;
  const refresh_ = () => {
    void refresh();
    void syncNow();
  };

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Mi Carga
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Rutas asignadas a {currentUser?.name ?? "usted"}.
          </p>
          {isFromCache && cachedAt !== null && (
            <p className="mt-1 text-xs text-amber-400">
              Datos guardados en este dispositivo · Última actualización: {formatCachedAt(cachedAt)}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={refresh_}
          disabled={isLoading}
          className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] sm:self-auto"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
          {isLoading && hasLoaded ? "Actualizando" : "Actualizar"}
        </button>
      </div>

      <OfflineStatus />

      {pendingOperations.length > 0 && (
        <PendingSyncIndicator operations={pendingOperations} isSyncing={isSyncing} onSyncNow={() => void syncNow()} />
      )}

      {justFullySynced && (
        <Toast message="Información sincronizada correctamente." onDismiss={acknowledgeFullySynced} />
      )}

      {hasLoaded && items.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm">
          <label className="relative min-w-0">
            <span className="sr-only">Buscar en mi carga</span>
            <Search
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Ruta, pedido, granja o destino"
              className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-10 pr-4 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Filtrar por fecha" className="flex flex-wrap gap-1.5">
              {(Object.keys(DATE_FILTER_LABELS) as (keyof typeof DATE_FILTER_LABELS)[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={dateFilterMode === mode}
                  onClick={() => {
                    setDateFilterMode(mode);
                    setSpecificDate("");
                  }}
                  className={`min-h-11 rounded-xl border px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] ${
                    dateFilterMode === mode
                      ? "border-[#971d75]/60 bg-[#971d75]/15 text-[#e17cbd]"
                      : "border-slate-700 text-slate-300 hover:border-[#971d75]/40 hover:text-[#e17cbd]"
                  }`}
                >
                  {DATE_FILTER_LABELS[mode]}
                </button>
              ))}
              <label className="relative">
                <span className="sr-only">Fecha específica</span>
                <input
                  type="date"
                  value={dateFilterMode === "specific" ? specificDate : ""}
                  onChange={(event) => {
                    const value = event.target.value;
                    setSpecificDate(value);
                    setDateFilterMode(value ? "specific" : "all");
                  }}
                  className={`min-h-11 rounded-xl border bg-slate-950 px-3 text-sm text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] ${
                    dateFilterMode === "specific" ? "border-[#971d75]/60" : "border-slate-700"
                  }`}
                />
              </label>
            </div>

            <label>
              <span className="sr-only">Filtrar por estado</span>
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as MiCargaStatusFilter)}
                className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] sm:w-auto"
              >
                <option value="all">Todos los estados</option>
                {STATUS_FILTER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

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
          </div>
        </div>
      )}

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

      {isInitialLoading && (
        <div
          role="status"
          className="flex min-h-[320px] items-center justify-center rounded-2xl border border-slate-800 bg-slate-900"
        >
          <div className="text-center">
            <RefreshCw className="mx-auto h-7 w-7 animate-spin text-[#d455a9]" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-slate-300">Cargando su carga…</p>
          </div>
        </div>
      )}

      {isInitialError && (
        <div
          role="alert"
          className="flex min-h-[320px] items-center justify-center rounded-2xl border border-red-500/30 bg-red-500/5 p-6 text-center"
        >
          <div>
            <AlertTriangle className="mx-auto h-8 w-8 text-red-400" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold text-slate-100">No se pudo cargar Mi Carga</h2>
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
            <Truck className="mx-auto h-9 w-9 text-slate-500" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-bold text-slate-200">
              No tienes rutas asignadas
            </h2>
          </div>
        </div>
      )}

      {isFilteredEmpty && (
        <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-900 p-6 text-center">
          <div>
            <Search className="mx-auto h-8 w-8 text-slate-500" aria-hidden="true" />
            <h2 className="mt-4 text-base font-bold text-slate-200">
              No se encontraron rutas con los filtros seleccionados.
            </h2>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 min-h-11 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            >
              Limpiar filtros
            </button>
          </div>
        </div>
      )}

      {!isInitialLoading && !isInitialError && !isEmpty && !isFilteredEmpty && (
        <div className="space-y-3">
          {filteredItems.map((item) => (
            <article
              key={item.supabaseId}
              className="rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-bold text-[#d455a9]">{item.code}</p>
                  <h3 className="mt-1 truncate text-sm font-bold text-slate-200">
                    {item.origin} → {item.destination}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatRouteDate(item.routeDate)} · Salida #{item.departureOrder}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase ${statusClasses(item.status)}`}
                >
                  {driverRouteStatusLabel(item.status, item.departedFarmAt)}
                </span>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div>
                  <dt className="text-slate-500">Proveedor</dt>
                  <dd className="mt-1 text-slate-300">{item.supplierName}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Granja</dt>
                  <dd className="mt-1 text-slate-300">{item.farmName}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Unidad / Trailer</dt>
                  <dd className="mt-1 text-slate-300">
                    {displayOrDash(item.fleetUnitPlate)} / {displayOrDash(item.trailerPlate)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Jabas</dt>
                  <dd className="mt-1 font-semibold text-slate-200">
                    {formatCrateCapacity(item.assignedCratesTotal, null)}
                  </dd>
                </div>
              </dl>

              <button
                type="button"
                onClick={() => setSelectedRouteId(item.supabaseId)}
                className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#971d75]/40 bg-[#971d75]/10 px-4 text-xs font-bold text-[#e17cbd] transition-colors hover:bg-[#971d75]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                Ver detalle
              </button>
            </article>
          ))}
        </div>
      )}

      <MyRouteDetailModal
        routeId={selectedRouteId}
        onClose={() => setSelectedRouteId(null)}
        onRouteMutated={refresh_}
      />
    </div>
  );
}
