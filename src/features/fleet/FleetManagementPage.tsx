import { useMemo, useState } from "react";
import {
  AlertTriangle,
  History,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Truck,
  Users,
} from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import { useCreationSuccess } from "../../components/creationSuccess/CreationSuccessContext";
import type { AuthUser } from "../../types";
import type {
  CreateDriverFleetAssignmentInput,
  DriverFleetAssignment,
} from "../../types/fleetCloud";
import { useCarriers } from "../carriers/useCarriers";
import { useDrivers } from "../drivers/useDrivers";
import { useFleetUnits } from "../fleetUnits/useFleetUnits";
import { useTrailers } from "../trailers/useTrailers";
import {
  FinalizeAssignmentModal,
  type FinalizeAssignmentSubmitInput,
} from "./FinalizeAssignmentModal";
import { NewFleetAssignmentModal } from "./NewFleetAssignmentModal";
import { ReactivateAssignmentModal } from "./ReactivateAssignmentModal";
import { canManageFleetAssignments } from "./fleetAssignmentPermissions";
import {
  fleetAssignmentEndReasonLabel,
  fleetAssignmentStatus,
  fleetAssignmentStatusClasses,
  fleetAssignmentStatusLabel,
  fleetAssignmentTodayIsoDate,
  formatAssignmentDate,
} from "./fleetAssignmentUiAdapters";
import { useDriverFleetAssignments } from "./useDriverFleetAssignments";

interface FleetManagementPageProps {
  currentUser: AuthUser | null;
}

type StatusFilter = "all" | "activa" | "temporal" | "vencida";

function normalizeSearch(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es-PE");
}

export function FleetManagementPage({ currentUser }: FleetManagementPageProps) {
  const { showSuccess: showCreationSuccess } = useCreationSuccess();
  const canManage = canManageFleetAssignments(currentUser);
  const driversHook = useDrivers();
  const carriersHook = useCarriers();
  const fleetUnitsHook = useFleetUnits();
  const trailersHook = useTrailers();
  const assignmentsHook = useDriverFleetAssignments();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [carrierFilter, setCarrierFilter] = useState("all");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [finalizeTarget, setFinalizeTarget] = useState<DriverFleetAssignment | null>(null);
  const [finalizeError, setFinalizeError] = useState<string | null>(null);
  const [reactivateTarget, setReactivateTarget] = useState<DriverFleetAssignment | null>(null);

  const driversById = useMemo(
    () => new Map(driversHook.drivers.map((driver) => [driver.supabaseId, driver])),
    [driversHook.drivers],
  );
  const carriersById = useMemo(
    () => new Map(carriersHook.carriers.map((carrier) => [carrier.supabaseId, carrier])),
    [carriersHook.carriers],
  );
  const fleetUnitsById = useMemo(
    () => new Map(fleetUnitsHook.fleetUnits.map((unit) => [unit.supabaseId, unit])),
    [fleetUnitsHook.fleetUnits],
  );
  const trailersById = useMemo(
    () => new Map(trailersHook.trailers.map((trailer) => [trailer.supabaseId, trailer])),
    [trailersHook.trailers],
  );

  const activeAssignments = useMemo(
    () => assignmentsHook.assignments.filter((assignment) => assignment.endDate === null),
    [assignmentsHook.assignments],
  );
  const activeDriverIds = useMemo(
    () => new Set(activeAssignments.map((assignment) => assignment.driverId)),
    [activeAssignments],
  );
  const activeFleetUnitIds = useMemo(
    () => new Set(activeAssignments.map((assignment) => assignment.fleetUnitId)),
    [activeAssignments],
  );
  const activeTrailerIds = useMemo(
    () =>
      new Set(
        activeAssignments
          .map((assignment) => assignment.trailerId)
          .filter((trailerId): trailerId is string => trailerId !== null),
      ),
    [activeAssignments],
  );

  const kpis = useMemo(() => {
    const expiredCount = assignmentsHook.assignments.filter(
      (assignment) => fleetAssignmentStatus(assignment) === "vencida",
    ).length;
    return {
      choferesActivos: driversHook.drivers.filter((driver) => driver.estado === "active").length,
      unidadesAsignadas: activeFleetUnitIds.size,
      camionesSinChofer: fleetUnitsHook.fleetUnits.filter(
        (unit) => unit.estado === "active" && !activeFleetUnitIds.has(unit.supabaseId),
      ).length,
      carretasSinAsignar: trailersHook.trailers.filter(
        (trailer) => trailer.estado === "active" && !activeTrailerIds.has(trailer.supabaseId),
      ).length,
      asignacionesVencidas: expiredCount,
    };
  }, [
    activeFleetUnitIds,
    activeTrailerIds,
    assignmentsHook.assignments,
    driversHook.drivers,
    fleetUnitsHook.fleetUnits,
    trailersHook.trailers,
  ]);

  const normalizedSearch = normalizeSearch(search);
  const filteredAssignments = useMemo(() => {
    return assignmentsHook.assignments.filter((assignment) => {
      const driver = driversById.get(assignment.driverId);
      const carrier = carriersById.get(assignment.carrierId);
      const fleetUnit = fleetUnitsById.get(assignment.fleetUnitId);
      const status = fleetAssignmentStatus(assignment);

      const matchesSearch =
        !normalizedSearch ||
        [
          driver?.nombreCompleto ?? "",
          driver?.codigo ?? "",
          driver?.numeroDocumento ?? "",
          fleetUnit?.placa ?? "",
          fleetUnit?.codigo ?? "",
          carrier?.nombre ?? "",
        ].some((value) => normalizeSearch(value).includes(normalizedSearch));
      const matchesStatus = statusFilter === "all" || status === statusFilter;
      const matchesCarrier = carrierFilter === "all" || assignment.carrierId === carrierFilter;

      return matchesSearch && matchesStatus && matchesCarrier;
    });
  }, [
    assignmentsHook.assignments,
    carrierFilter,
    carriersById,
    driversById,
    fleetUnitsById,
    normalizedSearch,
    statusFilter,
  ]);

  const isInitialLoading =
    !driversHook.drivers.length &&
    (driversHook.isLoading ||
      carriersHook.isLoading ||
      fleetUnitsHook.isLoading ||
      trailersHook.isLoading ||
      !assignmentsHook.hasLoaded);
  const loadError =
    assignmentsHook.error ??
    driversHook.error ??
    carriersHook.error ??
    fleetUnitsHook.error ??
    trailersHook.error;
  const isInitialError = Boolean(loadError) && !assignmentsHook.hasLoaded;
  const isEmpty = assignmentsHook.hasLoaded && assignmentsHook.assignments.length === 0;

  const refreshAll = () => {
    void assignmentsHook.refresh().catch(() => undefined);
    void driversHook.refresh().catch(() => undefined);
    void carriersHook.refresh().catch(() => undefined);
    void fleetUnitsHook.refresh().catch(() => undefined);
    void trailersHook.refresh().catch(() => undefined);
  };

  const openModal = () => {
    setSubmitError(null);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (assignmentsHook.isMutating) return;
    setIsModalOpen(false);
  };

  const submitNewAssignment = async (input: CreateDriverFleetAssignmentInput) => {
    setSubmitError(null);
    try {
      await assignmentsHook.create(input);
      setIsModalOpen(false);
      const driverName = driversById.get(input.driverId)?.nombreCompleto;
      showCreationSuccess({
        title: "Asignación creada correctamente",
        message: driverName
          ? `Se registró la asignación de flota para ${driverName}.`
          : undefined,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "No se pudo crear la asignación.";
      setSubmitError(message);
      throw error;
    }
  };

  const openFinalizeModal = (assignment: DriverFleetAssignment) => {
    setFinalizeError(null);
    setFinalizeTarget(assignment);
  };

  const closeFinalizeModal = () => {
    if (assignmentsHook.isMutating) return;
    setFinalizeTarget(null);
  };

  const submitFinalizeAssignment = async (input: FinalizeAssignmentSubmitInput) => {
    if (!finalizeTarget) return;
    setFinalizeError(null);
    try {
      await assignmentsHook.end(finalizeTarget.supabaseId, {
        endDate: fleetAssignmentTodayIsoDate(),
        endReason: input.endReason,
        observations: input.observations,
      });
      setFinalizeTarget(null);
      showCreationSuccess({ title: "Asignación finalizada correctamente." });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "No se pudo finalizar la asignación.";
      setFinalizeError(message);
      throw error;
    }
  };

  const openReactivateModal = (assignment: DriverFleetAssignment) => {
    setReactivateTarget(assignment);
  };

  const closeReactivateModal = () => {
    if (assignmentsHook.isMutating) return;
    setReactivateTarget(null);
  };

  if (!assignmentsHook.isSupabaseAvailable) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300"
      >
        Gestión de Flota no está disponible.
      </div>
    );
  }

  const isBusy =
    driversHook.isLoading ||
    carriersHook.isLoading ||
    fleetUnitsHook.isLoading ||
    trailersHook.isLoading ||
    assignmentsHook.isLoading;

  return (
    <div className="flex flex-col gap-6 animate-fadeIn">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
            Gestión de Flota
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Administre la relación operativa entre choferes, unidades y carretas.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={refreshAll}
            disabled={isBusy}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
          >
            <RefreshCw className={`h-4 w-4 ${isBusy ? "animate-spin" : ""}`} aria-hidden="true" />
            Actualizar
          </button>
          {canManage && (
            <button
              type="button"
              onClick={openModal}
              disabled={assignmentsHook.isMutating}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#971d75] px-4 text-xs font-bold text-white transition-colors hover:bg-[#801862] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nueva asignación
            </button>
          )}
        </div>
      </div>

      {!isInitialLoading && !isInitialError && (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-5">
            <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-2.5 shadow-sm sm:p-4">
              <Users className="h-4 w-4 text-[#d455a9] sm:h-5 sm:w-5" aria-hidden="true" />
              <p className="mt-2 text-[9px] font-bold uppercase tracking-wider text-slate-500 sm:mt-3 sm:text-[10px]">
                Choferes activos
              </p>
              <p className="mt-1 text-xl font-bold text-slate-100 sm:text-2xl">{kpis.choferesActivos}</p>
            </div>
            <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-2.5 shadow-sm sm:p-4">
              <Truck className="h-4 w-4 text-blue-400 sm:h-5 sm:w-5" aria-hidden="true" />
              <p className="mt-2 text-[9px] font-bold uppercase tracking-wider text-slate-500 sm:mt-3 sm:text-[10px]">
                Unidades asignadas
              </p>
              <p className="mt-1 text-xl font-bold text-slate-100 sm:text-2xl">{kpis.unidadesAsignadas}</p>
            </div>
            <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-2.5 shadow-sm sm:p-4">
              <Truck className="h-4 w-4 text-slate-400 sm:h-5 sm:w-5" aria-hidden="true" />
              <p className="mt-2 text-[9px] font-bold uppercase tracking-wider text-slate-500 sm:mt-3 sm:text-[10px]">
                Camiones sin chofer
              </p>
              <p className="mt-1 text-xl font-bold text-slate-100 sm:text-2xl">{kpis.camionesSinChofer}</p>
            </div>
            <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-2.5 shadow-sm sm:p-4">
              <Layers className="h-4 w-4 text-slate-400 sm:h-5 sm:w-5" aria-hidden="true" />
              <p className="mt-2 text-[9px] font-bold uppercase tracking-wider text-slate-500 sm:mt-3 sm:text-[10px]">
                Carretas sin asignar
              </p>
              <p className="mt-1 text-xl font-bold text-slate-100 sm:text-2xl">{kpis.carretasSinAsignar}</p>
            </div>
            <div className="col-span-2 min-w-0 rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 shadow-sm sm:p-4 lg:col-span-1">
              <AlertTriangle className="h-4 w-4 text-rose-400 sm:h-5 sm:w-5" aria-hidden="true" />
              <p className="mt-2 text-[9px] font-bold uppercase tracking-wider text-rose-300 sm:mt-3 sm:text-[10px]">
                Asignaciones vencidas
              </p>
              <p className="mt-1 text-xl font-bold text-rose-300 sm:text-2xl">{kpis.asignacionesVencidas}</p>
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm sm:flex-row sm:flex-wrap sm:items-center">
            <label className="relative min-w-0 flex-1 sm:min-w-[280px]">
              <span className="sr-only">Buscar por chofer, unidad o transportista</span>
              <Search
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por chofer, unidad o transportista"
                className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-10 pr-4 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
              />
            </label>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
              className="min-h-11 w-full shrink-0 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] sm:w-auto sm:min-w-[176px]"
            >
              <option value="all">Estado: Todos</option>
              <option value="activa">Activa</option>
              <option value="temporal">Temporal</option>
              <option value="vencida">Vencida</option>
            </select>
            <SearchableSelect
              value={carrierFilter}
              onChange={setCarrierFilter}
              placeholder="Transportista: Todos"
              options={[
                { value: "all", label: "Transportista: Todos" },
                ...carriersHook.carriers.map((carrier) => ({
                  value: carrier.supabaseId,
                  label: carrier.nombre,
                  searchText: carrier.id_transportista,
                })),
              ]}
              wrapperClassName="relative w-full min-w-0 shrink-0 sm:w-56"
              className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            />
          </div>

          {isEmpty ? (
            <div className="flex min-h-[280px] items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-900 p-6 text-center">
              <div>
                <Truck className="mx-auto h-9 w-9 text-slate-500" aria-hidden="true" />
                <h2 className="mt-4 text-lg font-bold text-slate-200">
                  No hay asignaciones de flota registradas
                </h2>
                {canManage && (
                  <button
                    type="button"
                    onClick={openModal}
                    className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#971d75] px-5 text-xs font-bold text-white transition-colors hover:bg-[#801862] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Nueva asignación
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900 shadow-sm sm:block">
                <table className="w-full min-w-[1100px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-5 py-4">Chofer</th>
                      <th className="px-5 py-4">DNI / ID</th>
                      <th className="px-5 py-4">Transportista</th>
                      <th className="px-5 py-4">Unidad</th>
                      <th className="px-5 py-4">Trailer</th>
                      <th className="px-5 py-4 text-center">Estado</th>
                      <th className="px-5 py-4">Vigencia</th>
                      <th className="px-5 py-4 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 text-xs">
                    {filteredAssignments.map((assignment) => {
                      const driver = driversById.get(assignment.driverId);
                      const carrier = carriersById.get(assignment.carrierId);
                      const fleetUnit = fleetUnitsById.get(assignment.fleetUnitId);
                      const trailer = assignment.trailerId
                        ? trailersById.get(assignment.trailerId)
                        : undefined;
                      const status = fleetAssignmentStatus(assignment);
                      const canFinalize = status !== "vencida";
                      const endReasonLabel = fleetAssignmentEndReasonLabel(assignment.endReason);

                      return (
                        <tr key={assignment.supabaseId} className="transition-colors hover:bg-slate-800/40">
                          <td className="px-5 py-4">
                            <p className="font-bold text-slate-200">
                              {driver?.nombreCompleto ?? "Chofer no disponible"}
                            </p>
                            <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                              {driver?.codigo ?? "—"}
                            </p>
                            {assignment.reactivatedFromAssignmentId && (
                              <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-blue-400">
                                <History className="h-3 w-3" aria-hidden="true" />
                                Vínculo reactivado
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-4 font-mono text-slate-400">
                            {driver?.numeroDocumento ?? "—"}
                          </td>
                          <td className="px-5 py-4 text-slate-300">
                            {carrier?.nombre ?? "Transportista no disponible"}
                          </td>
                          <td className="px-5 py-4">
                            <p className="font-semibold text-slate-200">
                              {fleetUnit?.codigo ?? "—"} · {fleetUnit?.placa ?? "—"}
                            </p>
                          </td>
                          <td className="px-5 py-4 text-slate-400">
                            {trailer ? `${trailer.codigo} · ${trailer.placa ?? "—"}` : "Sin carreta"}
                          </td>
                          <td className="px-5 py-4 text-center">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase ${fleetAssignmentStatusClasses(status)}`}
                            >
                              {fleetAssignmentStatusLabel(status)}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-slate-400">
                            <p>{formatAssignmentDate(assignment.startDate)}</p>
                            <p className="mt-0.5 text-[10px] text-slate-500">
                              {formatAssignmentDate(assignment.endDate)}
                            </p>
                            {endReasonLabel && (
                              <p className="mt-0.5 text-[10px] text-slate-500">
                                Motivo: {endReasonLabel}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-4 text-right">
                            {canManage && status === "vencida" && (
                              <button
                                type="button"
                                onClick={() => openReactivateModal(assignment)}
                                disabled={assignmentsHook.isMutating}
                                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-700 px-3 text-[11px] font-bold text-slate-300 transition-colors hover:border-blue-500/60 hover:text-blue-300 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                              >
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                Reactivar vínculo
                              </button>
                            )}
                            {canManage && canFinalize && (
                              <button
                                type="button"
                                onClick={() => openFinalizeModal(assignment)}
                                disabled={assignmentsHook.isMutating}
                                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-700 px-3 text-[11px] font-bold text-slate-300 transition-colors hover:border-rose-500/60 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                              >
                                Finalizar asignación
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-3 sm:hidden">
                {filteredAssignments.map((assignment) => {
                  const driver = driversById.get(assignment.driverId);
                  const carrier = carriersById.get(assignment.carrierId);
                  const fleetUnit = fleetUnitsById.get(assignment.fleetUnitId);
                  const trailer = assignment.trailerId
                    ? trailersById.get(assignment.trailerId)
                    : undefined;
                  const status = fleetAssignmentStatus(assignment);
                  const canFinalize = status !== "vencida";
                  const endReasonLabel = fleetAssignmentEndReasonLabel(assignment.endReason);

                  return (
                    <div
                      key={assignment.supabaseId}
                      className="min-w-0 rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-bold text-slate-200">
                            {driver?.nombreCompleto ?? "Chofer no disponible"}
                          </p>
                          <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                            {driver?.codigo ?? "—"}
                          </p>
                        </div>
                        <span
                          className={`inline-flex shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase ${fleetAssignmentStatusClasses(status)}`}
                        >
                          {fleetAssignmentStatusLabel(status)}
                        </span>
                      </div>

                      {assignment.reactivatedFromAssignmentId && (
                        <p className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-blue-400">
                          <History className="h-3 w-3" aria-hidden="true" />
                          Vínculo reactivado
                        </p>
                      )}

                      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
                        <div className="min-w-0">
                          <dt className="text-slate-500">Unidad</dt>
                          <dd className="mt-0.5 truncate font-semibold text-slate-200">
                            {fleetUnit?.codigo ?? "—"} · {fleetUnit?.placa ?? "—"}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-slate-500">Carreta</dt>
                          <dd className="mt-0.5 truncate text-slate-300">
                            {trailer ? `${trailer.codigo} · ${trailer.placa ?? "—"}` : "Sin carreta"}
                          </dd>
                        </div>
                        <div className="col-span-2 min-w-0">
                          <dt className="text-slate-500">Transportista</dt>
                          <dd className="mt-0.5 truncate text-slate-300">
                            {carrier?.nombre ?? "Transportista no disponible"}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-slate-500">Inicio</dt>
                          <dd className="mt-0.5 text-slate-300">
                            {formatAssignmentDate(assignment.startDate)}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-slate-500">Fin</dt>
                          <dd className="mt-0.5 text-slate-300">
                            {formatAssignmentDate(assignment.endDate)}
                          </dd>
                        </div>
                        {endReasonLabel && (
                          <div className="col-span-2 min-w-0">
                            <dt className="text-slate-500">Motivo</dt>
                            <dd className="mt-0.5 truncate text-slate-300">{endReasonLabel}</dd>
                          </div>
                        )}
                      </dl>

                      {canManage && (status === "vencida" || canFinalize) && (
                        <div className="mt-3.5 flex flex-wrap gap-2 border-t border-slate-800 pt-3.5">
                          {status === "vencida" && (
                            <button
                              type="button"
                              onClick={() => openReactivateModal(assignment)}
                              disabled={assignmentsHook.isMutating}
                              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-700 px-3 text-[11px] font-bold text-slate-300 transition-colors hover:border-blue-500/60 hover:text-blue-300 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              Reactivar vínculo
                            </button>
                          )}
                          {canFinalize && (
                            <button
                              type="button"
                              onClick={() => openFinalizeModal(assignment)}
                              disabled={assignmentsHook.isMutating}
                              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-700 px-3 text-[11px] font-bold text-slate-300 transition-colors hover:border-rose-500/60 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                            >
                              Finalizar asignación
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {isInitialLoading && (
        <div
          role="status"
          className="flex min-h-[320px] items-center justify-center rounded-2xl border border-slate-800 bg-slate-900"
        >
          <div className="text-center">
            <RefreshCw className="mx-auto h-7 w-7 animate-spin text-[#d455a9]" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-slate-300">
              Cargando flota…
            </p>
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
            <h2 className="mt-4 text-lg font-bold text-slate-100">
              No se pudo cargar Gestión de Flota
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">
              {loadError?.message}
            </p>
            <button
              type="button"
              onClick={refreshAll}
              className="mt-5 min-h-11 rounded-xl bg-[#971d75] px-5 text-xs font-bold text-white transition-colors hover:bg-[#801862] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            >
              Reintentar
            </button>
          </div>
        </div>
      )}

      {isModalOpen && (
        <NewFleetAssignmentModal
          drivers={driversHook.drivers}
          carriers={carriersHook.carriers}
          fleetUnits={fleetUnitsHook.fleetUnits}
          trailers={trailersHook.trailers}
          activeDriverIds={activeDriverIds}
          activeFleetUnitIds={activeFleetUnitIds}
          activeTrailerIds={activeTrailerIds}
          isSaving={assignmentsHook.isMutating}
          submitError={submitError}
          onCancel={closeModal}
          onSubmit={submitNewAssignment}
        />
      )}

      {finalizeTarget && (
        <FinalizeAssignmentModal
          driverLabel={
            driversById.get(finalizeTarget.driverId)?.nombreCompleto ?? "Chofer no disponible"
          }
          fleetUnitLabel={
            fleetUnitsById.get(finalizeTarget.fleetUnitId)?.codigo ?? "Unidad no disponible"
          }
          isSaving={assignmentsHook.isMutating}
          submitError={finalizeError}
          onCancel={closeFinalizeModal}
          onSubmit={submitFinalizeAssignment}
        />
      )}

      {reactivateTarget && (
        <ReactivateAssignmentModal
          historicalAssignment={reactivateTarget}
          driverLabel={
            driversById.get(reactivateTarget.driverId)?.nombreCompleto ?? "Chofer no disponible"
          }
          fleetUnitLabel={
            fleetUnitsById.get(reactivateTarget.fleetUnitId)?.codigo ?? "Unidad no disponible"
          }
          trailerLabel={
            reactivateTarget.trailerId
              ? (trailersById.get(reactivateTarget.trailerId)?.codigo ?? null)
              : null
          }
          isMutating={assignmentsHook.isMutating}
          onCancel={closeReactivateModal}
          onReactivate={assignmentsHook.reactivate}
          onSuccess={(result) => {
            setReactivateTarget(null);
            const driverName =
              driversById.get(result.assignment.driverId)?.nombreCompleto ?? "El chofer";
            const fleetUnitLabel =
              fleetUnitsById.get(result.assignment.fleetUnitId)?.codigo ?? "la unidad";
            const trailerLabel = result.assignment.trailerId
              ? trailersById.get(result.assignment.trailerId)?.codigo
              : null;
            showCreationSuccess({
              title: "Vínculo reactivado correctamente",
              message: `${driverName} vuelve a estar asignado a ${fleetUnitLabel}${trailerLabel ? ` / ${trailerLabel}` : ""}.`,
            });
          }}
        />
      )}
    </div>
  );
}
