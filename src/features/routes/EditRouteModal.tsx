import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  X,
} from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import { useCarriers } from "../carriers/useCarriers";
import { useDestinations } from "../destinations/useDestinations";
import { useOrigins } from "../origins/useOrigins";
import type { FarmMaster } from "../../types/farms";
import { listFarmsBySupplier } from "../farms/farmsRepository";
import { useEligibleDriverAssignments } from "../fleet/useEligibleDriverAssignments";
import {
  getNextRouteDepartureOrder,
  getRouteDetail,
  previewRouteAllocation,
  updateRoute,
} from "./routesRepository";
import {
  RouteRepositoryError,
  normalizeRouteRepositoryError,
} from "./routesRepositorySupport";
import {
  allocationWarningMessage,
  formatCrateCapacity,
  formatMaxPayloadKg,
  formatRouteDate,
  formatWeightKg,
  isPriceCategory,
  PRICE_CATEGORIES,
  priceCategoryLabel,
  routeStatusLabel,
  routeVehicleTypeLabel,
} from "./routeUiAdapters";
import type {
  PreviewRouteAllocationResult,
  RouteDetail,
} from "../../types/routesCloud";
import { sortByProductPriority } from "../products/productPriorityOrder";
import { buildUpdateRouteEtaValue } from "./editRouteEta";
import { isoToDatetimeLocalLima } from "./routeDateTime";

interface EditRouteModalProps {
  routeId: string;
  onClose: () => void;
  onUpdated: (route: { supabaseId: string; code: string }) => void;
}

interface EditRouteLineState {
  purchaseOrderItemId: string;
  productCode: string;
  productName: string;
  orderedCrates: number;
  birdsPerCrate: number;
  minimumWeightKg: number;
  maximumWeightKg: number;
  actualCrates: number;
  actualAverageWeightKg: number | null;
  assignedCrates: string;
  plannedAverageWeightKg: string;
  priceCategoryOverride: string;
  observations: string;
  displayOrder: number;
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
  "min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]";
const LABEL_CLASS =
  "text-[10px] font-bold uppercase tracking-wider text-slate-500";

function todayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseIntOrNull(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}

function parseFloatOrNull(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function linesFromRoute(route: RouteDetail): EditRouteLineState[] {
  return route.lines.map((line) => ({
    purchaseOrderItemId: line.purchaseOrderItemId,
    productCode: line.productCode,
    productName: line.productName,
    orderedCrates: line.orderedCrates,
    birdsPerCrate: line.birdsPerCrate,
    minimumWeightKg: line.minimumWeightKg,
    maximumWeightKg: line.maximumWeightKg,
    actualCrates: line.actualCrates,
    actualAverageWeightKg: line.actualAverageWeightKg,
    assignedCrates: String(line.assignedCrates),
    plannedAverageWeightKg:
      line.plannedAverageWeightKg !== null ? String(line.plannedAverageWeightKg) : "",
    priceCategoryOverride: String(line.priceCategory),
    observations: line.observations ?? "",
    displayOrder: line.displayOrder,
  }));
}

const TERMINAL_BLOCK_CODES: ReadonlySet<string> = new Set([
  "already_completed",
  "already_cancelled",
  "already_annulled",
]);

function isTerminalBlockError(error: RouteRepositoryError): boolean {
  return TERMINAL_BLOCK_CODES.has(error.code);
}

function editRouteErrorMessage(error: RouteRepositoryError): string {
  if (error.code === "already_completed") {
    return "Esta Ruta ya fue finalizada por el Chofer y no puede editarse.";
  }
  return error.message;
}

export function EditRouteModal({ routeId, onClose, onUpdated }: EditRouteModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);
  const submitLockRef = useRef(false);
  const isSubmittingRef = useRef(false);

  const [route, setRoute] = useState<RouteDetail | null>(null);
  const [isLoadingRoute, setIsLoadingRoute] = useState(true);
  const [loadError, setLoadError] = useState<RouteRepositoryError | null>(null);

  const [routeDate, setRouteDate] = useState("");
  const [estimatedDestinationArrival, setEstimatedDestinationArrival] =
    useState("");
  const [estimatedDestinationArrivalTouched, setEstimatedDestinationArrivalTouched] =
    useState(false);
  const [departureOrder, setDepartureOrder] = useState("1");
  const [defaultPriceCategory, setDefaultPriceCategory] = useState("1");
  const [selectedAssignmentId, setSelectedAssignmentId] = useState("");
  const [isAssignmentDetailOpen, setIsAssignmentDetailOpen] = useState(false);
  const [observations, setObservations] = useState("");
  const [lines, setLines] = useState<EditRouteLineState[]>([]);

  // This Route's own logistics (section B). Editable exactly like
  // driver/unit/trailer/schedule above: the backend accepts the call while
  // the Route is active, but the trigger rejects an actual change once the
  // Route has left status='scheduled' (route.immutable_after_scheduled) -
  // same rule, no separate lock here.
  const [logisticsFarmId, setLogisticsFarmId] = useState("");
  const [logisticsCarrierId, setLogisticsCarrierId] = useState("");
  // Catalog-backed (public.destinations). Prefilled from the Route's own
  // destinationId when it has one; left empty for a historical Route whose
  // destinationId is null even though it still has a frozen destination text
  // (destinationSnapshotText below keeps that visible without breaking the
  // modal - the admin must actively pick a catalog destination to save).
  const [logisticsDestinationId, setLogisticsDestinationId] = useState("");
  const [destinationSnapshotText, setDestinationSnapshotText] = useState("");
  // Catalog-backed (public.origins); same prefill/fallback treatment as
  // logisticsDestinationId above.
  const [logisticsOriginId, setLogisticsOriginId] = useState("");
  const [originSnapshotText, setOriginSnapshotText] = useState("");
  const [supplierFarms, setSupplierFarms] = useState<FarmMaster[]>([]);
  const [isLoadingFarms, setIsLoadingFarms] = useState(false);
  const [farmsError, setFarmsError] = useState<string | null>(null);
  const carrierCatalog = useCarriers();
  const destinationCatalog = useDestinations();
  const originCatalog = useOrigins();

  const [preview, setPreview] = useState<PreviewRouteAllocationResult | null>(
    null,
  );
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [confirmOverallocation, setConfirmOverallocation] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // Set once a terminal-status error (already_completed/cancelled/annulled)
  // is detected from either the preview or the save call - e.g. the Chofer
  // completed the Route while this modal was open. Guardar cambios stays
  // disabled from then on; retrying would only hit the same block again.
  const [isBlocked, setIsBlocked] = useState(false);
  isSubmittingRef.current = isSubmitting;

  const eligibleAssignmentsHook = useEligibleDriverAssignments(
    route?.carrierId ?? null,
  );

  useEffect(() => {
    let cancelled = false;
    setIsLoadingRoute(true);
    setLoadError(null);
    setEstimatedDestinationArrival("");
    setEstimatedDestinationArrivalTouched(false);
    getRouteDetail(routeId)
      .then((detail) => {
        if (cancelled) return;
        setRoute(detail);
        setRouteDate(detail.routeDate);
        setEstimatedDestinationArrival(
          isoToDatetimeLocalLima(detail.estimatedDestinationArrivalT1At),
        );
        setEstimatedDestinationArrivalTouched(false);
        setDepartureOrder(String(detail.departureOrder));
        setDefaultPriceCategory(String(detail.defaultPriceCategory));
        setObservations(detail.observations ?? "");
        setLines(linesFromRoute(detail));
        setLogisticsFarmId(detail.farmId);
        setLogisticsCarrierId(detail.carrierId ?? "");
        setLogisticsDestinationId(detail.destinationId ?? "");
        setDestinationSnapshotText(detail.destination);
        setLogisticsOriginId(detail.originId ?? "");
        setOriginSnapshotText(detail.origin);
        setIsLoadingFarms(true);
        setFarmsError(null);
        listFarmsBySupplier(detail.supplierId)
          .then((farms) => {
            if (cancelled) return;
            setSupplierFarms(farms);
          })
          .catch((farmsErr: unknown) => {
            if (cancelled) return;
            const normalized =
              farmsErr instanceof RouteRepositoryError
                ? farmsErr
                : normalizeRouteRepositoryError(farmsErr);
            setFarmsError(normalized.message);
          })
          .finally(() => {
            if (!cancelled) setIsLoadingFarms(false);
          });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLoadError(normalizeRouteRepositoryError(error));
      })
      .finally(() => {
        if (!cancelled) setIsLoadingRoute(false);
      });
    return () => {
      cancelled = true;
    };
  }, [routeId]);

  // Best-effort: preselect the eligible assignment matching the Route's
  // current Chofer so an edit that doesn't touch driver/unit/trailer doesn't
  // force T1 to re-pick one. If the current driver no longer has a matching
  // vigente assignment (reassigned since, or the assignment changed), leave
  // unselected - the current driver/unit/trailer keep being submitted as-is
  // (see effectiveAssignment below) until T1 explicitly picks a different one.
  const autoSelectAttemptedRef = useRef(false);
  useEffect(() => {
    if (autoSelectAttemptedRef.current) return;
    if (!route || !eligibleAssignmentsHook.hasLoaded) return;
    autoSelectAttemptedRef.current = true;
    if (!route.driverId) return;
    const match = eligibleAssignmentsHook.assignments.find(
      (assignment) => assignment.driverId === route.driverId,
    );
    if (match) setSelectedAssignmentId(match.assignmentId);
  }, [route, eligibleAssignmentsHook.hasLoaded, eligibleAssignmentsHook.assignments]);

  const selectedAssignment = eligibleAssignmentsHook.assignments.find(
    (assignment) => assignment.assignmentId === selectedAssignmentId,
  );

  const invalidatePreview = () => {
    setPreview(null);
    setPreviewError(null);
    setConfirmOverallocation(false);
  };

  const selectAssignment = (assignmentId: string) => {
    setSelectedAssignmentId(assignmentId);
    setIsAssignmentDetailOpen(false);
    invalidatePreview();
  };

  const updateLineField = (
    purchaseOrderItemId: string,
    field: "assignedCrates" | "plannedAverageWeightKg" | "priceCategoryOverride" | "observations",
    value: string,
  ) => {
    setLines((current) =>
      current.map((line) =>
        line.purchaseOrderItemId === purchaseOrderItemId
          ? { ...line, [field]: value }
          : line,
      ),
    );
    invalidatePreview();
  };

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
        if (!isSubmittingRef.current) onClose();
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
  }, [onClose]);

  if (!route && !isLoadingRoute && !loadError) return null;

  // Effective driver/unit/trailer to submit: the newly picked eligible
  // assignment if one was chosen, otherwise the Route's current values
  // untouched (never silently dropped just because no new selection exists).
  const effectiveDriverId = selectedAssignment
    ? selectedAssignment.driverId
    : (route?.driverId ?? null);
  const effectiveFleetUnitId = selectedAssignment
    ? selectedAssignment.fleetUnitId
    : (route?.fleetUnitId ?? null);
  const effectiveTrailerId = selectedAssignment
    ? selectedAssignment.trailerId
    : (route?.trailerId ?? null);

  const parsedLines = lines.map((line) => ({
    purchaseOrderItemId: line.purchaseOrderItemId,
    assignedCrates: parseIntOrNull(line.assignedCrates),
    plannedAverageWeightKg: parseFloatOrNull(line.plannedAverageWeightKg),
    priceCategoryOverride: parseIntOrNull(line.priceCategoryOverride),
    observations: line.observations,
  }));
  const visibleLines = sortByProductPriority<EditRouteLineState>(
    lines,
    (line) => line.productName,
  );

  const linesAreValid = parsedLines.every(
    (line) =>
      line.assignedCrates !== null &&
      line.assignedCrates >= 0 &&
      line.plannedAverageWeightKg !== null &&
      line.plannedAverageWeightKg > 0 &&
      isPriceCategory(line.priceCategoryOverride),
  );
  const parsedDepartureOrder = parseIntOrNull(departureOrder);
  const parsedDefaultPriceCategory = parseIntOrNull(defaultPriceCategory);
  const isActiveRoute = route !== null && route.status !== "scheduled";
  const minRouteDate = route && route.status === "scheduled" ? todayIsoDate() : undefined;

  // Grandfather rule: a route_date left untouched (still equal to the
  // Route's own current value) was already valid when it was last saved and
  // stays valid even if it has since fallen behind today's Lima date - a
  // header-only edit (Chofer, Origen, etc.) must not be forced to also bump
  // the date. Only an actual change re-runs the "today or later" rule.
  // Mirrors update_route's own grandfather check (20260902150000).
  const dateChanged = routeDate !== (route?.routeDate ?? "");
  const dateIsValid =
    !dateChanged || minRouteDate === undefined || routeDate >= minRouteDate;

  // A historical Route created before origin_id/destination_id were
  // catalog-backed can have originId/destinationId = null while still
  // carrying a frozen snapshot text (route.origin/route.destination, always
  // non-null - routes_snapshots_length enforces 1-240 chars regardless of
  // whether the *_id is set). That Route must stay editable for unrelated
  // fields (Chofer included) without forcing T1 to pick a catalog value for
  // a field nobody asked to change. Distinguish "untouched" (valid even
  // while empty - the legacy snapshot is preserved as-is on save, see
  // handleSave) from "the user actually changed it" (must resolve to a real
  // catalog id, exactly like before). A modern Route's *_id starts non-empty
  // (prefilled from route.originId/destinationId), so Boolean(...) is always
  // true there regardless of these flags - no behavior change for it.
  const originChanged = logisticsOriginId !== (route?.originId ?? "");
  const destinationChanged = logisticsDestinationId !== (route?.destinationId ?? "");
  const originIsValid = Boolean(logisticsOriginId) || !originChanged;
  const destinationIsValid = Boolean(logisticsDestinationId) || !destinationChanged;

  const formIsValid =
    route !== null &&
    routeDate.trim().length > 0 &&
    dateIsValid &&
    parsedDepartureOrder !== null &&
    parsedDepartureOrder >= 1 &&
    parsedDefaultPriceCategory !== null &&
    isPriceCategory(parsedDefaultPriceCategory) &&
    Boolean(logisticsFarmId) &&
    destinationIsValid &&
    originIsValid &&
    linesAreValid;

  const runPreview = async () => {
    if (!route || !formIsValid || isPreviewing) return;
    setIsPreviewing(true);
    setPreviewError(null);
    try {
      const result = await previewRouteAllocation({
        purchaseOrderId: route.purchaseOrderId,
        routeId: route.supabaseId,
        fleetUnitId: effectiveFleetUnitId,
        trailerId: effectiveTrailerId,
        lines: parsedLines.map((line) => ({
          purchaseOrderItemId: line.purchaseOrderItemId,
          assignedCrates: line.assignedCrates ?? 0,
          plannedAverageWeightKg: line.plannedAverageWeightKg,
        })),
      });
      setPreview(result);
      setConfirmOverallocation(false);
    } catch (error) {
      const normalized =
        error instanceof RouteRepositoryError
          ? error
          : normalizeRouteRepositoryError(error);
      if (isTerminalBlockError(normalized)) setIsBlocked(true);
      setPreviewError(editRouteErrorMessage(normalized));
    } finally {
      setIsPreviewing(false);
    }
  };

  const requiresConfirmation = preview?.status === "requires_confirmation";

  // Real per-field dirty-check. `linesChanged` is its own flag (not just a
  // sub-expression of hasChanges) because it also decides whether `lines`
  // is sent to updateRoute at all - see handleSave. route.lines and the
  // `lines` state are always the same length/order (both derived 1:1 from
  // the same detail fetch, never reordered/added/removed by this modal), so
  // an index-paired comparison is safe.
  const linesChanged = lines.some((line, index) => {
    const original = route?.lines?.[index];
    if (!original || original.purchaseOrderItemId !== line.purchaseOrderItemId) {
      return true;
    }
    return (
      parseIntOrNull(line.assignedCrates) !== original.assignedCrates ||
      parseFloatOrNull(line.plannedAverageWeightKg) !== original.plannedAverageWeightKg ||
      parseIntOrNull(line.priceCategoryOverride) !== original.priceCategory ||
      (line.observations.trim() || null) !== original.observations
    );
  });

  const hasChanges =
    route !== null &&
    (dateChanged ||
      parsedDepartureOrder !== route.departureOrder ||
      parsedDefaultPriceCategory !== route.defaultPriceCategory ||
      effectiveDriverId !== route.driverId ||
      effectiveFleetUnitId !== route.fleetUnitId ||
      effectiveTrailerId !== route.trailerId ||
      logisticsFarmId !== route.farmId ||
      (logisticsCarrierId || null) !== route.carrierId ||
      destinationChanged ||
      originChanged ||
      (observations.trim() || null) !== route.observations ||
      (route.status === "scheduled" && estimatedDestinationArrivalTouched) ||
      linesChanged);

  // Guardar cambios needs the form to be structurally valid AND actually
  // dirty. It does NOT require a preview to already exist: previously this
  // gated on `preview !== null`, but every field change (chofer included,
  // via invalidatePreview() in selectAssignment/updateLineField) resets
  // preview to null, so a pure Chofer reassignment left Guardar permanently
  // disabled until the user separately clicked "Ver vista previa" first - a
  // hidden, unrelated extra step for what should be an immediate action.
  // handleSave now fetches a fresh preview itself when one isn't available.
  const canSubmit =
    route !== null &&
    !isBlocked &&
    formIsValid &&
    hasChanges &&
    (!requiresConfirmation || confirmOverallocation) &&
    !isSubmitting &&
    !isPreviewing;

  const handleSave = async () => {
    if (submitLockRef.current || !canSubmit || !route) return;
    submitLockRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      let estimatedDestinationArrivalT1At: string | null | undefined;
      try {
        estimatedDestinationArrivalT1At = buildUpdateRouteEtaValue({
          routeStatus: route.status,
          estimatedDestinationArrival,
          estimatedDestinationArrivalTouched,
        });
      } catch (error) {
        setSubmitError(
          error instanceof Error
            ? error.message
            : "La hora estimada de llegada no es válida.",
        );
        return;
      }

      // A prior edit (Chofer reassignment included) invalidates the last
      // capacity preview. Fetch a fresh one here instead of requiring a
      // separate manual "Ver vista previa" click before every save.
      let currentPreview = preview;
      if (!currentPreview) {
        try {
          currentPreview = await previewRouteAllocation({
            purchaseOrderId: route.purchaseOrderId,
            routeId: route.supabaseId,
            fleetUnitId: effectiveFleetUnitId,
            trailerId: effectiveTrailerId,
            lines: parsedLines.map((line) => ({
              purchaseOrderItemId: line.purchaseOrderItemId,
              assignedCrates: line.assignedCrates ?? 0,
              plannedAverageWeightKg: line.plannedAverageWeightKg,
            })),
          });
          setPreview(currentPreview);
        } catch (previewErr) {
          const normalized =
            previewErr instanceof RouteRepositoryError
              ? previewErr
              : normalizeRouteRepositoryError(previewErr);
          if (isTerminalBlockError(normalized)) setIsBlocked(true);
          setSubmitError(editRouteErrorMessage(normalized));
          return;
        }
      }
      if (
        currentPreview.status === "requires_confirmation" &&
        !confirmOverallocation
      ) {
        setConfirmOverallocation(false);
        setSubmitError(
          "Esta Ruta excede la capacidad asignada. Revise la vista previa y confirme para continuar.",
        );
        return;
      }

      const requestId = crypto.randomUUID();
      const result = await updateRoute({
        requestId,
        routeId: route.supabaseId,
        expectedRouteVersion: route.version,
        routeDate,
        departureOrder: parsedDepartureOrder ?? 1,
        defaultPriceCategory: parsedDefaultPriceCategory ?? 1,
        driverId: effectiveDriverId,
        fleetUnitId: effectiveFleetUnitId,
        trailerId: effectiveTrailerId,
        farmId: logisticsFarmId,
        carrierId: logisticsCarrierId || null,
        // update_route requires a non-null destination_id OR a non-blank
        // legacy `destination` text (never both absent) - it does not
        // support a partial payload that just omits the field to mean
        // "leave it alone". When the catalog id is untouched-and-still-null
        // (legacy Route, destinationIsValid's exemption above), fall back to
        // the Route's own current snapshot text so the value is preserved
        // byte-for-byte rather than rejected or blanked out.
        destinationId: logisticsDestinationId || null,
        destination: logisticsDestinationId ? null : route.destination,
        originId: logisticsOriginId || null,
        origin: logisticsOriginId ? null : route.origin,
        observations: observations.trim() || null,
        ...(estimatedDestinationArrivalT1At !== undefined
          ? { estimatedDestinationArrivalT1At }
          : {}),
        confirmOverallocation,
        // Omitted entirely when the user never touched a line - see
        // linesChanged and UpdateRouteParams.lines. Sending them back
        // unchanged would still be logically a no-op, but the route_lines
        // UPDATE that no-op requires is exactly what a known backend
        // trigger regression rejects (route.line_immutable) regardless of
        // whether any value actually differs - not sending the key at all
        // sidesteps that route_lines write completely for a header-only
        // edit.
        ...(linesChanged
          ? {
              lines: parsedLines.map((line, index) => ({
                purchaseOrderItemId: line.purchaseOrderItemId,
                assignedCrates: line.assignedCrates ?? 0,
                plannedAverageWeightKg: line.plannedAverageWeightKg ?? 0,
                priceCategory: line.priceCategoryOverride,
                observations: line.observations.trim() || null,
                displayOrder: index + 1,
              })),
            }
          : {}),
      });
      if (result.status === "requires_confirmation") {
        setPreview({
          status: result.status,
          allocation: result.allocation,
          warnings: result.warnings,
        });
        setConfirmOverallocation(false);
        setSubmitError(
          "La Ruta cambió mientras estaba siendo editada. Actualice los datos antes de guardar nuevamente.",
        );
        return;
      }
      if (result.route) {
        onUpdated(result.route);
      }
    } catch (error) {
      const normalized =
        error instanceof RouteRepositoryError
          ? error
          : normalizeRouteRepositoryError(error);
      if (isTerminalBlockError(normalized)) setIsBlocked(true);
      if (normalized.code === "departure_order_conflict") {
        const conflictOrder = parseIntOrNull(departureOrder);
        let message =
          conflictOrder !== null
            ? `El orden de salida #${conflictOrder} ya está utilizado para ${formatRouteDate(routeDate)}.`
            : editRouteErrorMessage(normalized);
        try {
          const suggestion = await getNextRouteDepartureOrder(routeDate);
          message += ` El siguiente disponible es #${suggestion.nextDepartureOrder}.`;
        } catch {
          // Keep the base message; the suggestion is a UX nicety.
        }
        setSubmitError(message);
      } else {
        setSubmitError(editRouteErrorMessage(normalized));
      }
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/85 p-3 backdrop-blur-sm sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="flex min-h-full items-start justify-center sm:items-center">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-route-title"
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-800 px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="font-mono text-xs font-bold text-[#d455a9]">
              {route?.code ?? "—"}
            </p>
            <h2
              id="edit-route-title"
              className="mt-1 text-lg font-bold text-slate-100"
            >
              Editar ruta
            </h2>
            {route && (
              <p className="mt-1 text-xs text-slate-500">
                {route.supplierName} · {route.farmName} · {routeStatusLabel(route.status)}
              </p>
            )}
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Cerrar"
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {isLoadingRoute && (
            <div className="flex items-center justify-center gap-3 py-16 text-sm text-slate-400">
              <RefreshCw className="h-5 w-5 animate-spin" aria-hidden="true" />
              Cargando Ruta…
            </div>
          )}

          {!isLoadingRoute && loadError && (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-10 text-center">
              <AlertTriangle className="h-8 w-8 text-red-400" aria-hidden="true" />
              <p className="text-sm font-semibold text-red-300">
                {editRouteErrorMessage(loadError)}
              </p>
            </div>
          )}

          {!isLoadingRoute && !loadError && route && (
          <div className="space-y-5">
            {isActiveRoute && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-blue-500/30 bg-blue-500/10 p-4 text-sm text-blue-300"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Esta Ruta ya está en ejecución. Los cambios se notificarán al
                  Chofer.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label>
                <span className={LABEL_CLASS}>Fecha de la ruta</span>
                <input
                  type="date"
                  value={routeDate}
                  min={minRouteDate}
                  onChange={(event) => {
                    setRouteDate(event.target.value);
                    invalidatePreview();
                  }}
                  className={`mt-1 ${INPUT_CLASS}`}
                />
              </label>
              <label>
                <span className={LABEL_CLASS}>Orden de salida</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={departureOrder}
                  onChange={(event) => {
                    setDepartureOrder(event.target.value);
                    invalidatePreview();
                  }}
                  className={`mt-1 ${INPUT_CLASS}`}
                />
              </label>
              <label>
                <span className={LABEL_CLASS}>
                  Hora estimada de llegada al destino
                </span>
                <input
                  type="datetime-local"
                  value={estimatedDestinationArrival}
                  disabled={route.status !== "scheduled"}
                  onChange={(event) => {
                    setEstimatedDestinationArrival(event.target.value);
                    setEstimatedDestinationArrivalTouched(true);
                  }}
                  className={`mt-1 ${INPUT_CLASS} disabled:cursor-not-allowed disabled:opacity-60`}
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  {route.status === "scheduled"
                    ? "Opcional · Hora de Perú"
                    : "Hora de Perú · Solo lectura después de programada"}
                </p>
              </label>
              <label>
                <span className={LABEL_CLASS}>Categoría de precio por defecto</span>
                <select
                  value={defaultPriceCategory}
                  onChange={(event) => {
                    setDefaultPriceCategory(event.target.value);
                    invalidatePreview();
                  }}
                  className={`mt-1 ${INPUT_CLASS}`}
                >
                  {PRICE_CATEGORIES.map((category) => (
                    <option key={category} value={category}>{priceCategoryLabel(category)}</option>
                  ))}
                </select>
              </label>
              <label className="sm:col-span-2 lg:col-span-1">
                <span className={LABEL_CLASS}>Chofer</span>
                {eligibleAssignmentsHook.isLoading &&
                !eligibleAssignmentsHook.hasLoaded ? (
                  <p className="mt-1 flex min-h-11 items-center gap-2 text-xs text-slate-500">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Cargando choferes con asignación de flota…
                  </p>
                ) : (
                  <SearchableSelect
                    value={selectedAssignmentId}
                    onChange={selectAssignment}
                    placeholder={
                      route.driverName
                        ? `Mantener: ${route.driverName}`
                        : "Sin chofer asignado"
                    }
                    options={eligibleAssignmentsHook.assignments.map((assignment) => ({
                      value: assignment.assignmentId,
                      label: `${assignment.driverName} (${assignment.driverCode})`,
                      searchText: assignment.driverCode,
                    }))}
                    className={`mt-1 ${INPUT_CLASS}`}
                  />
                )}
                <button
                  type="button"
                  onClick={() => setIsAssignmentDetailOpen((current) => !current)}
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#e17cbd] hover:underline"
                >
                  {isAssignmentDetailOpen ? (
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Ver asignación
                </button>
                {route && effectiveDriverId !== route.driverId && (
                  <p className="mt-1.5 text-[11px] text-amber-300/90">
                    El chofer anterior y el nuevo recibirán una notificación.
                  </p>
                )}
              </label>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                B · Logística
              </h3>
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <label>
                  <span className={LABEL_CLASS}>Origen</span>
                  {!logisticsOriginId && originSnapshotText && (
                    <p className="mt-1 text-xs text-slate-400">
                      Origen actual (histórico): <span className="font-semibold text-slate-200">{originSnapshotText}</span>. Seleccione uno del catálogo para continuar.
                    </p>
                  )}
                  {originCatalog.isLoading && originCatalog.origins.length === 0 ? (
                    <p className="mt-1 flex min-h-11 items-center gap-2 text-xs text-slate-500">
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Cargando orígenes…
                    </p>
                  ) : (
                    <SearchableSelect
                      value={logisticsOriginId}
                      onChange={(value) => {
                        setLogisticsOriginId(value);
                        invalidatePreview();
                      }}
                      placeholder="Seleccionar origen"
                      searchPlaceholder="Buscar por código o nombre"
                      emptyMessage="Sin orígenes activos"
                      options={originCatalog.origins
                        .filter((candidate) => candidate.activo || candidate.supabaseId === logisticsOriginId)
                        .map((candidate) => ({
                          value: candidate.supabaseId,
                          label: `${candidate.id_origen} — ${candidate.nombre}`,
                          searchText: candidate.id_origen,
                        }))}
                      className={`mt-1 ${INPUT_CLASS}`}
                    />
                  )}
                </label>
                <label>
                  <span className={LABEL_CLASS}>Granja</span>
                  {isLoadingFarms ? (
                    <p className="mt-1 flex min-h-11 items-center gap-2 text-xs text-slate-500">
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Cargando granjas…
                    </p>
                  ) : (
                    <SearchableSelect
                      value={logisticsFarmId}
                      onChange={(value) => {
                        setLogisticsFarmId(value);
                        invalidatePreview();
                      }}
                      placeholder="Seleccionar granja"
                      options={supplierFarms
                        .filter((farm) => farm.activo || farm.supabaseId === logisticsFarmId)
                        .map((farm) => ({
                          value: farm.supabaseId,
                          label: `${farm.id_granja} — ${farm.nombre}`,
                          searchText: farm.id_granja,
                        }))}
                      className={`mt-1 ${INPUT_CLASS}`}
                    />
                  )}
                  {farmsError && (
                    <p className="mt-1 text-xs text-amber-300">{farmsError}</p>
                  )}
                </label>
                <label>
                  <span className={LABEL_CLASS}>Transportista (opcional)</span>
                  <SearchableSelect
                    value={logisticsCarrierId}
                    onChange={(value) => {
                      setLogisticsCarrierId(value);
                      invalidatePreview();
                    }}
                    placeholder="Sin transportista definido"
                    options={carrierCatalog.carriers
                      .filter((carrier) => carrier.activo || carrier.supabaseId === logisticsCarrierId)
                      .map((carrier) => ({
                        value: carrier.supabaseId,
                        label: `${carrier.id_transportista} — ${carrier.nombre}`,
                        searchText: carrier.id_transportista,
                      }))}
                    className={`mt-1 ${INPUT_CLASS}`}
                  />
                </label>
                <label>
                  <span className={LABEL_CLASS}>Destino</span>
                  {!logisticsDestinationId && destinationSnapshotText && (
                    <p className="mt-1 text-xs text-slate-400">
                      Destino actual (histórico): <span className="font-semibold text-slate-200">{destinationSnapshotText}</span>. Seleccione uno del catálogo para continuar.
                    </p>
                  )}
                  {destinationCatalog.isLoading && destinationCatalog.destinations.length === 0 ? (
                    <p className="mt-1 flex min-h-11 items-center gap-2 text-xs text-slate-500">
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Cargando destinos…
                    </p>
                  ) : (
                    <SearchableSelect
                      value={logisticsDestinationId}
                      onChange={(value) => {
                        setLogisticsDestinationId(value);
                        invalidatePreview();
                      }}
                      placeholder="Seleccionar destino"
                      searchPlaceholder="Buscar por código o nombre"
                      emptyMessage="Sin destinos activos"
                      options={destinationCatalog.destinations
                        .filter((destination) => destination.activo || destination.supabaseId === logisticsDestinationId)
                        .map((destination) => ({
                          value: destination.supabaseId,
                          label: `${destination.id_destino} — ${destination.nombre}`,
                          searchText: destination.id_destino,
                        }))}
                      className={`mt-1 ${INPUT_CLASS}`}
                    />
                  )}
                </label>
              </div>
            </div>

            {isAssignmentDetailOpen && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  {selectedAssignment ? "Nueva asignación seleccionada" : "Asignación actual de la Ruta"}
                </h3>
                {selectedAssignment ? (
                  <dl className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <dt className={LABEL_CLASS}>Chofer</dt>
                      <dd className="mt-1 text-sm font-semibold text-slate-200">
                        {selectedAssignment.driverName}
                      </dd>
                    </div>
                    <div>
                      <dt className={LABEL_CLASS}>Tipo</dt>
                      <dd className="mt-1 text-sm font-semibold text-slate-200">
                        {routeVehicleTypeLabel(selectedAssignment.vehicleType)}
                      </dd>
                    </div>
                    <div>
                      <dt className={LABEL_CLASS}>Unidad</dt>
                      <dd className="mt-1 text-sm font-semibold text-slate-200">
                        {selectedAssignment.fleetUnitCode}
                      </dd>
                    </div>
                    <div>
                      <dt className={LABEL_CLASS}>Carreta</dt>
                      <dd className="mt-1 text-sm font-semibold text-slate-200">
                        {selectedAssignment.trailerCode ?? "Sin carreta"}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <dl className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <dt className={LABEL_CLASS}>Chofer</dt>
                      <dd className="mt-1 text-sm font-semibold text-slate-200">
                        {route.driverName ?? "Sin asignar"}
                      </dd>
                    </div>
                    <div>
                      <dt className={LABEL_CLASS}>Tipo</dt>
                      <dd className="mt-1 text-sm font-semibold text-slate-200">
                        {routeVehicleTypeLabel(route.vehicleType)}
                      </dd>
                    </div>
                    <div>
                      <dt className={LABEL_CLASS}>Unidad</dt>
                      <dd className="mt-1 text-sm font-semibold text-slate-200">
                        {route.fleetUnitCode ?? "Sin asignar"}
                      </dd>
                    </div>
                    <div>
                      <dt className={LABEL_CLASS}>Carreta</dt>
                      <dd className="mt-1 text-sm font-semibold text-slate-200">
                        {route.trailerCode ?? "Sin carreta"}
                      </dd>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-4 text-[11px] text-slate-500">
                      Seleccione un Chofer de la lista para reasignar la Ruta.
                      Si no selecciona ninguno, se mantiene el actual.
                    </div>
                  </dl>
                )}
              </div>
            )}

            <label className="block">
              <span className={LABEL_CLASS}>Observaciones</span>
              <textarea
                value={observations}
                onChange={(event) => {
                  setObservations(event.target.value);
                  invalidatePreview();
                }}
                rows={2}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
              />
            </label>

            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full min-w-[1120px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Producto</th>
                    <th className="px-4 py-3 text-right">Pedidas</th>
                    <th className="px-4 py-3 text-right">Jabas a asignar</th>
                    <th className="px-4 py-3 text-right">Aves/jaba</th>
                    <th className="px-4 py-3 text-right">Peso promedio (kg)</th>
                    <th className="px-4 py-3 text-right">Jabas reales</th>
                    <th className="px-4 py-3 text-right">Peso real</th>
                    <th className="px-4 py-3">Categoría</th>
                    <th className="px-4 py-3">Observaciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {visibleLines.map((line) => (
                    <tr key={line.purchaseOrderItemId}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-200">
                          {line.productName}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                          {line.productCode}
                        </p>
                        <p className="mt-0.5 text-[10px] text-slate-600">
                          Rango: {line.minimumWeightKg.toFixed(3)} –{" "}
                          {line.maximumWeightKg.toFixed(3)} kg
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right text-slate-300">
                        {line.orderedCrates}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={line.assignedCrates}
                          onChange={(event) =>
                            updateLineField(
                              line.purchaseOrderItemId,
                              "assignedCrates",
                              event.target.value,
                            )
                          }
                          className="min-h-9 w-24 rounded-lg border border-slate-700 bg-slate-950 px-2 text-right text-xs text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                        />
                      </td>
                      <td className="px-4 py-3 text-right text-slate-300">
                        {line.birdsPerCrate}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <input
                          type="number"
                          min={0}
                          step={0.001}
                          value={line.plannedAverageWeightKg}
                          onChange={(event) =>
                            updateLineField(
                              line.purchaseOrderItemId,
                              "plannedAverageWeightKg",
                              event.target.value,
                            )
                          }
                          className="min-h-9 w-24 rounded-lg border border-slate-700 bg-slate-950 px-2 text-right text-xs text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                        />
                      </td>
                      <td className="px-4 py-3 text-right text-slate-500">
                        {line.actualCrates > 0 ? line.actualCrates : "—"}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-500">
                        {formatWeightKg(line.actualAverageWeightKg)}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={line.priceCategoryOverride}
                          onChange={(event) =>
                            updateLineField(
                              line.purchaseOrderItemId,
                              "priceCategoryOverride",
                              event.target.value,
                            )
                          }
                          className="min-h-9 rounded-lg border border-slate-700 bg-slate-950 px-2 text-xs text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                        >
                          {PRICE_CATEGORIES.map((category) => (
                            <option key={category} value={category}>{priceCategoryLabel(category)}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="text"
                          value={line.observations}
                          onChange={(event) =>
                            updateLineField(
                              line.purchaseOrderItemId,
                              "observations",
                              event.target.value,
                            )
                          }
                          className="min-h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 text-xs text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Vista previa de asignación
                </h3>
                <button
                  type="button"
                  onClick={() => void runPreview()}
                  disabled={!formIsValid || isPreviewing}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:border-[#971d75]/60 hover:text-[#e17cbd] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${isPreviewing ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  Ver vista previa
                </button>
              </div>

              {previewError && (
                <p className="mt-3 text-sm text-red-300">{previewError}</p>
              )}

              {preview && (
                <div className="mt-4 space-y-3">
                  {preview.allocation.vehicleType && (
                    <p className="text-xs text-slate-400">
                      Vehículo:{" "}
                      <span className="font-semibold text-slate-200">
                        {routeVehicleTypeLabel(preview.allocation.vehicleType)}
                      </span>
                    </p>
                  )}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div
                      className={`rounded-lg border p-3 ${
                        preview.allocation.capacity.exceeded
                          ? "border-amber-500/40 bg-amber-500/10"
                          : "border-slate-800 bg-slate-900/50"
                      }`}
                    >
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Jabas (capacidad efectiva)
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-100">
                        {formatCrateCapacity(
                          preview.allocation.proposedTotalCrates,
                          preview.allocation.capacity.capacityCrates,
                        )}
                      </p>
                      {preview.allocation.capacity.exceeded && (
                        <p className="mt-1 flex items-center gap-1 text-xs text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          Excede la capacidad de jabas.
                        </p>
                      )}
                    </div>
                    <div
                      className={`rounded-lg border p-3 ${
                        preview.allocation.weightCapacity.exceeded
                          ? "border-amber-500/40 bg-amber-500/10"
                          : "border-slate-800 bg-slate-900/50"
                      }`}
                    >
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Peso planificado (capacidad efectiva)
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-100">
                        {formatWeightKg(preview.allocation.plannedLoadWeightKg)}
                        {preview.allocation.weightCapacity.capacityKg !== null && (
                          <>
                            {" "}
                            /{" "}
                            {formatWeightKg(
                              preview.allocation.weightCapacity.capacityKg,
                            )}
                          </>
                        )}
                      </p>
                      {preview.allocation.weightCapacity.exceeded && (
                        <p className="mt-1 flex items-center gap-1 text-xs text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          Excede la capacidad de peso.
                        </p>
                      )}
                    </div>
                  </div>
                  {preview.warnings.length === 0 ? (
                    <p className="flex items-center gap-2 text-sm text-emerald-400">
                      <CheckCircle className="h-4 w-4" aria-hidden="true" />
                      Sin advertencias.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {preview.warnings.map((warning, index) => (
                        <li
                          key={`${warning.code}-${index}`}
                          className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300"
                        >
                          <AlertTriangle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          {allocationWarningMessage(warning)}
                        </li>
                      ))}
                    </ul>
                  )}
                  {requiresConfirmation && (
                    <label className="flex items-start gap-2 text-sm text-amber-300">
                      <input
                        type="checkbox"
                        checked={confirmOverallocation}
                        onChange={(event) =>
                          setConfirmOverallocation(event.target.checked)
                        }
                        className="mt-0.5 h-4 w-4 rounded border-slate-700 bg-slate-950"
                      />
                      Entiendo el exceso de asignación y deseo continuar de todas
                      formas.
                    </label>
                  )}
                </div>
              )}
            </div>

            {submitError && (
              <div
                role="alert"
                className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300"
              >
                {submitError}
              </div>
            )}
          </div>
          )}
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-slate-800 px-4 py-4 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="min-h-11 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={!canSubmit}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#971d75] px-5 text-xs font-bold text-white transition-colors hover:bg-[#801862] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
          >
            {isSubmitting && (
              <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            Guardar cambios
          </button>
        </footer>
      </section>
      </div>
    </div>,
    document.body,
  );
}
