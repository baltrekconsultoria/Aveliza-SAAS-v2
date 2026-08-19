import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, ChevronDown, ChevronUp, MapPin, Pencil, RefreshCw, Send, X } from "lucide-react";
import type { DriverRouteDetail } from "../../types/driverRoutesCloud";
import type { DriverTransitionOutcome } from "./driverRoutesRepository";
import { FarmMap } from "../../components/FarmMap";
import { FarmMediaGallery } from "../farms/FarmMediaGallery";
import { FarmMediaUploadForm } from "../farms/FarmMediaUploadForm";
import { uploadFarmReferenceMedia } from "../farms/farmMediaRepository";
import {
  addFarmNote,
  arriveAtFarm,
  completeRoute,
  getMyRouteDetail,
  startRoute,
} from "./driverRoutesRepository";
import {
  DriverRouteRepositoryError,
  normalizeDriverRouteRepositoryError,
} from "./driverRoutesRepositorySupport";
import { FinalizeLoadingModal, type FinalizeLoadingModalMode } from "./FinalizeLoadingModal";
import {
  displayOrDash,
  driverRouteStatusLabel,
  formatCrateCapacity,
  formatDistanceKm,
  formatMinutes,
  formatRouteDate,
  formatRouteTimestamp,
  formatWeightKg,
} from "./routeUiAdapters";

interface MyRouteDetailModalProps {
  routeId: string | null;
  onClose: () => void;
  onRouteMutated?: () => void;
}

type DriverActionKey = "start_route" | "arrive_at_farm" | "complete_route";

interface DriverAction {
  key: DriverActionKey;
  label: string;
  confirmMessage: string | null;
}

// Simplified flow (checkpoint DRIVER ROUTE LIFECYCLE SIMPLIFICATION):
// scheduled -> start_route -> arrive_at_farm -> [Finalizar carga, handled
// separately below since it opens a form, not a plain confirm()] ->
// completed. "at_farm" intentionally returns no action here - the Driver's
// only move from there is the finalize-and-complete button. The
// moving+departedFarmAt branch is legacy-only: it can never be produced by
// the new flow (which never sets departed_farm_at), but is kept so a Route
// that was already in that exact in-flight state before this migration can
// still be closed out.
function primaryDriverAction(route: DriverRouteDetail): DriverAction | null {
  if (route.status === "scheduled") {
    return { key: "start_route", label: "Iniciar ruta", confirmMessage: "¿Confirmas el inicio de esta Ruta?" };
  }
  if (route.status === "moving" && !route.departedFarmAt) {
    return {
      key: "arrive_at_farm",
      label: "Llegué a granja",
      confirmMessage: "¿Confirmas tu llegada a la granja?",
    };
  }
  if (route.status === "moving" && route.departedFarmAt) {
    return {
      key: "complete_route",
      label: "Finalizar ruta",
      confirmMessage: "¿Confirmas que llegaste al destino y deseas cerrar la Ruta?",
    };
  }
  return null;
}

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

function LifecycleRow({ label, timestamp }: { label: string; timestamp: string | null }) {
  if (!timestamp) return null;
  return (
    <div className="flex items-center justify-between border-b border-slate-800/60 py-2 text-xs last:border-0">
      <span className="text-slate-500">{label}</span>
      <span className="font-mono text-slate-300">{formatRouteTimestamp(timestamp)}</span>
    </div>
  );
}

export function MyRouteDetailModal({ routeId, onClose, onRouteMutated }: MyRouteDetailModalProps) {
  const [route, setRoute] = useState<DriverRouteDetail | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<DriverRouteRepositoryError | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [mutationQueuedMessage, setMutationQueuedMessage] = useState<string | null>(null);
  const [isRouteFromCache, setIsRouteFromCache] = useState(false);
  const [routeCachedAt, setRouteCachedAt] = useState<number | null>(null);
  const [finalizeLoadingMode, setFinalizeLoadingMode] = useState<FinalizeLoadingModalMode | null>(null);
  const [noteText, setNoteText] = useState("");
  const [isAddingNote, setIsAddingNote] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  // Closed by default (PROBLEMA 1). hasFarmReferenceOpenedOnce gates when the
  // map/photos/notes body first mounts at all (real lazy load, not just a
  // CSS hide - PROBLEMA 2/lazy-load fix), and stays true after the first
  // expand so collapsing and reopening within the same modal session reuses
  // already-resolved signed URLs instead of refetching them.
  const [isFarmReferenceOpen, setIsFarmReferenceOpen] = useState(false);
  const [hasFarmReferenceOpenedOnce, setHasFarmReferenceOpenedOnce] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);
  const mountedRef = useRef(false);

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

  const reloadRoute = useCallback(async (targetRouteId: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const { detail, isFromCache, cachedAt } = await getMyRouteDetail(targetRouteId);
      if (!mountedRef.current) return;
      setRoute(detail);
      setIsRouteFromCache(isFromCache);
      setRouteCachedAt(cachedAt);
    } catch (caughtError: unknown) {
      if (!mountedRef.current) return;
      setError(
        caughtError instanceof DriverRouteRepositoryError
          ? caughtError
          : normalizeDriverRouteRepositoryError(caughtError),
      );
    } finally {
      if (mountedRef.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!routeId) {
      setRoute(null);
      setError(null);
      setMutationError(null);
      setMutationQueuedMessage(null);
      setIsRouteFromCache(false);
      setRouteCachedAt(null);
      setFinalizeLoadingMode(null);
      setNoteText("");
      setNoteError(null);
      setIsFarmReferenceOpen(false);
      setHasFarmReferenceOpenedOnce(false);
      return;
    }
    void reloadRoute(routeId);
  }, [routeId, reloadRoute]);

  // Test D: if the modal was opened while showing a cached snapshot and
  // connectivity comes back, recover the real Cloud state automatically -
  // no manual refresh required.
  useEffect(() => {
    if (!routeId) return;
    const handleOnline = () => void reloadRoute(routeId);
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [routeId, reloadRoute]);

  const handleAddNote = useCallback(async () => {
    if (!route) return;
    const trimmedNote = noteText.trim();
    if (!trimmedNote) {
      setNoteError("Escribe una indicación antes de guardar.");
      return;
    }
    setNoteError(null);
    setIsAddingNote(true);
    try {
      await addFarmNote(route.supabaseId, trimmedNote);
      setNoteText("");
      await reloadRoute(route.supabaseId);
    } catch (caughtError) {
      const normalized =
        caughtError instanceof DriverRouteRepositoryError
          ? caughtError
          : normalizeDriverRouteRepositoryError(caughtError);
      setNoteError(normalized.message);
    } finally {
      setIsAddingNote(false);
    }
  }, [route, noteText, reloadRoute]);

  const handleMutationSuccess = useCallback(() => {
    if (routeId) void reloadRoute(routeId);
    onRouteMutated?.();
  }, [routeId, reloadRoute, onRouteMutated]);

  const runAction = useCallback(
    async (action: DriverAction) => {
      if (!route) return;
      if (action.confirmMessage && !window.confirm(action.confirmMessage)) return;
      setMutationError(null);
      setMutationQueuedMessage(null);
      setIsMutating(true);
      try {
        let outcome: DriverTransitionOutcome;
        switch (action.key) {
          case "start_route":
            outcome = await startRoute(route.supabaseId, route.version, route.code);
            break;
          case "arrive_at_farm":
            outcome = await arriveAtFarm(route.supabaseId, route.version, route.code);
            break;
          case "complete_route":
            outcome = await completeRoute(route.supabaseId, route.version, route.code);
            break;
        }
        if (outcome.mode === "queued") {
          setMutationQueuedMessage(
            "Guardado en este dispositivo. La información se sincronizará automáticamente cuando vuelva la conexión.",
          );
        }
        handleMutationSuccess();
      } catch (caughtError) {
        const normalized =
          caughtError instanceof DriverRouteRepositoryError
            ? caughtError
            : normalizeDriverRouteRepositoryError(caughtError);
        setMutationError(normalized.message);
      } finally {
        setIsMutating(false);
      }
    },
    [route, handleMutationSuccess],
  );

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
        if (element instanceof HTMLElement && element.getClientRects().length > 0) {
          elements.push(element);
        }
      });
      return elements;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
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
  }, [onClose, routeId]);

  if (!routeId) return null;

  return (
    <>
      {createPortal(
        <div
      className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex min-h-full items-start justify-center sm:items-center">
        <section
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="my-route-detail-title"
          className="flex max-h-[calc(100dvh-2rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
        >
          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-800 px-4 py-4 sm:px-6">
            <div className="min-w-0">
              <p className="font-mono text-xs font-bold text-[#d455a9]">
                {route?.code ?? "—"}
              </p>
              <h2 id="my-route-detail-title" className="mt-1 text-lg font-bold text-slate-100">
                Detalle de mi Ruta
              </h2>
              {isRouteFromCache && (
                <p className="mt-1 text-[11px] font-semibold text-amber-400">
                  Datos guardados en este dispositivo
                  {routeCachedAt !== null &&
                    ` · Última actualización: ${new Date(routeCachedAt).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" })}`}
                </p>
              )}
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Cerrar detalle"
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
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
                <p className="text-sm font-semibold text-red-300">{error.message}</p>
              </div>
            )}

            {!isLoading && !error && route && (
              <div className="space-y-5">
                <dl className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-slate-950/50 p-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Código" value={route.code} />
                  <Field
                    label="Estado"
                    value={driverRouteStatusLabel(route.status, route.departedFarmAt)}
                  />
                  <Field label="Fecha" value={formatRouteDate(route.routeDate)} />
                  <Field label="Orden de salida" value={`#${route.departureOrder}`} />
                  <Field label="Origen" value={route.origin} />
                  <Field label="Destino" value={route.destination} />
                  <Field label="Proveedor" value={route.supplierName} />
                  <Field label="Granja" value={`${route.farmName} · ${route.farmZone}`} />
                </dl>

                {(() => {
                  const action = primaryDriverAction(route);
                  // "loading" is kept alongside "at_farm" only so a Route
                  // already sitting in that legacy intermediate status
                  // before this migration can still be finished the same
                  // way (backend accepts both as finish_loading_and_depart's
                  // starting state).
                  const showFinalizeLoadingButton = route.status === "at_farm" || route.status === "loading";
                  const showEditActualsButton = route.status === "completed";
                  if (!action && !showFinalizeLoadingButton && !showEditActualsButton) return null;
                  return (
                    <div className="rounded-xl border border-[#971d75]/30 bg-[#971d75]/5 p-4">
                      {mutationError && (
                        <p
                          role="alert"
                          className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300"
                        >
                          {mutationError}
                        </p>
                      )}
                      {mutationQueuedMessage && (
                        <p
                          role="status"
                          className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300"
                        >
                          {mutationQueuedMessage}
                        </p>
                      )}
                      {showFinalizeLoadingButton ? (
                        <button
                          type="button"
                          onClick={() => setFinalizeLoadingMode("finalize")}
                          disabled={isMutating}
                          className="flex min-h-11 w-full items-center justify-center rounded-xl bg-[#971d75] px-4 text-xs font-bold text-white transition-colors hover:bg-[#801862] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                        >
                          Finalizar carga
                        </button>
                      ) : showEditActualsButton ? (
                        <button
                          type="button"
                          onClick={() => setFinalizeLoadingMode("editActuals")}
                          disabled={isMutating}
                          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 text-xs font-bold text-slate-200 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Editar datos reales
                        </button>
                      ) : action ? (
                        <button
                          type="button"
                          onClick={() => void runAction(action)}
                          disabled={isMutating}
                          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#971d75] px-4 text-xs font-bold text-white transition-colors hover:bg-[#801862] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                        >
                          {isMutating && <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />}
                          {action.label}
                        </button>
                      ) : null}
                    </div>
                  );
                })()}

                <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Transporte
                  </h3>
                  <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <Field label="Unidad" value={displayOrDash(route.fleetUnitPlate)} />
                    <Field label="Trailer" value={displayOrDash(route.trailerPlate)} />
                    <Field
                      label="Jabas asignadas"
                      value={formatCrateCapacity(route.assignedCratesTotal, null)}
                    />
                  </dl>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Planificación
                  </h3>
                  <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <Field label="ETA granja" value={formatMinutes(route.estimatedToFarmMinutes)} />
                    <Field
                      label="ETA destino"
                      value={formatMinutes(route.estimatedToDestinationMinutes)}
                    />
                    <Field label="Distancia" value={formatDistanceKm(route.distanceKm)} />
                  </dl>
                </div>

                {route.observations && (
                  <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      Observaciones
                    </h3>
                    <p className="mt-2 text-sm text-slate-300">{route.observations}</p>
                  </div>
                )}

                <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                  <button
                    type="button"
                    aria-expanded={isFarmReferenceOpen}
                    aria-controls="farm-reference-body"
                    onClick={() =>
                      setIsFarmReferenceOpen((current) => {
                        const next = !current;
                        if (next) setHasFarmReferenceOpenedOnce(true);
                        return next;
                      })
                    }
                    className="flex min-h-11 w-full items-center justify-between gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                  >
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      Referencia de granja
                    </h3>
                    <span className="flex items-center gap-1 text-xs font-bold text-[#e17cbd]">
                      {isFarmReferenceOpen ? "Ocultar" : "Ver referencia"}
                      {isFarmReferenceOpen ? (
                        <ChevronUp className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                  </button>
                  {hasFarmReferenceOpenedOnce && (
                    <div id="farm-reference-body" className={isFarmReferenceOpen ? "mt-3" : "hidden"}>
                      {route.farmReference?.latitude != null && route.farmReference.longitude != null ? (
                    <>
                      <div className="mt-3">
                        <FarmMap
                          latitude={route.farmReference.latitude}
                          longitude={route.farmReference.longitude}
                          readOnly
                          isVisible={isFarmReferenceOpen}
                        />
                      </div>
                      <a
                        href={`https://www.google.com/maps?q=${route.farmReference.latitude},${route.farmReference.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#d455a9] hover:underline"
                      >
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        Abrir ubicación en mapas
                      </a>
                    </>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500">
                      Ubicación exacta aún no registrada.
                    </p>
                  )}
                  <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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

                  <div className="mt-5 border-t border-slate-800 pt-4">
                    <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Fotografías de referencia
                    </h4>
                    <div className="mt-2">
                      <FarmMediaGallery items={route.farmReference?.media ?? []} />
                    </div>
                    <div className="mt-3">
                      {route.arrivedFarmAt ? (
                        <FarmMediaUploadForm
                          onSubmit={async ({ mediaType, file, caption }) => {
                            await uploadFarmReferenceMedia({
                              farmId: route.farmId,
                              routeId: route.supabaseId,
                              mediaType,
                              file,
                              caption: caption || null,
                            });
                            await reloadRoute(route.supabaseId);
                          }}
                        />
                      ) : (
                        <p className="text-xs text-slate-500">
                          Podrás agregar fotografías de referencia cuando llegues a la granja.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 border-t border-slate-800 pt-4">
                    <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Indicaciones de otros Conductores
                    </h4>
                    {(route.farmReference?.notes.length ?? 0) === 0 ? (
                      <p className="mt-2 text-xs text-slate-500">
                        Aún no hay indicaciones registradas para esta granja.
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-2">
                        {route.farmReference?.notes.map((note) => (
                          <li
                            key={note.id}
                            className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-3 text-xs"
                          >
                            <p className="text-slate-200">{note.note}</p>
                            <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                              {note.driverName} · {formatRouteTimestamp(note.createdAt)}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="mt-4">
                      {route.arrivedFarmAt ? (
                        <>
                          <label
                            htmlFor="farm-note-input"
                            className="text-[10px] font-bold uppercase tracking-wider text-slate-500"
                          >
                            Agregar indicación
                          </label>
                          <textarea
                            id="farm-note-input"
                            value={noteText}
                            onChange={(event) => setNoteText(event.target.value)}
                            maxLength={1000}
                            rows={2}
                            placeholder="Ej: El portón de acceso queda 200m antes del cartel de la granja."
                            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                          />
                          {noteError && (
                            <p role="alert" className="mt-1.5 text-xs font-semibold text-red-300">
                              {noteError}
                            </p>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleAddNote()}
                            disabled={isAddingNote || noteText.trim().length === 0}
                            className="mt-2 flex min-h-9 items-center gap-2 rounded-lg bg-[#971d75] px-3 text-xs font-bold text-white transition-colors hover:bg-[#801862] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                          >
                            {isAddingNote ? (
                              <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            Guardar indicación
                          </button>
                        </>
                      ) : (
                        <p className="text-xs text-slate-500">
                          Podrás dejar una indicación para otros Conductores desde que llegues a la
                          granja.
                        </p>
                      )}
                    </div>
                  </div>
                    </div>
                  )}
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-800">
                  <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 bg-slate-950 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="px-4 py-3">Producto</th>
                        <th className="px-4 py-3 text-right">Asignadas</th>
                        <th className="px-4 py-3 text-right">Reales</th>
                        <th className="px-4 py-3 text-right">Aves/jaba</th>
                        <th className="px-4 py-3 text-right">Peso planificado</th>
                        <th className="px-4 py-3 text-right">Peso real</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {route.lines.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                            Esta Ruta no tiene líneas asignadas.
                          </td>
                        </tr>
                      )}
                      {route.lines.map((line) => (
                        <tr key={line.supabaseId}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-200">{line.productName}</p>
                            <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                              {line.productCode}
                            </p>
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
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Hitos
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
              </div>
            )}
          </div>
        </section>
      </div>
        </div>,
        document.body,
      )}
      {finalizeLoadingMode && route && (
        <FinalizeLoadingModal
          route={route}
          mode={finalizeLoadingMode}
          onClose={() => setFinalizeLoadingMode(null)}
          onSuccess={(outcome) => {
            setFinalizeLoadingMode(null);
            if (outcome.mode === "queued") {
              setMutationQueuedMessage(
                "Guardado en este dispositivo. La información se sincronizará automáticamente cuando vuelva la conexión.",
              );
            }
            handleMutationSuccess();
          }}
        />
      )}
    </>
  );
}
