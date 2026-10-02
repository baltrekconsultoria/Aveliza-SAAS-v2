import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  X,
} from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import type { OperationalPurchaseOrder } from "../../types/purchaseOrdersCloud";
import type { CarrierMaster } from "../../types/carriers";
import type { FarmMaster } from "../../types/farms";
import { useCarriers } from "../carriers/useCarriers";
import { useDestinations } from "../destinations/useDestinations";
import { useOrigins } from "../origins/useOrigins";
import { listFarmsBySupplier } from "../farms/farmsRepository";
import { listDriverFleetAssignments } from "../fleet/driverFleetAssignmentsRepository";
import { useEligibleDriverAssignments } from "../fleet/useEligibleDriverAssignments";
import {
  createRoute,
  getNextRouteDepartureOrder,
  previewRouteAllocation,
} from "./routesRepository";
import {
  RouteRepositoryError,
  normalizeRouteRepositoryError,
} from "./routesRepositorySupport";
import {
  allocationWarningMessage,
  formatCrateCapacity,
  formatDistanceKm,
  formatMaxPayloadKg,
  formatMinutes,
  formatRouteDate,
  formatWeightKg,
  isPriceCategory,
  PRICE_CATEGORIES,
  priceCategoryLabel,
  routeVehicleTypeLabel,
} from "./routeUiAdapters";
import { datetimeLocalLimaToIso } from "./routeDateTime";
import type { PreviewRouteAllocationResult } from "../../types/routesCloud";
import { sortByProductPriority } from "../products/productPriorityOrder";

function computeEffectiveCapacity(
  vehicleType: string,
  unitCrates: number | null,
  unitKg: number | null,
  trailerCrates: number | null,
  trailerKg: number | null,
): { crates: number; kg: number } {
  if (vehicleType === "tractor") {
    return { crates: trailerCrates ?? 0, kg: trailerKg ?? 0 };
  }
  return {
    crates: (unitCrates ?? 0) + (trailerCrates ?? 0),
    kg: (unitKg ?? 0) + (trailerKg ?? 0),
  };
}

interface AssignRouteModalProps {
  order: OperationalPurchaseOrder;
  onClose: () => void;
  onCreated: (route: { supabaseId: string; code: string }) => void;
}

interface AssignRouteLineState {
  purchaseOrderItemId: string;
  productCode: string;
  productName: string;
  orderedCrates: number;
  birdsPerCrate: number;
  requestedMinWeight: number;
  requestedMaxWeight: number;
  assignedCrates: string;
  plannedAverageWeightKg: string;
  priceCategoryOverride: string;
  observations: string;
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

function roundToThree(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function todayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function defaultRouteDate(dispatchDate: string): string {
  const today = todayIsoDate();
  return dispatchDate > today ? dispatchDate : today;
}

function initialLines(order: OperationalPurchaseOrder): AssignRouteLineState[] {
  return order.items.map((item) => ({
    purchaseOrderItemId: item.id,
    productCode: item.productCode,
    productName: item.productName,
    orderedCrates: item.crates,
    birdsPerCrate: item.birdsPerCrate,
    requestedMinWeight: item.requestedMinWeight,
    requestedMaxWeight: item.requestedMaxWeight,
    assignedCrates: String(item.crates),
    plannedAverageWeightKg: String(
      roundToThree((item.requestedMinWeight + item.requestedMaxWeight) / 2),
    ),
    priceCategoryOverride: "",
    observations: "",
  }));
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

export function AssignRouteModal({
  order,
  onClose,
  onCreated,
}: AssignRouteModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);
  const submitLockRef = useRef(false);
  const isSubmittingRef = useRef(false);
  const linesTouchedRef = useRef(false);
  const departureOrderModeRef = useRef<"auto" | "manual">("auto");
  const navigate = useNavigate();

  const eligibleAssignmentsHook = useEligibleDriverAssignments(order.carrierId);
  const carrierCatalog = useCarriers();
  const destinationCatalog = useDestinations();
  const originCatalog = useOrigins();

  // Catalog-backed (public.origins); no legacy text prefill exists to seed
  // it from, mirroring logisticsDestinationId - starts unselected.
  const [originId, setOriginId] = useState("");
  const [farmReference, setFarmReference] = useState<FarmMaster | null>(null);
  const [isFarmReferenceOpen, setIsFarmReferenceOpen] = useState(false);

  // This Route's own logistics (section B). Prefilled from the Pedido's
  // legacy farm_id/carrier_id/destination only as a starting suggestion -
  // every field stays fully editable per Route, and submit always sends the
  // current values explicitly (never relies on the backend's legacy
  // fallback).
  const [supplierFarms, setSupplierFarms] = useState<FarmMaster[]>([]);
  const [isLoadingFarms, setIsLoadingFarms] = useState(true);
  const [farmsError, setFarmsError] = useState<string | null>(null);
  const [logisticsFarmId, setLogisticsFarmId] = useState(order.farmId ?? "");
  const [logisticsCarrierId, setLogisticsCarrierId] = useState(
    order.carrierId ?? "",
  );
  // Catalog-backed (public.destinations); no legacy text prefill exists to
  // seed it from, unlike Granja/Transportista above - starts unselected.
  const [logisticsDestinationId, setLogisticsDestinationId] = useState("");

  useEffect(() => {
    let cancelled = false;
    setIsLoadingFarms(true);
    setFarmsError(null);
    listFarmsBySupplier(order.supplierId)
      .then((farms) => {
        if (cancelled) return;
        setSupplierFarms(farms);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const normalized =
          error instanceof RouteRepositoryError
            ? error
            : normalizeRouteRepositoryError(error);
        setFarmsError(normalized.message);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingFarms(false);
      });
    return () => {
      cancelled = true;
    };
  }, [order.supplierId]);
  const [routeDate, setRouteDate] = useState(() =>
    defaultRouteDate(order.dispatchDate),
  );
  const [estimatedDestinationArrival, setEstimatedDestinationArrival] =
    useState("");
  const handleClose = useCallback(() => {
    setEstimatedDestinationArrival("");
    onClose();
  }, [onClose]);
  // "auto": the field mirrors the backend-suggested next departure_order for
  // routeDate, and create_route is sent departure_order: null so the final
  // number is assigned atomically by the backend. "manual": the user typed
  // their own value, sent verbatim; only the manual value is validated for
  // uniqueness before submit, never silently replaced.
  const [departureOrder, setDepartureOrder] = useState("");
  const [departureOrderMode, setDepartureOrderMode] = useState<
    "auto" | "manual"
  >("auto");
  const [suggestedNextOrder, setSuggestedNextOrder] = useState<number | null>(
    null,
  );
  const [orderAvailability, setOrderAvailability] = useState<{
    checkedOrder: number;
    available: boolean;
  } | null>(null);
  const [isCheckingOrder, setIsCheckingOrder] = useState(false);
  departureOrderModeRef.current = departureOrderMode;
  const [defaultPriceCategory, setDefaultPriceCategory] = useState("1");
  const [selectedAssignmentId, setSelectedAssignmentId] = useState("");
  const [isAssignmentDetailOpen, setIsAssignmentDetailOpen] = useState(false);
  const [observations, setObservations] = useState("");
  const [lines, setLines] = useState<AssignRouteLineState[]>(() =>
    initialLines(order),
  );

  const [preview, setPreview] = useState<PreviewRouteAllocationResult | null>(
    null,
  );
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [confirmOverallocation, setConfirmOverallocation] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  isSubmittingRef.current = isSubmitting;

  // Probes remaining crates per line (route_id: null, all lines at 0) so a
  // partially-programmed Pedido prefills only what's actually still
  // available per PO item, per preview_route_allocation's own authoritative
  // route_assigned_coverage() semantics — never a naive total-programmed
  // subtraction distributed blindly across lines.
  const [remainingProbe, setRemainingProbe] =
    useState<PreviewRouteAllocationResult | null>(null);
  const [isProbingRemaining, setIsProbingRemaining] = useState(true);
  const [probeError, setProbeError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsProbingRemaining(true);
    setProbeError(null);
    previewRouteAllocation({
      purchaseOrderId: order.supabaseId,
      routeId: null,
      trailerId: null,
      lines: order.items.map((item) => ({
        purchaseOrderItemId: item.id,
        assignedCrates: 0,
      })),
    })
      .then((result) => {
        if (cancelled) return;
        setRemainingProbe(result);
        if (linesTouchedRef.current) return;
        setLines((current) =>
          current.map((line) => {
            const allocationLine = result.allocation.lines.find(
              (candidate) =>
                candidate.purchaseOrderItemId === line.purchaseOrderItemId,
            );
            return allocationLine
              ? { ...line, assignedCrates: String(allocationLine.remainingCrates) }
              : line;
          }),
        );
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const normalized =
          error instanceof RouteRepositoryError
            ? error
            : normalizeRouteRepositoryError(error);
        setProbeError(normalized.message);
      })
      .finally(() => {
        if (!cancelled) setIsProbingRemaining(false);
      });
    return () => {
      cancelled = true;
    };
    // Intentionally runs once per mount: the modal is remounted per Pedido
    // (parent conditionally renders it), so `order` is stable for its
    // lifetime.
  }, []);

  // Discrete, read-only farm travel reference (no map, per scope decision —
  // this form is not the place for an embedded map), derived from the same
  // supplierFarms fetch backing the Granja picker, so it stays in sync with
  // whichever Granja is currently selected for this Route - not just the
  // Pedido's legacy prefill.
  useEffect(() => {
    if (!logisticsFarmId) {
      setFarmReference(null);
      return;
    }
    setFarmReference(
      supplierFarms.find((farm) => farm.supabaseId === logisticsFarmId) ?? null,
    );
  }, [logisticsFarmId, supplierFarms]);

  // Fetches the next available departure_order for routeDate on mount and
  // whenever routeDate changes. In "auto" mode this also prefills the field
  // (the real, race-safe assignment still happens in create_route when
  // departureOrder is sent as null — this is only a UI preview). In "manual"
  // mode the field is left untouched, but the user's current value is
  // re-checked against the new date so a stale conflict warning never
  // lingers after a date change.
  useEffect(() => {
    let cancelled = false;
    setIsCheckingOrder(true);
    const checkValue =
      departureOrderModeRef.current === "manual"
        ? parseIntOrNull(departureOrder) ?? undefined
        : undefined;
    getNextRouteDepartureOrder(routeDate, checkValue)
      .then((result) => {
        if (cancelled) return;
        setSuggestedNextOrder(result.nextDepartureOrder);
        setOrderAvailability(
          result.checkedDepartureOrder !== null &&
            result.checkedDepartureOrderAvailable !== null
            ? {
                checkedOrder: result.checkedDepartureOrder,
                available: result.checkedDepartureOrderAvailable,
              }
            : null,
        );
        if (departureOrderModeRef.current === "auto") {
          setDepartureOrder(String(result.nextDepartureOrder));
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setIsCheckingOrder(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeDate]);

  const selectDepartureOrderMode = (mode: "auto" | "manual") => {
    setDepartureOrderMode(mode);
    departureOrderModeRef.current = mode;
  };

  const updateDepartureOrder = (value: string) => {
    setDepartureOrder(value);
    selectDepartureOrderMode("manual");
    setOrderAvailability(null);
  };

  const checkDepartureOrderAvailability = () => {
    const parsed = parseIntOrNull(departureOrder);
    if (parsed === null || parsed < 1) return;
    setIsCheckingOrder(true);
    getNextRouteDepartureOrder(routeDate, parsed)
      .then((result) => {
        setSuggestedNextOrder(result.nextDepartureOrder);
        setOrderAvailability(
          result.checkedDepartureOrder !== null &&
            result.checkedDepartureOrderAvailable !== null
            ? {
                checkedOrder: result.checkedDepartureOrder,
                available: result.checkedDepartureOrderAvailable,
              }
            : null,
        );
      })
      .catch(() => undefined)
      .finally(() => setIsCheckingOrder(false));
  };

  const useSuggestedDepartureOrder = () => {
    if (suggestedNextOrder === null) return;
    setDepartureOrder(String(suggestedNextOrder));
    selectDepartureOrderMode("auto");
    setOrderAvailability(null);
  };

  const pendingFromProbe = remainingProbe
    ? remainingProbe.allocation.lines.reduce(
        (total, line) => total + line.remainingCrates,
        0,
      )
    : null;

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

  const updateLineAssignedCrates = (
    purchaseOrderItemId: string,
    value: string,
  ) => {
    linesTouchedRef.current = true;
    setLines((current) =>
      current.map((line) =>
        line.purchaseOrderItemId === purchaseOrderItemId
          ? { ...line, assignedCrates: value }
          : line,
      ),
    );
    invalidatePreview();
  };

  const updateLineField = (
    purchaseOrderItemId: string,
    field: "plannedAverageWeightKg" | "priceCategoryOverride" | "observations",
    value: string,
  ) => {
    setLines((current) =>
      current.map((line) =>
        line.purchaseOrderItemId === purchaseOrderItemId
          ? { ...line, [field]: value }
          : line,
      ),
    );
  };

  const selectedAssignment = eligibleAssignmentsHook.assignments.find(
    (assignment) => assignment.assignmentId === selectedAssignmentId,
  );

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
        if (!isSubmittingRef.current) handleClose();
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
  }, [handleClose]);

  const parsedLines = lines.map((line) => ({
    purchaseOrderItemId: line.purchaseOrderItemId,
    assignedCrates: parseIntOrNull(line.assignedCrates),
    plannedAverageWeightKg: parseFloatOrNull(line.plannedAverageWeightKg),
    priceCategoryOverride: parseIntOrNull(line.priceCategoryOverride),
    observations: line.observations,
  }));
  const visibleLines = sortByProductPriority<AssignRouteLineState>(
    lines,
    (line) => line.productName,
  );

  const linesAreValid = parsedLines.every(
    (line) =>
      line.assignedCrates !== null &&
      line.assignedCrates >= 0 &&
      line.plannedAverageWeightKg !== null &&
      line.plannedAverageWeightKg > 0 &&
      (line.priceCategoryOverride === null || isPriceCategory(line.priceCategoryOverride)),
  );
  const parsedDepartureOrder = parseIntOrNull(departureOrder);
  const parsedDefaultPriceCategory = parseIntOrNull(defaultPriceCategory);
  const formIsValid =
    Boolean(selectedAssignment) &&
    Boolean(originId) &&
    routeDate.trim().length > 0 &&
    parsedDepartureOrder !== null &&
    parsedDepartureOrder >= 1 &&
    !(orderAvailability !== null && orderAvailability.available === false) &&
    parsedDefaultPriceCategory !== null &&
    isPriceCategory(parsedDefaultPriceCategory) &&
    Boolean(logisticsFarmId) &&
    Boolean(logisticsDestinationId) &&
    linesAreValid;

  const runPreview = async () => {
    if (!formIsValid || isPreviewing) return;
    setIsPreviewing(true);
    setPreviewError(null);
    try {
      const result = await previewRouteAllocation({
        purchaseOrderId: order.supabaseId,
        routeId: null,
        fleetUnitId: selectedAssignment?.fleetUnitId ?? null,
        trailerId: selectedAssignment?.trailerId ?? null,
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
      setPreviewError(normalized.message);
    } finally {
      setIsPreviewing(false);
    }
  };

  const requiresConfirmation = preview?.status === "requires_confirmation";
  const canSubmit =
    formIsValid &&
    preview !== null &&
    (!requiresConfirmation || confirmOverallocation) &&
    !isSubmitting;

  const handleCreate = async () => {
    if (submitLockRef.current || !canSubmit || !selectedAssignment) return;
    setSubmitError(null);
    let estimatedDestinationArrivalT1At: string | null;
    try {
      estimatedDestinationArrivalT1At = estimatedDestinationArrival
        ? datetimeLocalLimaToIso(estimatedDestinationArrival)
        : null;
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "No se pudo interpretar la hora estimada de llegada.",
      );
      return;
    }
    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      // Revalidate the driver's fleet assignment right before creating: if it
      // was finalized or changed while this modal was open, never create the
      // Route with stale driver/unit/trailer IDs (backend is still the final
      // authority, but this avoids an obviously-wrong attempt).
      const currentAssignments = await listDriverFleetAssignments();
      const stillCurrent = currentAssignments.find(
        (assignment) =>
          assignment.supabaseId === selectedAssignment.assignmentId &&
          assignment.endDate === null &&
          assignment.fleetUnitId === selectedAssignment.fleetUnitId &&
          assignment.trailerId === selectedAssignment.trailerId,
      );
      if (!stillCurrent) {
        setSelectedAssignmentId("");
        eligibleAssignmentsHook.refresh();
        setSubmitError(
          "La asignación de flota del chofer cambió. Seleccione nuevamente el chofer.",
        );
        return;
      }

      const requestId = crypto.randomUUID();
      const result = await createRoute({
        requestId,
        purchaseOrderId: order.supabaseId,
        expectedCommercialVersion: order.commercialVersion,
        originId,
        routeDate,
        departureOrder:
          departureOrderMode === "auto" ? null : parsedDepartureOrder,
        defaultPriceCategory: parsedDefaultPriceCategory ?? 1,
        driverId: selectedAssignment.driverId,
        fleetUnitId: selectedAssignment.fleetUnitId,
        trailerId: selectedAssignment.trailerId,
        farmId: logisticsFarmId,
        carrierId: logisticsCarrierId || null,
        destinationId: logisticsDestinationId,
        destination: null,
        observations: observations.trim() || null,
        estimatedDestinationArrivalT1At,
        confirmOverallocation,
        lines: parsedLines.map((line, index) => ({
          purchaseOrderItemId: line.purchaseOrderItemId,
          assignedCrates: line.assignedCrates ?? 0,
          plannedAverageWeightKg: line.plannedAverageWeightKg ?? 0,
          priceCategory: line.priceCategoryOverride,
          observations: line.observations.trim() || null,
          displayOrder: index + 1,
        })),
      });
      if (result.status === "requires_confirmation") {
        setPreview({
          status: result.status,
          allocation: result.allocation,
          warnings: result.warnings,
        });
        setConfirmOverallocation(false);
        setSubmitError(
          "El Pedido cambió y ahora hay exceso de asignación. Revise la vista previa y confirme nuevamente.",
        );
        return;
      }
      if (result.route) {
        setEstimatedDestinationArrival("");
        onCreated(result.route);
      }
    } catch (error) {
      const normalized =
        error instanceof RouteRepositoryError
          ? error
          : normalizeRouteRepositoryError(error);
      if (normalized.code === "departure_order_conflict") {
        const conflictOrder = parseIntOrNull(departureOrder);
        let message =
          conflictOrder !== null
            ? `El orden de salida #${conflictOrder} ya está utilizado para ${formatRouteDate(routeDate)}.`
            : normalized.message;
        try {
          const suggestion = await getNextRouteDepartureOrder(routeDate);
          setSuggestedNextOrder(suggestion.nextDepartureOrder);
          message += ` El siguiente disponible es #${suggestion.nextDepartureOrder}.`;
        } catch {
          // Keep the base message; the suggestion is a UX nicety.
        }
        if (conflictOrder !== null) {
          setOrderAvailability({ checkedOrder: conflictOrder, available: false });
        }
        setSubmitError(message);
      } else {
        setSubmitError(normalized.message);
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
        if (event.target === event.currentTarget && !isSubmitting) handleClose();
      }}
    >
      <div className="flex min-h-full items-start justify-center sm:items-center">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="assign-route-title"
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-800 px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="font-mono text-xs font-bold text-[#d455a9]">
              {order.code}
            </p>
            <h2
              id="assign-route-title"
              className="mt-1 text-lg font-bold text-slate-100"
            >
              Crear ruta
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {order.supplierName} · {order.farmName ?? "Sin granja"}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            aria-label="Cerrar"
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <div className="space-y-5">
            {isProbingRemaining && (
              <p className="flex items-center gap-2 text-xs text-slate-500">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Calculando jabas pendientes por programar…
              </p>
            )}
            {!isProbingRemaining && pendingFromProbe !== null && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-sm text-slate-300">
                Pendiente por programar:{" "}
                <span className="font-semibold text-slate-100">
                  {pendingFromProbe} jabas
                </span>
              </div>
            )}
            {!isProbingRemaining && probeError && (
              <p className="text-xs text-amber-300">
                No se pudo calcular el pendiente exacto ({probeError}). Los
                valores prellenados usan el total pedido; revise la vista
                previa antes de crear la Ruta.
              </p>
            )}

            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              A · Programación
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label>
                <span className={LABEL_CLASS}>Origen *</span>
                {originCatalog.isLoading && originCatalog.origins.length === 0 ? (
                  <p className="mt-1 flex min-h-11 items-center gap-2 text-xs text-slate-500">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Cargando orígenes…
                  </p>
                ) : (
                  <SearchableSelect
                    value={originId}
                    onChange={setOriginId}
                    placeholder="Seleccionar origen"
                    searchPlaceholder="Buscar por código o nombre"
                    emptyMessage="Sin orígenes activos"
                    options={originCatalog.origins
                      .filter((candidate) => candidate.activo)
                      .map((candidate) => ({
                        value: candidate.supabaseId,
                        label: `${candidate.id_origen} — ${candidate.nombre}`,
                        searchText: candidate.id_origen,
                      }))}
                    className={`mt-1 ${INPUT_CLASS}`}
                  />
                )}
                {!originCatalog.isLoading &&
                  originCatalog.origins.filter((candidate) => candidate.activo).length === 0 && (
                    <p className="mt-1 text-xs text-amber-300">
                      No hay orígenes activos registrados en el catálogo. Selecciona un origen.
                    </p>
                  )}
              </label>
              <label>
                <span className={LABEL_CLASS}>Fecha de la ruta</span>
                <input
                  type="date"
                  value={routeDate}
                  min={defaultRouteDate(order.dispatchDate)}
                  onChange={(event) => setRouteDate(event.target.value)}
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
                  onChange={(event) => updateDepartureOrder(event.target.value)}
                  onBlur={checkDepartureOrderAvailability}
                  aria-invalid={orderAvailability?.available === false}
                  className={`mt-1 ${INPUT_CLASS}`}
                />
                {orderAvailability?.available === false ? (
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    #{orderAvailability.checkedOrder} ya está utilizado.
                    {suggestedNextOrder !== null && (
                      <button
                        type="button"
                        onClick={useSuggestedDepartureOrder}
                        className="font-bold text-[#e17cbd] underline-offset-2 hover:underline"
                      >
                        Usar #{suggestedNextOrder}
                      </button>
                    )}
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-500">
                    {isCheckingOrder
                      ? "Calculando…"
                      : departureOrderMode === "auto"
                        ? "Sugerido automáticamente"
                        : "Editado manualmente"}
                  </p>
                )}
              </label>
              <label>
                <span className={LABEL_CLASS}>
                  Hora estimada de llegada al destino
                </span>
                <input
                  type="datetime-local"
                  value={estimatedDestinationArrival}
                  onChange={(event) =>
                    setEstimatedDestinationArrival(event.target.value)
                  }
                  className={`mt-1 ${INPUT_CLASS}`}
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Opcional · Hora de Perú
                </p>
              </label>
              <label>
                <span className={LABEL_CLASS}>Categoría de precio por defecto</span>
                <select
                  value={defaultPriceCategory}
                  onChange={(event) =>
                    setDefaultPriceCategory(event.target.value)
                  }
                  className={`mt-1 ${INPUT_CLASS}`}
                >
                  {PRICE_CATEGORIES.map((category) => (
                    <option key={category} value={category}>{priceCategoryLabel(category)}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                B · Logística
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Propia de esta Ruta — {order.supplierName}.
              </p>
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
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
                      onChange={setLogisticsFarmId}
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
                  {!isLoadingFarms && !farmsError && supplierFarms.filter((farm) => farm.activo).length === 0 && (
                    <p className="mt-1 text-xs text-amber-300">
                      Este proveedor no tiene granjas activas registradas.
                    </p>
                  )}
                  {farmsError && (
                    <p className="mt-1 text-xs text-amber-300">{farmsError}</p>
                  )}
                </label>
                <label>
                  <span className={LABEL_CLASS}>Transportista (opcional)</span>
                  {carrierCatalog.isLoading && carrierCatalog.carriers.length === 0 ? (
                    <p className="mt-1 flex min-h-11 items-center gap-2 text-xs text-slate-500">
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Cargando transportistas…
                    </p>
                  ) : (
                    <SearchableSelect
                      value={logisticsCarrierId}
                      onChange={setLogisticsCarrierId}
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
                  )}
                </label>
                <label>
                  <span className={LABEL_CLASS}>Destino</span>
                  {destinationCatalog.isLoading && destinationCatalog.destinations.length === 0 ? (
                    <p className="mt-1 flex min-h-11 items-center gap-2 text-xs text-slate-500">
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Cargando destinos…
                    </p>
                  ) : (
                    <SearchableSelect
                      value={logisticsDestinationId}
                      onChange={setLogisticsDestinationId}
                      placeholder="Seleccionar destino"
                      searchPlaceholder="Buscar por código o nombre"
                      emptyMessage="Sin destinos activos"
                      options={destinationCatalog.destinations
                        .filter((destination) => destination.activo)
                        .map((destination) => ({
                          value: destination.supabaseId,
                          label: `${destination.id_destino} — ${destination.nombre}`,
                          searchText: destination.id_destino,
                        }))}
                      className={`mt-1 ${INPUT_CLASS}`}
                    />
                  )}
                  {!destinationCatalog.isLoading &&
                    destinationCatalog.destinations.filter((destination) => destination.activo).length === 0 && (
                      <p className="mt-1 text-xs text-amber-300">
                        No hay destinos activos registrados en el catálogo.
                      </p>
                    )}
                </label>
              </div>
            </div>

            {logisticsFarmId && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <button
                  type="button"
                  onClick={() => setIsFarmReferenceOpen((current) => !current)}
                  className="flex w-full items-center justify-between text-left"
                >
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Referencia de granja
                  </h3>
                  {isFarmReferenceOpen ? (
                    <ChevronUp className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  )}
                </button>
                {isFarmReferenceOpen && (
                  <dl className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <dt className={LABEL_CLASS}>Tiempo ida (ref.)</dt>
                      <dd className="mt-1 text-sm text-slate-300">
                        {formatMinutes(farmReference?.estimatedOutboundMinutes ?? null)}
                      </dd>
                    </div>
                    <div>
                      <dt className={LABEL_CLASS}>Distancia ida (ref.)</dt>
                      <dd className="mt-1 text-sm text-slate-300">
                        {formatDistanceKm(farmReference?.outboundDistanceKm ?? null)}
                      </dd>
                    </div>
                    <div>
                      <dt className={LABEL_CLASS}>Tiempo vuelta (ref.)</dt>
                      <dd className="mt-1 text-sm text-slate-300">
                        {formatMinutes(farmReference?.estimatedReturnMinutes ?? null)}
                      </dd>
                    </div>
                    <div>
                      <dt className={LABEL_CLASS}>Distancia vuelta (ref.)</dt>
                      <dd className="mt-1 text-sm text-slate-300">
                        {formatDistanceKm(farmReference?.returnDistanceKm ?? null)}
                      </dd>
                    </div>
                  </dl>
                )}
              </div>
            )}

            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              C · Recursos
            </h3>
            <label className="block max-w-md">
              <span className={LABEL_CLASS}>Chofer</span>
              {eligibleAssignmentsHook.isLoading &&
              !eligibleAssignmentsHook.hasLoaded ? (
                <p className="mt-1 flex min-h-11 items-center gap-2 text-xs text-slate-500">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Cargando choferes con asignación de flota…
                </p>
              ) : eligibleAssignmentsHook.assignments.length === 0 ? (
                <div className="mt-1 rounded-xl border border-dashed border-slate-700 bg-slate-950/50 px-3 py-2.5 text-xs text-slate-400">
                  No hay choferes activos con una asignación de flota compatible.
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      navigate("/flota");
                    }}
                    className="ml-1 font-bold text-[#e17cbd] underline-offset-2 hover:underline"
                  >
                    Gestionar flota
                  </button>
                </div>
              ) : (
                <SearchableSelect
                  value={selectedAssignmentId}
                  onChange={selectAssignment}
                  placeholder="Seleccionar chofer"
                  options={eligibleAssignmentsHook.assignments.map((assignment) => ({
                    value: assignment.assignmentId,
                    label: `${assignment.driverName} (${assignment.driverCode})`,
                    searchText: assignment.driverCode,
                  }))}
                  className={`mt-1 ${INPUT_CLASS}`}
                />
              )}
              {selectedAssignment && (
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
                  Ver asignación (chofer, unidad y carreta)
                </button>
              )}
            </label>

            {selectedAssignment && isAssignmentDetailOpen && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Asignación de flota vigente
                </h3>
                <dl className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className={LABEL_CLASS}>Chofer</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-200">
                      {selectedAssignment.driverName}
                    </dd>
                    <dd className="mt-0.5 font-mono text-[11px] text-slate-500">
                      {selectedAssignment.driverCode}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className={LABEL_CLASS}>Transportista</dt>
                    <dd className="mt-1 truncate text-sm font-semibold text-slate-200">
                      {selectedAssignment.carrierName
                        ? [selectedAssignment.carrierCode, selectedAssignment.carrierName]
                            .filter(Boolean)
                            .join(" · ")
                        : "Sin transportista"}
                    </dd>
                  </div>
                  <div>
                    <dt className={LABEL_CLASS}>Tipo de vehículo</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-200">
                      {routeVehicleTypeLabel(selectedAssignment.vehicleType)}
                    </dd>
                  </div>
                  <div>
                    <dt className={LABEL_CLASS}>Fecha de inicio de asignación</dt>
                    <dd className="mt-1 text-sm text-slate-300">
                      {selectedAssignment.startDate}
                    </dd>
                  </div>
                </dl>

                <dl className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-800 pt-4 sm:grid-cols-3">
                  <div>
                    <dt className={LABEL_CLASS}>
                      {routeVehicleTypeLabel(selectedAssignment.vehicleType)}{" "}
                      · {selectedAssignment.fleetUnitCode} ·{" "}
                      {selectedAssignment.fleetUnitPlate}
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-200">
                      {selectedAssignment.vehicleType === "tractor"
                        ? "Sin capacidad propia (tracto)"
                        : [
                            selectedAssignment.fleetUnitCapacityCrates !== null
                              ? `${selectedAssignment.fleetUnitCapacityCrates} jabas`
                              : null,
                            selectedAssignment.fleetUnitMaxPayloadKg !== null
                              ? formatMaxPayloadKg(
                                  selectedAssignment.fleetUnitMaxPayloadKg,
                                )
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "No definida"}
                    </dd>
                  </div>
                  <div>
                    <dt className={LABEL_CLASS}>
                      Carreta
                      {selectedAssignment.trailerId
                        ? ` · ${selectedAssignment.trailerCode} · ${selectedAssignment.trailerPlate ?? "—"}`
                        : ""}
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-200">
                      {selectedAssignment.trailerId
                        ? [
                            selectedAssignment.trailerCapacityCrates !== null
                              ? `${selectedAssignment.trailerCapacityCrates} jabas`
                              : null,
                            selectedAssignment.trailerMaxPayloadKg !== null
                              ? formatMaxPayloadKg(
                                  selectedAssignment.trailerMaxPayloadKg,
                                )
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "No definida"
                        : "Sin carreta"}
                    </dd>
                  </div>
                  <div>
                    <dt className={LABEL_CLASS}>Capacidad efectiva total</dt>
                    <dd className="mt-1 text-sm font-bold text-slate-100">
                      {(() => {
                        const effective = computeEffectiveCapacity(
                          selectedAssignment.vehicleType,
                          selectedAssignment.fleetUnitCapacityCrates,
                          selectedAssignment.fleetUnitMaxPayloadKg,
                          selectedAssignment.trailerCapacityCrates,
                          selectedAssignment.trailerMaxPayloadKg,
                        );
                        return `${effective.crates} jabas · ${formatMaxPayloadKg(effective.kg)}`;
                      })()}
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            <label className="block">
              <span className={LABEL_CLASS}>Observaciones</span>
              <textarea
                value={observations}
                onChange={(event) => setObservations(event.target.value)}
                rows={2}
                className={`mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]`}
              />
            </label>

            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Producto</th>
                    <th className="px-4 py-3 text-right">Pedidas</th>
                    <th className="px-4 py-3 text-right">Jabas a asignar</th>
                    <th className="px-4 py-3 text-right">Aves/jaba</th>
                    <th className="px-4 py-3 text-right">Peso promedio (kg)</th>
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
                          Rango: {line.requestedMinWeight.toFixed(3)} –{" "}
                          {line.requestedMaxWeight.toFixed(3)} kg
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
                            updateLineAssignedCrates(
                              line.purchaseOrderItemId,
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
                          <option value="">Heredar</option>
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

            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              D · Resumen
            </h3>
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
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-slate-800 px-4 py-4 sm:px-6">
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className="min-h-11 rounded-xl border border-slate-700 px-4 text-xs font-bold text-slate-300 transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void handleCreate()}
            disabled={!canSubmit}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#971d75] px-5 text-xs font-bold text-white transition-colors hover:bg-[#801862] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d455a9]"
          >
            {isSubmitting && (
              <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            Crear Ruta
          </button>
        </footer>
      </section>
      </div>
    </div>,
    document.body,
  );
}
