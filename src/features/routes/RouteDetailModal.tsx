import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Ban, MapPin, Pencil, RefreshCw, X } from "lucide-react";
import type { AuthUser } from "../../types";
import { isProgrammer } from "../../config/roles";
import type { RouteDetail, RouteOperationalStatus } from "../../types/routesCloud";
import { useCreationSuccess } from "../../components/creationSuccess/CreationSuccessContext";
import { FarmMediaGallery } from "../farms/FarmMediaGallery";
import { FarmMap } from "../../components/FarmMap";
import { annulRoute, cancelRoute, getRouteDetail } from "./routesRepository";
import { canAnnulRoutes, canCancelRoutes, canViewRoutes } from "./routePermissions";
import { getRouteCompletionLocation } from "./routeCompletionLocation";
import { normalizeRouteRepositoryError, RouteRepositoryError } from "./routesRepositorySupport";
import {
  displayOrDash,
  formatCrateCapacity,
  formatDistanceKm,
  formatMaxPayloadKg,
  formatMinutes,
  formatPricePerKg,
  formatRouteDate,
  formatRouteTimestamp,
  formatWeightKg,
  priceCategoryLabel,
  routeEventTypeLabel,
  routeStatusLabel,
  routeVehicleTypeLabel,
} from "./routeUiAdapters";
import { sortByProductPriority } from "../products/productPriorityOrder";
import { buildRouteEtaDisplay } from "./routeEtaDisplay";

interface RouteDetailModalProps {
  routeId: string | null;
  currentUser: AuthUser | null;
  onClose: () => void;
  canEdit?: boolean;
  onEdit?: (routeId: string) => void;
  // Called after cancel_route/annul_route succeeds, so the caller (e.g. the
  // Programación T1 list) can refresh its own data - this modal already
  // reloads its own detail on success, this is only for the parent list.
  onTerminalTransition?: () => void;
}

const EDITABLE_STATUSES: ReadonlySet<RouteOperationalStatus> = new Set([
  "scheduled",
  "moving",
  "at_farm",
  "loading",
]);

// Cancelar: the Route never left origin (status scheduled). Anular: the
// Route already left origin but must be closed without completing the
// traslado (moving/at_farm/loading, and only if no actual_crates exist yet -
// enforced server-side by annul_route, not duplicated here). These sets are
// mutually exclusive by construction - a given status enables at most one.
const CANCELLABLE_STATUSES: ReadonlySet<RouteOperationalStatus> = new Set([
  "scheduled",
]);
const ANNULLABLE_STATUSES: ReadonlySet<RouteOperationalStatus> = new Set([
  "moving",
  "at_farm",
  "loading",
]);

type TerminalAction = "cancel" | "annul";

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
        {label}
      </dt>
      <dd className="mt-1 text-sm font-semibold text-slate-200">{value}</dd>
    </div>
  );
}

function LifecycleRow({
  label,
  timestamp,
}: {
  label: string;
  timestamp: string | null;
}) {
  if (!timestamp) return null;
  return (
    <div className="flex items-center justify-between border-b border-slate-800/60 py-2 text-xs last:border-0">
      <span className="text-slate-500">{label}</span>
      <span className="font-mono text-slate-300">
        {formatRouteTimestamp(timestamp)}
      </span>
    </div>
  );
}

function formatCoordinate(value: number): string {
  return value.toFixed(6);
}

export function RouteDetailModal({ routeId, currentUser, onClose, canEdit = false, onEdit, onTerminalTransition }: RouteDetailModalProps) {
  const { showSuccess: showCreationSuccess } = useCreationSuccess();
  const showFinancials = !isProgrammer(currentUser?.role);
  const [route, setRoute] = useState<RouteDetail | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<RouteRepositoryError | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);
  const mountedRef = useRef(false);
  const terminalPanelRef = useRef<HTMLDivElement>(null);

  // Cancelar/Anular ruta: inline confirmation panel state (same modal, no
  // second modal system - matches the project's existing pattern).
  const [terminalAction, setTerminalAction] = useState<TerminalAction | null>(null);
  const [terminalReason, setTerminalReason] = useState("");
  const [isSubmittingTerminal, setIsSubmittingTerminal] = useState(false);
  const [terminalError, setTerminalError] = useState<string | null>(null);
  const terminalSubmitLockRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!routeId) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [routeId]);

  useEffect(() => {
    if (!routeId) {
      setRoute(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    getRouteDetail(routeId)
      .then((detail) => {
        if (cancelled || !mountedRef.current) return;
        setRoute(detail);
      })
      .catch((caughtError: unknown) => {
        if (cancelled || !mountedRef.current) return;
        setError(normalizeRouteRepositoryError(caughtError));
      })
      .finally(() => {
        if (cancelled || !mountedRef.current) return;
        setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [routeId]);

  // Closing/reopening the modal on a different Route must not leak the
  // cancel/anular panel or a stale reason/error from the previous one.
  useEffect(() => {
    setTerminalAction(null);
    setTerminalReason("");
    setTerminalError(null);
  }, [routeId]);

  // The panel renders at the top of a potentially long, already-scrolled
  // detail body - without this it can open entirely out of the viewport.
  useEffect(() => {
    if (!terminalAction) return;
    terminalPanelRef.current?.scrollIntoView({ block: "nearest" });
  }, [terminalAction]);

  // Re-fetches the Route detail in place after cancel_route/annul_route
  // succeeds, so the modal never keeps showing the pre-transition status,
  // Chofer or available actions (no stale data left on screen).
  const reloadRoute = async () => {
    if (!routeId) return;
    try {
      const detail = await getRouteDetail(routeId);
      if (mountedRef.current) setRoute(detail);
    } catch (caughtError: unknown) {
      if (mountedRef.current) setError(normalizeRouteRepositoryError(caughtError));
    }
  };

  const submitTerminalTransition = async () => {
    if (!route || !terminalAction || terminalSubmitLockRef.current) return;
    const reason = terminalReason.trim();
    if (reason.length === 0) {
      setTerminalError(
        terminalAction === "cancel"
          ? "Debe indicar un motivo de cancelación."
          : "Debe indicar un motivo de anulación.",
      );
      return;
    }
    terminalSubmitLockRef.current = true;
    setIsSubmittingTerminal(true);
    setTerminalError(null);
    try {
      const requestId = crypto.randomUUID();
      if (terminalAction === "cancel") {
        await cancelRoute({
          requestId,
          routeId: route.supabaseId,
          expectedRouteVersion: route.version,
          cancelReason: reason,
        });
      } else {
        await annulRoute({
          requestId,
          routeId: route.supabaseId,
          expectedRouteVersion: route.version,
          annulReason: reason,
        });
      }
      // Captured before resetting terminalAction below, so the toast copy
      // reflects the action that actually just succeeded.
      const completedAction = terminalAction;
      setTerminalAction(null);
      setTerminalReason("");
      await reloadRoute();
      onTerminalTransition?.();
      showCreationSuccess(
        completedAction === "cancel"
          ? {
              title: "Ruta cancelada correctamente",
              message: "La ruta fue cancelada correctamente.",
            }
          : {
              title: "Ruta anulada correctamente",
              message: "La ruta fue anulada correctamente.",
            },
      );
    } catch (caughtError: unknown) {
      const normalized =
        caughtError instanceof RouteRepositoryError
          ? caughtError
          : normalizeRouteRepositoryError(caughtError);
      setTerminalError(normalized.message);
    } finally {
      terminalSubmitLockRef.current = false;
      setIsSubmittingTerminal(false);
    }
  };

  useEffect(() => {
    if (!routeId) return;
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
        if (!isSubmittingTerminal) onClose();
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
  }, [onClose, routeId, isSubmittingTerminal]);

  if (!routeId) return null;

  const isCancellable = Boolean(
    route && canCancelRoutes(currentUser) && CANCELLABLE_STATUSES.has(route.status),
  );
  const isAnnullable = Boolean(
    route && canAnnulRoutes(currentUser) && ANNULLABLE_STATUSES.has(route.status),
  );
  const completionLocation = route ? getRouteCompletionLocation(route.events) : null;
  const visibleLines = route
    ? sortByProductPriority<RouteDetail["lines"][number]>(
        route.lines,
        (line) => line.productName,
      )
    : [];
  const canViewCompletionLocation = canViewRoutes(currentUser);
  const etaDisplay = route
    ? buildRouteEtaDisplay({
        effectiveAt: route.estimatedDestinationArrivalEffectiveAt,
        t1At: route.estimatedDestinationArrivalT1At,
        driverAt: route.estimatedDestinationArrivalDriverAt,
      })
    : null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmittingTerminal) onClose();
      }}
    >
      <div className="flex min-h-full items-start justify-center sm:items-center">
        <section
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="route-detail-title"
          className="flex max-h-[calc(100dvh-2rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
        >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-800 px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="font-mono text-xs font-bold text-[#d455a9]">
              {route?.code ?? "—"}
            </p>
            <h2
              id="route-detail-title"
              className="mt-1 text-lg font-bold text-slate-100"
            >
              Detalle de Ruta
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Información confirmada · Solo lectura
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {canEdit && route && EDITABLE_STATUSES.has(route.status) && onEdit && (
              <button
                type="button"
                onClick={() => onEdit(route.supabaseId)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#971d75]/40 bg-[#971d75]/10 px-4 text-xs font-bold text-[#e17cbd] transition-colors hover:bg-[#971d75]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Editar ruta
              </button>
            )}
            {isCancellable && (
              <button
                type="button"
                onClick={() => {
                  setTerminalError(null);
                  setTerminalReason("");
                  setTerminalAction("cancel");
                }}
                disabled={isSubmittingTerminal}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 text-xs font-bold text-rose-300 transition-colors hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
              >
                <Ban className="h-4 w-4" aria-hidden="true" />
                Cancelar ruta
              </button>
            )}
            {isAnnullable && (
              <button
                type="button"
                onClick={() => {
                  setTerminalError(null);
                  setTerminalReason("");
                  setTerminalAction("annul");
                }}
                disabled={isSubmittingTerminal}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 text-xs font-bold text-rose-300 transition-colors hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
              >
                <Ban className="h-4 w-4" aria-hidden="true" />
                Anular ruta
              </button>
            )}
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              disabled={isSubmittingTerminal}
              aria-label="Cerrar detalle"
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {isLoading && (
            <div className="flex items-center justify-center gap-3 py-16 text-sm text-slate-400">
              <RefreshCw className="h-5 w-5 animate-spin" aria-hidden="true" />
              Cargando detalle de la Ruta…
            </div>
          )}

          {!isLoading && error && (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-10 text-center">
              <AlertTriangle className="h-8 w-8 text-red-400" aria-hidden="true" />
              <p className="text-sm font-semibold text-red-300">
                {error.message}
              </p>
            </div>
          )}

          {!isLoading && !error && route && terminalAction && (
            <div
              ref={terminalPanelRef}
              role="alertdialog"
              aria-labelledby="route-terminal-title"
              className="mb-5 rounded-xl border border-rose-500/40 bg-rose-500/5 p-4"
            >
              <h3 id="route-terminal-title" className="text-sm font-bold text-rose-300">
                {terminalAction === "cancel"
                  ? `Cancelar ruta ${route.code}`
                  : `Anular ruta ${route.code}`}
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                {terminalAction === "cancel"
                  ? "Esta acción retirará la ruta de la programación y notificará al chofer asignado. La ruta y su historial se conservan."
                  : "Esta acción cerrará la ruta sin completar el traslado y notificará al chofer asignado. La ruta y su historial se conservan."}
              </p>
              <label className="mt-3 block">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {terminalAction === "cancel" ? "Motivo de cancelación" : "Motivo de anulación"}
                </span>
                <textarea
                  value={terminalReason}
                  onChange={(event) => {
                    setTerminalReason(event.target.value);
                    setTerminalError(null);
                  }}
                  rows={2}
                  disabled={isSubmittingTerminal}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 disabled:cursor-not-allowed disabled:opacity-60"
                  placeholder="Explique brevemente el motivo…"
                />
              </label>
              {terminalError && (
                <p role="alert" className="mt-2 text-xs text-rose-300">
                  {terminalError}
                </p>
              )}
              <div className="mt-3 flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setTerminalAction(null);
                    setTerminalReason("");
                    setTerminalError(null);
                  }}
                  disabled={isSubmittingTerminal}
                  className="min-h-11 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                >
                  Volver
                </button>
                <button
                  type="button"
                  onClick={() => void submitTerminalTransition()}
                  disabled={isSubmittingTerminal || terminalReason.trim().length === 0}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-rose-600 px-5 text-xs font-bold text-white transition-colors hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                >
                  {isSubmittingTerminal && (
                    <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  {terminalAction === "cancel" ? "Confirmar cancelación" : "Confirmar anulación"}
                </button>
              </div>
            </div>
          )}

          {!isLoading && !error && route && (
            <div className="space-y-5">
              {/* Bloque 1 — Ruta */}
              <dl className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-slate-950/50 p-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Código" value={route.code} />
                <Field label="Estado" value={routeStatusLabel(route.status)} />
                <Field label="Fecha" value={formatRouteDate(route.routeDate)} />
                <Field label="Orden de salida" value={`#${route.departureOrder}`} />
                <Field label="Origen" value={route.origin} />
                <Field label="Destino" value={route.destination} />
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Llegada estimada al destino
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-200">
                    {etaDisplay?.effective ?? "—"}
                  </dd>
                  {etaDisplay?.sourceLabel && (
                    <div className="mt-1 text-xs text-slate-500">
                      <p>{etaDisplay.sourceLabel}</p>
                      {etaDisplay.source === "driver_override" && (
                        <div className="mt-1 space-y-0.5">
                          <p>Programada por T1: {etaDisplay.t1}</p>
                          <p>Chofer: {etaDisplay.driver}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                <Field label="Pedido" value={route.purchaseOrderCode} />
                <Field label="Versión" value={String(route.version)} />
              </dl>

              {!EDITABLE_STATUSES.has(route.status) && (
                <p className="text-xs font-semibold text-slate-500">
                  Ruta finalizada — solo lectura.
                </p>
              )}

              {/* Bloque 2 — Origen comercial */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Origen comercial
                </h3>
                <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Proveedor" value={route.supplierName} />
                  <Field label="Granja" value={route.farmName} />
                  <Field label="Zona" value={route.farmZone} />
                  <Field
                    label="Categoría de precio"
                    value={priceCategoryLabel(route.defaultPriceCategory)}
                  />
                </dl>
              </div>

              {/* Bloque 3 — Transporte */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Transporte
                </h3>
                <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Transportista" value={route.carrierName ?? "Por definir"} />
                  <Field label="Chofer" value={displayOrDash(route.driverName)} />
                  <Field
                    label="Tipo de vehículo"
                    value={routeVehicleTypeLabel(route.vehicleType)}
                  />
                  <Field
                    label="Unidad"
                    value={displayOrDash(route.fleetUnitPlate)}
                  />
                </dl>

                <dl className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-800 pt-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field
                    label="Capacidad de la unidad"
                    value={
                      route.vehicleType === "tractor"
                        ? "Sin capacidad propia (tracto)"
                        : [
                            route.fleetUnitCapacityCrates !== null
                              ? `${route.fleetUnitCapacityCrates} jabas`
                              : null,
                            route.fleetUnitMaxPayloadKg !== null
                              ? formatMaxPayloadKg(route.fleetUnitMaxPayloadKg)
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "No definida"
                    }
                  />
                  <Field
                    label="Trailer"
                    value={displayOrDash(route.trailerPlate)}
                  />
                  <Field
                    label="Capacidad de la carreta"
                    value={
                      route.trailerId
                        ? [
                            route.trailerCapacityCrates !== null
                              ? `${route.trailerCapacityCrates} jabas`
                              : null,
                            route.trailerMaxPayloadKg !== null
                              ? formatMaxPayloadKg(route.trailerMaxPayloadKg)
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "No definida"
                        : "Sin carreta"
                    }
                  />
                  <Field
                    label="Capacidad efectiva"
                    value={
                      route.effectiveCapacityCrates !== null ||
                      route.effectiveMaxPayloadKg !== null
                        ? [
                            route.effectiveCapacityCrates !== null
                              ? `${route.effectiveCapacityCrates} jabas`
                              : null,
                            route.effectiveMaxPayloadKg !== null
                              ? formatMaxPayloadKg(route.effectiveMaxPayloadKg)
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")
                        : "No evaluada"
                    }
                  />
                </dl>

                <dl className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-800 pt-4 sm:grid-cols-2">
                  <Field
                    label="Jabas asignadas"
                    value={formatCrateCapacity(
                      route.assignedCratesTotal,
                      route.effectiveCapacityCrates,
                    )}
                  />
                  <Field
                    label="Carga programada"
                    value={
                      route.plannedLoadWeightKg !== null
                        ? `${formatWeightKg(route.plannedLoadWeightKg)}${
                            route.effectiveMaxPayloadKg !== null
                              ? ` / ${formatMaxPayloadKg(route.effectiveMaxPayloadKg)}`
                              : ""
                          }`
                        : "No evaluada"
                    }
                  />
                </dl>

                {(route.capacityCratesExceeded === true ||
                  route.capacityWeightExceeded === true) && (
                  <div className="mt-3 space-y-1">
                    {route.capacityCratesExceeded === true && (
                      <div className="flex items-center gap-2 text-xs font-bold text-red-400">
                        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        La carga asignada excede la capacidad de jabas.
                      </div>
                    )}
                    {route.capacityWeightExceeded === true && (
                      <div className="flex items-center gap-2 text-xs font-bold text-red-400">
                        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        La carga planificada excede la capacidad de peso.
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Bloque 4b — Referencia de granja (solo texto, sin mapa ni notas para T1/Admin) */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Referencia de granja
                </h3>
                <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field
                    label="Ubicación"
                    value={
                      route.farmReference?.latitude != null && route.farmReference.longitude != null
                        ? `${route.farmReference.latitude.toFixed(6)}, ${route.farmReference.longitude.toFixed(6)}`
                        : "No registrada"
                    }
                  />
                  <Field
                    label="Tiempo ida (ref.)"
                    value={formatMinutes(route.farmReference?.estimatedOutboundMinutes ?? null)}
                  />
                  <Field
                    label="Distancia ida (ref.)"
                    value={formatDistanceKm(route.farmReference?.outboundDistanceKm ?? null)}
                  />
                  <Field
                    label="Tiempo vuelta (ref.)"
                    value={formatMinutes(route.farmReference?.estimatedReturnMinutes ?? null)}
                  />
                  <Field
                    label="Distancia vuelta (ref.)"
                    value={formatDistanceKm(route.farmReference?.returnDistanceKm ?? null)}
                  />
                </dl>
                <div className="mt-4 border-t border-slate-800 pt-4">
                  <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Fotografías de referencia
                  </h4>
                  <div className="mt-2">
                    <FarmMediaGallery items={route.farmReference?.media ?? []} />
                  </div>
                </div>
              </div>

              {/* Bloque 5 — Observaciones */}
              {route.observations && (
                <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Observaciones
                  </h3>
                  <p className="mt-2 text-sm text-slate-300">
                    {route.observations}
                  </p>
                </div>
              )}

              {/* Líneas */}
              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full min-w-[960px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-4 py-3">Producto</th>
                      <th className="px-4 py-3 text-right">Pedidas</th>
                      <th className="px-4 py-3 text-right">Asignadas</th>
                      <th className="px-4 py-3 text-right">Reales</th>
                      <th className="px-4 py-3 text-right">Aves/jaba</th>
                      <th className="px-4 py-3 text-right">Peso planificado</th>
                      <th className="px-4 py-3 text-right">Peso real</th>
                      <th className="px-4 py-3 text-center">Categoría</th>
                      {showFinancials && (
                        <th className="px-4 py-3 text-right">Precio/kg</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {route.lines.length === 0 && (
                      <tr>
                        <td
                          colSpan={showFinancials ? 9 : 8}
                          className="px-4 py-6 text-center text-slate-500"
                        >
                          Esta Ruta no tiene líneas asignadas.
                        </td>
                      </tr>
                    )}
                    {visibleLines.map((line) => (
                      <tr key={line.supabaseId}>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-200">
                            {line.productName}
                          </p>
                          <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                            {line.productCode}
                          </p>
                          {line.observations && (
                            <p className="mt-1 text-[11px] text-slate-500">
                              {line.observations}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-300">
                          {line.orderedCrates}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-200">
                          {line.assignedCrates}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-300">
                          {line.actualCrates}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-300">
                          {line.birdsPerCrate}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-300">
                          {formatWeightKg(line.plannedAverageWeightKg)}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-300">
                          {formatWeightKg(line.actualAverageWeightKg)}
                        </td>
                        <td className="px-4 py-3 text-center text-slate-300">
                          {priceCategoryLabel(line.priceCategory)}
                        </td>
                        {showFinancials && (
                          <td className="px-4 py-3 text-right font-semibold text-emerald-400">
                            {formatPricePerKg(line.pricePerKg ?? 0)}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {canViewCompletionLocation && (
                <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Ubicación de cierre
                  </h3>
                  {completionLocation ? (
                    <>
                      <div className="mt-3 inline-flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-300">
                        <MapPin className="h-4 w-4" aria-hidden="true" />
                        Ubicación registrada
                      </div>
                      <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <Field
                          label="Capturada"
                          value={formatRouteTimestamp(completionLocation.capturedAt)}
                        />
                        <Field
                          label="Precisión"
                          value={`${completionLocation.accuracyM} m`}
                        />
                        <Field
                          label="Latitud"
                          value={formatCoordinate(completionLocation.latitude)}
                        />
                        <Field
                          label="Longitud"
                          value={formatCoordinate(completionLocation.longitude)}
                        />
                      </dl>
                      <div className="mt-4">
                        <FarmMap
                          latitude={completionLocation.latitude}
                          longitude={completionLocation.longitude}
                          readOnly
                          ariaLabel="Mapa de ubicación de cierre de ruta"
                          heightClassName="h-64"
                        />
                      </div>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${completionLocation.latitude},${completionLocation.longitude}`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#971d75]/40 bg-[#971d75]/10 px-4 text-xs font-bold text-[#e17cbd] transition-colors hover:bg-[#971d75]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                      >
                        <MapPin className="h-4 w-4" aria-hidden="true" />
                        Ver en mapa
                      </a>
                    </>
                  ) : (
                    <p className="mt-3 text-sm text-slate-400">
                      No se registró ubicación para esta ruta.
                    </p>
                  )}
                </div>
              )}

              {/* Ciclo de vida (secundario) */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Hitos de ciclo de vida
                </h3>
                <div className="mt-2">
                  <LifecycleRow label="Salida de origen" timestamp={route.departedOriginAt} />
                  <LifecycleRow label="Llegada a granja" timestamp={route.arrivedFarmAt} />
                  <LifecycleRow label="Inicio de carga" timestamp={route.loadingStartedAt} />
                  <LifecycleRow label="Fin de carga" timestamp={route.loadingCompletedAt} />
                  <LifecycleRow label="Salida de granja" timestamp={route.departedFarmAt} />
                  <LifecycleRow label="Llegada a destino" timestamp={route.arrivedDestinationAt} />
                  <LifecycleRow label="Completada" timestamp={route.completedAt} />
                  <LifecycleRow label="Cancelada" timestamp={route.cancelledAt} />
                  <LifecycleRow label="Anulada" timestamp={route.annulledAt} />
                </div>
                {route.cancelReason && (
                  <p className="mt-2 text-xs text-slate-400">
                    Motivo de cancelación: {route.cancelReason}
                  </p>
                )}
                {route.annulReason && (
                  <p className="mt-2 text-xs text-slate-400">
                    Motivo de anulación: {route.annulReason}
                  </p>
                )}
              </div>

              {/* Historial de eventos */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Historial
                </h3>
                <ul className="mt-3 space-y-2">
                  {route.events.map((event) => (
                    <li
                      key={event.supabaseId}
                      className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/60 pb-2 text-xs last:border-0"
                    >
                      <div>
                        <span className="font-semibold text-slate-200">
                          {routeEventTypeLabel(event.eventType)}
                        </span>
                        {event.fromStatus && event.toStatus && (
                          <span className="ml-2 text-slate-500">
                            {routeStatusLabel(
                              event.fromStatus as RouteDetail["status"],
                            )}{" "}
                            → {routeStatusLabel(event.toStatus as RouteDetail["status"])}
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-slate-500">
                        {formatRouteTimestamp(event.occurredAt)} · v{event.routeVersion}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
        </section>
      </div>
    </div>,
    document.body,
  );
}
