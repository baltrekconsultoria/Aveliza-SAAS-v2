import type {PurchaseRow} from './intF035PurchaseTypes';
import {WarehouseT2ConnectedTickets,type ConnectedSimulation} from './WarehouseT2ConnectedSimulation';
import { IntF035HmiContextQa } from "./IntF035HmiContextQa";
import { R7HmiHeading } from "./WarehouseT2R7Presentation";
import { AlertTriangle, CircleAlert, Maximize2, Minimize2, Scale, WifiOff } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { ScaleReading, WarehouseT2PreviewCapture, WarehouseT2QaCapturedProduct, WarehouseT2QaWeighingMode, WarehouseT2ReceptionContext, WarehouseT2ReceptionContextOption } from "./types";
import { summarizeWarehouseT2QaSession } from "./weighingCalculations";
import { appendWarehouseT2NumericQaBuffer, beginWarehouseT2NumericQaEdit, cancelWarehouseT2NumericQaEdit, confirmWarehouseT2NumericQaEdit, eraseWarehouseT2NumericQaBuffer, validateWarehouseT2NumericQaInput, warehouseT2NumericQaFields, type WarehouseT2NumericQaField } from "./warehouseT2NumericQaEditing";
import { isWarehouseT2QaCaptureCurrent, isWarehouseT2QaCaptureRegistered, pendingWarehouseT2QaRegistrationCount, warehouseT2QaDestinations, type WarehouseT2QaRegistration } from "./warehouseT2QaRegistrationModel";
import { createWarehouseT2QaShortcut, editWarehouseT2QaShortcut, listActiveWarehouseT2QaShortcuts, setWarehouseT2QaShortcutActive, type WarehouseT2QaProduct, type WarehouseT2QaShortcut } from "./warehouseT2QaShortcuts";
import { associateWarehouseT2QaCapture, calculateWarehouseT2QaTicketTotals, canCloseWarehouseT2QaTicket, closeWarehouseT2QaTicket, getWarehouseT2QaTicket, hasWarehouseT2QaPendingReweighing, isWarehouseT2QaCaptureAssociated, isWarehouseT2QaWeighingActive, listWarehouseT2QaClosedTickets, listWarehouseT2QaOpenTicketsByPosition, type WarehouseT2QaTicket } from "./warehouseT2QaTicketModel";
import { findWarehouseT2QaCrateType } from "./warehouseT2QaCrateTypes";
import { isWarehouseT2QaUnitsWeighing } from "./warehouseT2QaWeighingMode";
import { pendingWarehouseT2QaTicketLogisticsContext, pendingWarehouseT2QaWeighingLogisticsContext, presentWarehouseT2QaReference } from "./warehouseT2QaLogisticsContext";
import { validateWarehouseT2QaCapture, warehouseT2QaCaptureReasonMessage } from "./warehouseT2QaCaptureEligibility";
import { WarehouseT2DispatchCustomerBlocks } from "./WarehouseT2DispatchCustomerBlocks";
import type { DispatchCustomerBlock } from "./warehouseT2DispatchSequenceModel";
import { warehouseT2PurchaseOrderStatusLabel } from "./warehouseT2StatusLabels";

type Props = { qaCaptureArchive?: boolean; connectedSimulation?: ConnectedSimulation; evaluationSimulatedReadings?: boolean; evaluationDetails?: Readonly<Record<string,string>>; evaluationReadOnly?: boolean; syntheticContext?: boolean; syntheticModules?: readonly { id: string; purchaseOrderId: string; label: string }[]; syntheticRouteRows?: readonly PurchaseRow[]; syntheticPanel?: boolean; hardwareReadOnly?: boolean; readings: readonly ScaleReading[]; captures: WarehouseT2PreviewCapture[]; qaRegistrations: readonly WarehouseT2QaRegistration[]; onConfirmQaRegistration(captureId: string, destinationId: string): void; tickets: readonly WarehouseT2QaTicket[]; selectedTicketId: string | null; selectedTicket: WarehouseT2QaTicket | null; onCreateTicket(position: number): void; onSelectTicket(id: string | null): void; onTicketsChange(tickets: readonly WarehouseT2QaTicket[]): void; pendingReweighingCaptureId: string | null; pendingReweighingTicketCode: string | null; onContinueReweighing(): void; onStartReweighing(ticketId: string, captureId: string, operatorId: string, operatorDisplay: string, additionalText: string): string | null; weighingMode: WarehouseT2QaWeighingMode; onSelectWeighingMode(mode: WarehouseT2QaWeighingMode): void; /** Synthetic demo only: it has no crate catalogue. The operational app never enables it. */
  syntheticTareEntry?: boolean; cantidadJabas: number; taraUnitaria: number; selectedCrateTypeCode: string | null; onSelectCrateType(code: string): void; avesPorJaba: number; avesReales: number; avesRealesManuallyCorrected: boolean; taraTotal: number; avesTeoricas: number | null; selectedProduct: WarehouseT2QaCapturedProduct | null; onClearProduct(): void; onCantidadJabas(value: string): void; onTaraUnitaria(value: string): void; onAvesPorJaba(value: string): void; onAvesReales(value: string): void; onCapture(reading: ScaleReading, numericEditPending: boolean): string | null; shortcuts: readonly WarehouseT2QaShortcut[]; selectedShortcutId: string | null; onSelectShortcut(shortcut: WarehouseT2QaShortcut): void; onShortcutsChange(shortcuts: readonly WarehouseT2QaShortcut[]): void; contextOptions: WarehouseT2ReceptionContextOption[]; selectedContextId: string; onSelectContext(value: string): void; receptionContext: WarehouseT2ReceptionContext | null; contextsStatus: "loading" | "success" | "error"; contextStatus: "idle" | "loading" | "success" | "error"; contextError: string | null; dispatchCustomerBlocks: readonly DispatchCustomerBlock[]; selectedDispatchCustomerKey: string | null; onSelectDispatchCustomer(key: string | null): void; };

const prototypeLists = Array.from({ length: 7 }, (_, index) => index + 1);
const quickCrateTypeCodes = ["M", "JA", "JC", "JM"];
const compactCrateTypeCodes = ["CU", "BM", "BMA", "BA", "BT", "JS", "BJ", "BP"];
const numericKeyClass = "min-h-11 rounded border border-zinc-300 bg-white px-0.5 font-bold text-zinc-900 outline-none hover:border-cyan-700 hover:bg-cyan-50 focus-visible:ring-2 focus-visible:ring-cyan-700";
const choiceClass = "min-h-11 rounded-md border border-zinc-400 bg-white font-semibold text-zinc-900 outline-none hover:border-cyan-700 hover:bg-cyan-50 focus-visible:ring-2 focus-visible:ring-cyan-700 aria-pressed:border-cyan-800 aria-pressed:bg-cyan-100 aria-pressed:text-cyan-950 disabled:cursor-not-allowed disabled:opacity-60";
const formatKg = (value: number) => `${value.toFixed(2)} kg`;
const captureProductLabel = (capture: WarehouseT2PreviewCapture) => capture.product ? `${capture.product.description} (${capture.product.code})` : "No seleccionado";
const captureContainerLabel = (capture: WarehouseT2PreviewCapture) => isWarehouseT2QaUnitsWeighing(capture)
  ? `Envase: ${capture.container.code ?? "SE"} (Sin envase) · Tara: ${capture.container.tareKg.toFixed(1)} kg · Pesaje sin jabas (por unidades)`
  : capture.container.mode === "catalog"
  ? `Envase: ${capture.container.code} · Tara: ${capture.container.tareKg.toFixed(1)} kg/jaba`
  : `Envase: Sin selección · Tara: ${capture.container.origin === "manual" ? "Manual" : "Predeterminada QA"}, ${capture.container.tareKg.toFixed(1)} kg/jaba`;
const ticketCloseMessage = (ticket: WarehouseT2QaTicket, reason: string) => reason === "ticket_not_closable"
  ? hasWarehouseT2QaPendingReweighing(ticket)
    ? "No se puede cerrar: hay un repesaje pendiente. Registre su nueva lectura estable antes de cerrar."
    : !ticket.weighings.some(isWarehouseT2QaWeighingActive)
      ? "No se puede cerrar: no queda ninguna pesada vigente válida. Las anuladas se conservan solo en el historial."
      : "No se puede cerrar: revise las pesadas vigentes. Aves y peso neto deben ser mayores que cero; jabas mayores que cero, o cero jabas solo con envase SE (sin jabas)."
  : `No se pudo cerrar el ticket (${reason}). Revise los datos de las pesadas.`;
const ticketLogisticsSummary = (ticket: WarehouseT2QaTicket) => {
  const context = ticket.logisticsContext ?? pendingWarehouseT2QaTicketLogisticsContext;
  return `Operación: ${context.operation ?? "Pendiente de asignación"} · Destino: ${presentWarehouseT2QaReference(context.destination, "Destino no asignado")} · Documento: ${presentWarehouseT2QaReference(context.document, "Documento pendiente")} · Cliente: ${presentWarehouseT2QaReference(context.customer, "Cliente pendiente de vinculación")}`;
};
const weighingLogisticsSummary = (logisticsContext: WarehouseT2QaTicket["weighings"][number]["logisticsContext"]) => {
  const context = logisticsContext ?? pendingWarehouseT2QaWeighingLogisticsContext;
  return `Recorrido: ${context.routeKind ?? "Pendiente de asignación"} · Origen: ${presentWarehouseT2QaReference(context.origin, "Origen no registrado")} · Destino: ${presentWarehouseT2QaReference(context.destination, "Destino no asignado")} · Lote: ${presentWarehouseT2QaReference(context.lot, "Lote pendiente")}`;
};
const trapDialogFocus = (event: ReactKeyboardEvent<HTMLElement>) => {
  if (event.key !== "Tab") return;
  const focusable = Array.from(event.currentTarget.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')) as HTMLElement[];
  if (focusable.length === 0) return;
  const currentIndex = focusable.indexOf(document.activeElement as HTMLElement);
  if (event.shiftKey && currentIndex <= 0) { event.preventDefault(); focusable.at(-1)?.focus(); }
  else if (!event.shiftKey && currentIndex === focusable.length - 1) { event.preventDefault(); focusable[0]?.focus(); }
};

function NumberField({ label, value }: { label: string; value: number | string }) {
  return <div className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}<output aria-label={`${label}: ${value}. Solo lectura; use Editar ${label}.`} className="mt-1 flex min-h-11 w-full cursor-default items-center justify-end rounded-sm border border-slate-600 bg-slate-950 px-2 text-right text-sm font-semibold text-slate-100 select-none">{value}</output></div>;
}

export function WarehouseT2WeighingHmi(props: Props) {
  const [weighingFocus, setWeighingFocus] = useState(false);
  const [evaluationCrates,setEvaluationCrates]=useState<number|null>(null),[evaluationTare,setEvaluationTare]=useState<number|null>(null),[evaluationDraftId,setEvaluationDraftId]=useState<string|null>(null);
  const evaluationAssignment=props.connectedSimulation?.assignments.find(item=>item.id===props.connectedSimulation?.selectedAssignmentId);
  useEffect(()=>{setEvaluationCrates(null);setEvaluationTare(findWarehouseT2QaCrateType(props.connectedSimulation?.assignments.find(item=>item.id===props.connectedSimulation?.selectedAssignmentId)?.crate)?.tareKg??null);setEvaluationDraftId(props.connectedSimulation?.selectedAssignmentId??null);setActiveNumericField(null);setNumericEditBuffer("");},[props.connectedSimulation?.selectedAssignmentId]);
  const [isCaptureTrayOpen, setIsCaptureTrayOpen] = useState(false);
  const [activeNumericField, setActiveNumericField] = useState<WarehouseT2NumericQaField | null>(null);
  const [numericEditBuffer, setNumericEditBuffer] = useState("");
  const [numericEditError, setNumericEditError] = useState<string | null>(null);
  const [preparedCaptureId, setPreparedCaptureId] = useState<string | null>(null);
  const [destinationId, setDestinationId] = useState("");
  const [registrationNotice, setRegistrationNotice] = useState(false);
  const [syntheticModuleId, setSyntheticModuleId] = useState("");
  useEffect(() => setSyntheticModuleId(""), [props.selectedContextId]);
  const [isShortcutConfigOpen, setIsShortcutConfigOpen] = useState(false);
  const [editingShortcutId, setEditingShortcutId] = useState<string | null>(null);
  const [shortcutCode, setShortcutCode] = useState("");
  const [productCode, setProductCode] = useState("M");
  const [productDescription, setProductDescription] = useState("Macho");
  const [shortcutBirds, setShortcutBirds] = useState("6");
  const [shortcutError, setShortcutError] = useState<string | null>(null);
  const [ticketDetailId, setTicketDetailId] = useState<string | null>(null);
  const [isClosedHistoryOpen, setIsClosedHistoryOpen] = useState(false);
  const [isCloseTicketConfirmationOpen, setIsCloseTicketConfirmationOpen] = useState(false);
  const [ticketCloseError, setTicketCloseError] = useState<string | null>(null);
  const [reweighingCaptureId, setReweighingCaptureId] = useState<string | null>(null);
  const [reweighingNote, setReweighingNote] = useState("");
  const [ticketNotice, setTicketNotice] = useState<string | null>(null);
  const [isOtherCratesOpen, setIsOtherCratesOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const restoreCaptureFocus = useRef(false);
  const modeButtonRef = useRef<HTMLButtonElement>(null);
  const ticketDetailCloseRef = useRef<HTMLButtonElement>(null);
  const ticketDetailTriggerRef = useRef<HTMLButtonElement>(null);
  const numericEditReplacementPending = useRef(false);
  const numericEditorRef = useRef<HTMLElement>(null);
  const numericEditTriggerRef = useRef<HTMLButtonElement>(null);
  const unitsMode = props.weighingMode === "UNITS_NO_CRATE";
  const selectedContainer = props.selectedCrateTypeCode ? { mode: "catalog" as const, code: props.selectedCrateTypeCode, tareKg: props.taraUnitaria } : null;
  const currentCaptures = props.captures.filter(capture => isWarehouseT2QaCaptureCurrent(props.tickets, capture.id));
  const summary = summarizeWarehouseT2QaSession(currentCaptures);
  const historicalSummary = summarizeWarehouseT2QaSession(props.captures);
  const pendingRegistrationCount = pendingWarehouseT2QaRegistrationCount(currentCaptures, props.qaRegistrations);
  const preparedCapture = props.captures.find((capture) => capture.id === preparedCaptureId) ?? null;
  const destination = warehouseT2QaDestinations.find((item) => item.id === destinationId) ?? null;
  const openTicketsByPosition = listWarehouseT2QaOpenTicketsByPosition(props.tickets);
  const ticketDetail = getWarehouseT2QaTicket(props.tickets, ticketDetailId);
  const closedTickets = listWarehouseT2QaClosedTickets(props.tickets);
  const cancelQaRegistration = () => { setPreparedCaptureId(null); setDestinationId(""); };
  const resetShortcutForm = () => { setEditingShortcutId(null); setShortcutCode(""); setProductCode("M"); setProductDescription("Macho"); setShortcutBirds("6"); setShortcutError(null); };
  const beginShortcutEdit = (shortcut: WarehouseT2QaShortcut) => { setEditingShortcutId(shortcut.id); setShortcutCode(shortcut.code); setProductCode(shortcut.product.code); setProductDescription(shortcut.product.description); setShortcutBirds(String(shortcut.birdsPerCrate)); setShortcutError(null); };
  const chooseProduct = (value: string) => { const product = products.find((item) => `${item.code}|${item.description}` === value); if (product) { setProductCode(product.code); setProductDescription(product.description); } };
  const saveShortcut = () => { const draft = { code: shortcutCode, product: { code: productCode, description: productDescription }, birdsPerCrate: Number(shortcutBirds) }; const id = editingShortcutId ?? `qa-shortcut-${Date.now()}-${props.shortcuts.length + 1}`; const outcome = editingShortcutId ? editWarehouseT2QaShortcut(props.shortcuts, editingShortcutId, draft) : createWarehouseT2QaShortcut(props.shortcuts, draft, id); if (outcome.errors.length) { setShortcutError(outcome.errors.join(" ")); return; } props.onShortcutsChange(outcome.catalog); resetShortcutForm(); };
  const activeShortcuts = listActiveWarehouseT2QaShortcuts(props.shortcuts);
  const products: WarehouseT2QaProduct[] = Array.from(new Map(props.shortcuts.map((item) => [`${item.product.code}|${item.product.description}`, item.product])).values());

  useEffect(() => {
    if (!isCaptureTrayOpen) return;
    restoreCaptureFocus.current = true;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") { if (preparedCaptureId) cancelQaRegistration(); else setIsCaptureTrayOpen(false); } };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCaptureTrayOpen, preparedCaptureId]);

  useEffect(() => {
    if (!isCaptureTrayOpen && restoreCaptureFocus.current) {
      triggerRef.current?.focus({ preventScroll: true });
      restoreCaptureFocus.current = false;
    }
  }, [isCaptureTrayOpen]);

  useEffect(() => {
    if (!ticketDetailId) return;
    ticketDetailCloseRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (isCloseTicketConfirmationOpen) setIsCloseTicketConfirmationOpen(false);
      else setTicketDetailId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ticketDetailId, isCloseTicketConfirmationOpen]);

  useEffect(() => {
    if (!ticketDetailId) ticketDetailTriggerRef.current?.focus();
  }, [ticketDetailId]);

  const numericValues: Record<WarehouseT2NumericQaField, number> = { cantidadJabas: props.connectedSimulation ? evaluationCrates??0 : props.cantidadJabas, taraUnitaria: props.connectedSimulation ? evaluationTare??0 : props.taraUnitaria, avesPorJaba: props.avesPorJaba, avesReales: props.avesReales };
  const numericCallbacks: Record<WarehouseT2NumericQaField, (value: string) => void> = { cantidadJabas: props.onCantidadJabas, taraUnitaria: props.onTaraUnitaria, avesPorJaba: props.onAvesPorJaba, avesReales: props.onAvesReales };
  const availableScaleCount = props.readings.filter((reading) => reading.online && reading.stable && reading.weightKg > 0).length;
  const captureValidation = (reading: ScaleReading) => validateWarehouseT2QaCapture({ reading, crateCount: props.cantidadJabas, tarePerCrateKg: props.taraUnitaria, birdsPerCrate: unitsMode ? null : props.avesPorJaba, actualBirds: props.avesReales, product: props.selectedProduct, container: selectedContainer, numericEditPending: Boolean(activeNumericField), weighingMode: props.weighingMode });
  const eligibleScaleCount = props.readings.filter((reading) => captureValidation(reading).ok).length;
  const availableReading = props.readings.find((reading) => reading.online && reading.stable && reading.weightKg > 0);
  const captureBlockReason = availableReading ? captureValidation(availableReading) : null;
  const captureDiagnostic = availableScaleCount === 0
    ? "No hay balanza disponible: espere una escena con lectura online, estable y peso bruto positivo."
    : eligibleScaleCount === 0
      ? `No hay captura elegible: ${captureBlockReason && captureBlockReason.ok === false ? warehouseT2QaCaptureReasonMessage(captureBlockReason.reason) : "revise la configuración QA."}`
      : null;
  const activeNumericDescriptor = warehouseT2NumericQaFields.find((field) => field.id === activeNumericField) ?? null;
  const numericEditValidation = activeNumericField ? props.connectedSimulation && activeNumericField==='cantidadJabas' ? (!/^\d+$/.test(numericEditBuffer)||!Number.isSafeInteger(Number(numericEditBuffer))||Number(numericEditBuffer)<1||(!props.connectedSimulation.allowDiscrepancy&&Number(numericEditBuffer)>(evaluationAssignment?.crates??0))?(props.connectedSimulation.allowDiscrepancy?'Indique jabas positivas.':'Indique jabas positivas sin superar la asignación.'):null) : validateWarehouseT2NumericQaInput(activeNumericField, numericEditBuffer) : null;
  const numericEditErrorMessage = numericEditError ?? numericEditValidation;
  const isNumericEditValid = activeNumericField !== null && numericEditValidation === null;
  const beginNumericEdit = (field: WarehouseT2NumericQaField) => { const session = beginWarehouseT2NumericQaEdit(field, numericValues[field]); setActiveNumericField(session.field); setNumericEditBuffer(session.buffer); setNumericEditError(null); numericEditReplacementPending.current = true; };
  const cancelNumericEdit = () => { const session = cancelWarehouseT2NumericQaEdit(); setActiveNumericField(session.field); setNumericEditBuffer(session.buffer); setNumericEditError(null); numericEditReplacementPending.current = false; numericEditTriggerRef.current?.focus(); };
  const appendNumericKey = (key: string) => { const replaceCurrentValue = numericEditReplacementPending.current; numericEditReplacementPending.current = false; setNumericEditBuffer((current) => appendWarehouseT2NumericQaBuffer(current, key, replaceCurrentValue)); setNumericEditError(null); };
  const eraseNumericKey = () => { setNumericEditBuffer((current) => eraseWarehouseT2NumericQaBuffer(current)); numericEditReplacementPending.current = false; setNumericEditError(null); };
  const clearNumericEdit = () => { setNumericEditBuffer(""); numericEditReplacementPending.current = false; setNumericEditError(null); };
  const confirmQaRegistration = () => { if (!preparedCapture || !destination || !isWarehouseT2QaCaptureCurrent(props.tickets, preparedCapture.id)) return; props.onConfirmQaRegistration(preparedCapture.id, destination.id); cancelQaRegistration(); setRegistrationNotice(true); };
  const confirmNumericEdit = () => {
    if(props.connectedSimulation && activeNumericField){if(numericEditValidation){setNumericEditError(numericEditValidation);return;}if(activeNumericField==='cantidadJabas')setEvaluationCrates(Number(numericEditBuffer));else if(activeNumericField==='taraUnitaria')setEvaluationTare(Number(numericEditBuffer));cancelNumericEdit();return;}
    const result = confirmWarehouseT2NumericQaEdit({ field: activeNumericField, buffer: numericEditBuffer });
    if ("error" in result) { setNumericEditError(result.error); return; }
    numericCallbacks[result.field](result.value);
    cancelNumericEdit();
  };
  const selectTicket = (id: string, openDetail = false) => { if (activeNumericField) { setTicketNotice("Confirme o cancele la edición numérica antes de cambiar el ticket de captura."); return; } props.onSelectTicket(id); if (openDetail) { setIsCloseTicketConfirmationOpen(false); setTicketDetailId(id); } };
  const assignCaptureToSelectedTicket = (capture: WarehouseT2PreviewCapture) => {
    if (!props.selectedTicket) { setTicketNotice("Seleccione un ticket abierto antes de asociar una captura."); return; }
    const outcome = associateWarehouseT2QaCapture(props.tickets, { ticketId: props.selectedTicket.id, capture, associatedAt: new Date().toISOString() });
    if (outcome.ok) { props.onTicketsChange(outcome.tickets); setTicketNotice(`Captura asociada a ${outcome.ticket.code}.`); } else if ("reason" in outcome) setTicketNotice(`No se pudo asociar: ${outcome.reason}.`);
  };
  const closeTicket = () => { if (!ticketDetail) return; const outcome = closeWarehouseT2QaTicket(props.tickets, { ticketId: ticketDetail.id, closedAt: new Date().toISOString() }); if (outcome.ok) { props.onTicketsChange(outcome.tickets); if (props.selectedTicketId === ticketDetail.id) props.onSelectTicket(null); setTicketCloseError(null); setIsCloseTicketConfirmationOpen(false); setTicketDetailId(null); setTicketNotice(`${outcome.ticket.code} cerrado; posición liberada.`); } else if ("reason" in outcome) setTicketCloseError(ticketCloseMessage(ticketDetail, outcome.reason)); };
  const confirmReweighing = () => { if (!ticketDetail || !reweighingCaptureId) return; const error = props.onStartReweighing(ticketDetail.id, reweighingCaptureId, "qa-local-operator", "Operador QA local", reweighingNote); setReweighingCaptureId(null); setReweighingNote(""); setTicketNotice(error ?? "Pesada anulada por error de pesada. Repesaje pendiente: capture una nueva lectura estable; el peso anterior no se reutiliza."); };
  const chooseCrateType = (code: string) => { if (activeNumericField) { setTicketNotice("Confirme o cancele la edición numérica antes de cambiar el envase."); return; } props.onSelectCrateType(code); setIsOtherCratesOpen(false); };

  useEffect(() => { if (!props.pendingReweighingCaptureId) setTicketNotice(current => current?.startsWith("Pesada anulada por error de pesada. Repesaje pendiente") ? "Repesaje completado; la pesada anterior permanece en el historial." : current); }, [props.pendingReweighingCaptureId]);

  useEffect(() => { if (ticketCloseError && ticketDetail && canCloseWarehouseT2QaTicket(ticketDetail)) setTicketCloseError(null); }, [ticketCloseError, ticketDetail]);

  useEffect(() => {
    if (activeNumericField) numericEditorRef.current?.focus({ preventScroll: weighingFocus });
  }, [activeNumericField, weighingFocus]);

  useEffect(() => {
    if (!activeNumericField || isCaptureTrayOpen || isShortcutConfigOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.matches("input, select, textarea, [contenteditable='true']")) return;
      if (/^\d$/.test(event.key)) { event.preventDefault(); appendNumericKey(event.key); return; }
      if ((event.key === "." || event.key === ",") && activeNumericDescriptor?.allowsDecimal) { event.preventDefault(); appendNumericKey(event.key); return; }
      if (event.key === "Backspace") { event.preventDefault(); eraseNumericKey(); return; }
      if (event.key === "Enter") {
        if (target?.closest("button") && numericEditorRef.current?.contains(target)) return;
        event.preventDefault(); confirmNumericEdit(); return;
      }
      if (event.key === "Escape") { event.preventDefault(); cancelNumericEdit(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeNumericField, activeNumericDescriptor?.allowsDecimal, isCaptureTrayOpen, isShortcutConfigOpen, numericEditBuffer]);

  return <div data-weighing-focus={weighingFocus ? "active" : undefined}
    onKeyDown={(event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.key !== "Escape" || event.defaultPrevented || !weighingFocus || activeNumericField ||
        isCaptureTrayOpen || ticketDetail || isClosedHistoryOpen || isShortcutConfigOpen || isOtherCratesOpen || reweighingCaptureId) return;
      event.preventDefault();
      setWeighingFocus(false);
      modeButtonRef.current?.focus({ preventScroll: true });
    }}
    className="warehouse-weighing-hmi relative min-h-[680px] overflow-y-auto overscroll-contain [scrollbar-gutter:stable] rounded-xl border border-slate-700 bg-[#e7e7e7] p-2 text-slate-200 shadow-sm lg:h-[calc(100dvh-14.5rem)] lg:min-h-0">
    <div className="hmi-workstation flex min-w-0 flex-col gap-2">
      <div className="hmi-focus-top flex shrink-0 flex-col gap-1">
        <R7HmiHeading title={weighingFocus ? "Modo Pesaje" : "Pesaje HMI"} description={props.connectedSimulation ? "Aveliza · Fase 2 · pesaje simulado en sesión" : props.evaluationReadOnly ? "Aveliza · Fase 2 · evaluación en sesión · sin capturas" : props.hardwareReadOnly ? "Aveliza · Fase 2 · R7 QA · HW01 · SOLO LECTURA" : "Aveliza · Fase 2 · R7 QA · Datos sintéticos · Sin persistencia"}>
        <button ref={modeButtonRef} type="button" aria-pressed={weighingFocus}
          onClick={() => setWeighingFocus(!weighingFocus)}
          className="inline-flex min-h-11 items-center gap-2 rounded-md border border-cyan-800 bg-white px-3 text-xs font-bold text-cyan-950 hover:bg-cyan-50 focus-visible:outline-2 focus-visible:outline-cyan-700">
          {weighingFocus ? <Minimize2 className="size-4" aria-hidden="true" /> : <Maximize2 className="size-4" aria-hidden="true" />}
          {weighingFocus ? "Salir del Modo Pesaje" : "Entrar en Modo Pesaje"}
        </button>
      </R7HmiHeading>
      {props.connectedSimulation && <p role="status" className="rounded border border-amber-400 bg-amber-50 p-2 text-xs text-amber-950">{props.qaCaptureArchive?"LECTURAS SIMULADAS · archivo QA opcional; sin registro comercial ni movimientos físicos.":"LECTURAS SIMULADAS · capturas y tickets solo en memoria; sin registro comercial."}</p>}
      {props.evaluationReadOnly && !props.connectedSimulation && <p role="status" className="rounded border border-amber-400 bg-amber-50 p-2 text-xs text-amber-950">{props.evaluationSimulatedReadings ? "LECTURAS SIMULADAS · solo demostración, sin capturas ni persistencia. Los pedidos y rutas proceden de sus fuentes autorizadas." : "Balanza y captura no conectadas. Los pedidos y asignaciones visibles son de evaluación; no constituyen pesadas."}</p>}
      {props.hardwareReadOnly && <p role="status" className="shrink-0 rounded-sm border border-cyan-500 bg-[#123a48] px-3 py-2 text-xs font-semibold text-cyan-50">BALANZAS REALES / SOLO LECTURA — estabilidad no comprobada; botones Capturar deshabilitados. Las pesadas no se guardan.</p>}
      {!props.evaluationReadOnly && !props.hardwareReadOnly && captureDiagnostic && <p role="status" className="shrink-0 rounded-sm border border-amber-500 bg-amber-950 px-3 py-2 text-xs font-semibold text-amber-100">{captureDiagnostic}</p>}
      </div>
      <div aria-label="Mesa de pesaje QA" className="hmi-workbench grid min-w-0 shrink-0 gap-2 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
    <fieldset disabled={props.evaluationReadOnly && !props.connectedSimulation} className="hmi-equipment min-w-0 space-y-2">
      <section aria-label="Balanzas y datos rápidos" className="hmi-scales min-w-0 rounded-md border border-zinc-300 bg-zinc-50 p-2">
        <div className="hmi-scale-cards grid grid-cols-2 gap-2 min-[370px]:grid-cols-3">{props.evaluationReadOnly && props.readings.length===0 && <p className="col-span-full rounded border border-dashed border-zinc-300 p-3 text-sm text-zinc-700">Sin lectura de balanza disponible.</p>}{props.readings.map((reading) => {
            const readOnly = props.hardwareReadOnly || reading.source === "hardware";
            const canCapture = props.connectedSimulation ? Boolean(evaluationAssignment&&evaluationDraftId===evaluationAssignment.id&&evaluationCrates!==null&&evaluationTare!==null&&!activeNumericField&&reading.source==='simulator'&&reading.online&&reading.stable&&reading.weightKg>0) : !readOnly && captureValidation(reading).ok;
            const anomaly = readOnly || !reading.online || !reading.stable;
            return <article key={reading.scaleId} className={`rounded-sm border bg-slate-900 p-2 ${anomaly ? "border-amber-500" : "border-slate-600"}`}>
              <div className="flex flex-wrap items-center justify-between gap-1"><span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{reading.scaleId}</span>{!reading.online ? <WifiOff className="size-3.5 text-red-500" aria-label="Offline" /> : anomaly ? <AlertTriangle className="size-3.5 text-amber-600" aria-label={readOnly ? "Estabilidad no comprobada" : "Inestable"} /> : <Scale className="size-3.5 text-slate-400" aria-label="Lectura disponible" />}</div>
              <p className="mt-2 rounded-sm border border-slate-600 bg-slate-950 px-2 py-2 text-right font-mono text-2xl font-bold leading-none text-slate-100">{readOnly && !reading.online ? "—" : reading.weightKg.toFixed(1)}</p>
              <p className="mt-1 text-[10px] text-slate-500">kg · {readOnly && !reading.online ? "—" : new Date(reading.capturedAt).toLocaleTimeString()}</p>
              {anomaly ? <p className={`mt-1 flex items-center gap-1 text-[10px] font-bold ${!reading.online ? "text-red-500" : "text-amber-700"}`}>{!reading.online ? <><WifiOff className="size-3" /> OFFLINE</> : <><AlertTriangle className="size-3" /> {readOnly ? "ONLINE · ESTABILIDAD NO COMPROBADA" : "INESTABLE"}</>}</p> : <p className="mt-1 text-[10px] font-semibold text-emerald-500">LECTURA ESTABLE</p>}
              <button type="button" disabled={!canCapture} onClick={() => { if (readOnly) return; const reason = props.connectedSimulation && evaluationAssignment && evaluationCrates!==null && evaluationTare!==null ? props.connectedSimulation.capture(evaluationAssignment.id,reading,evaluationCrates,evaluationTare) : props.onCapture(reading, Boolean(activeNumericField)); if (props.connectedSimulation) setTicketNotice(reason??'Captura simulada agregada al ticket en memoria.'); else if (reason) setTicketNotice(reason); }} className="mt-2 min-h-11 w-full rounded-sm border border-[#334155] bg-[#111827] px-2 text-[11px] font-extrabold uppercase text-white outline-none enabled:hover:bg-[#1f2937] focus-visible:ring-2 focus-visible:ring-[#1d4ed8] focus-visible:ring-offset-2 focus-visible:ring-offset-slate-850 disabled:cursor-not-allowed disabled:border-[#9ca3af] disabled:bg-[#e5e7eb] disabled:text-[#4b5563] disabled:hover:bg-[#e5e7eb]">{props.connectedSimulation?`Capturar ${reading.scaleId} · simulado`:'Capturar'}</button>
            </article>;
          })}</div>

        <div className={`hmi-data-edit mt-2 grid items-start gap-2 ${activeNumericDescriptor ? "xl:grid-cols-[minmax(0,1fr)_minmax(0,11.5rem)]" : ""}`}>
          <div className="hmi-data-panel min-w-0 rounded-md border border-zinc-300 bg-white p-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-zinc-900">Datos de pesaje</h2>
              {!props.connectedSimulation&&<div role="group" aria-label="Modalidad de pesaje" className="flex flex-wrap gap-1">
                {(["CRATED", "UNITS_NO_CRATE"] as const).map((mode) => <button key={mode} type="button"
                  aria-pressed={props.weighingMode === mode} disabled={Boolean(activeNumericField)}
                  title={activeNumericField ? "Confirme o cancele la edición numérica antes de cambiar la modalidad." : undefined}
                  onClick={() => props.onSelectWeighingMode(mode)}
                  className={`${choiceClass} px-2 text-xs`}>{mode === "CRATED" ? "Con jabas" : "Sin jabas / unidades"}</button>)}
              </div>}
            </div>
            {props.connectedSimulation&&<p className="text-xs text-zinc-700">{evaluationAssignment?`Asignación: ${evaluationAssignment.label} · ${evaluationAssignment.trailer} · ${evaluationAssignment.crates} jabas`:'Seleccione una asignación en la secuencia.'} La tara es introducida para evaluación.</p>}
            {props.connectedSimulation&&<p className="text-xs text-zinc-700">Origen físico no acreditado. La selección de T1 o almacén no registra recepción ni salida.</p>}
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Editar datos numéricos QA">
              {warehouseT2NumericQaFields.filter(field=>!props.connectedSimulation||field.id==='cantidadJabas'||props.syntheticTareEntry===true&&field.id==='taraUnitaria').map((field) => <div key={field.id} className="min-w-0">
                <NumberField label={field.label} value={props.connectedSimulation ? (field.id==='cantidadJabas'?evaluationCrates??"—":evaluationTare??"—") : props.evaluationReadOnly ? "—" : unitsMode && field.id === "avesPorJaba" ? "No aplica" : numericValues[field.id]} />
                <button type="button" className={`mt-1 w-full ${choiceClass} px-1 text-xs`}
                  disabled={(!!props.connectedSimulation&&(!evaluationAssignment||evaluationDraftId!==evaluationAssignment.id))||(Boolean(activeNumericField) && activeNumericField !== field.id) || (unitsMode && field.id !== "avesReales")}
                  title={activeNumericField && activeNumericField !== field.id ? "Confirme o cancele la edición numérica antes de cambiar de campo." : unitsMode && field.id !== "avesReales" ? "No aplica en pesaje sin jabas (envase SE)." : undefined}
                  aria-pressed={activeNumericField === field.id}
                  onClick={(event) => { numericEditTriggerRef.current = event.currentTarget; beginNumericEdit(field.id); }}>Editar {field.label}</button>
              </div>)}
            </div>
            <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-zinc-200 pt-2 text-xs text-zinc-700">
              <div><dt>Tara total</dt><dd className="font-bold text-zinc-900">{props.connectedSimulation ? evaluationTare!==null&&evaluationCrates!==null?formatKg(evaluationTare*evaluationCrates):"No informada" : props.evaluationReadOnly ? "No disponible" : formatKg(props.taraTotal)}</dd></div>
              <div><dt>Aves teóricas</dt><dd className="font-bold text-zinc-900">{props.evaluationReadOnly ? "No disponible" : props.avesTeoricas ?? "No aplica"}</dd></div>
            </dl>
          </div>
        {activeNumericDescriptor && <section ref={numericEditorRef} tabIndex={-1} aria-label="Teclado táctil numérico QA"
          className="hmi-number-pad self-start rounded-md border border-cyan-600 bg-white p-2 outline-none sm:max-xl:max-w-xs">
          <header className="mb-2">
            <h2 className="text-xs font-bold text-cyan-950">Editar {activeNumericDescriptor.label}</h2>
            <output aria-live="polite" className="mt-1 block min-h-9 rounded border border-cyan-300 bg-cyan-50 px-2 py-1 text-right font-mono text-base font-bold text-zinc-900">{numericEditBuffer || "—"}</output>
          </header>
          <div className="hmi-number-pad-keys grid grid-cols-3 gap-1">
            {"123456789".split("").map((key) => <button key={key} type="button" className={`${numericKeyClass} text-sm`} onClick={() => appendNumericKey(key)}>{key}</button>)}
            <button type="button" className={`${numericKeyClass} text-sm ${activeNumericDescriptor.allowsDecimal ? "" : "col-span-2"}`} onClick={() => appendNumericKey("0")}>0</button>
            {activeNumericDescriptor.allowsDecimal && <button type="button" aria-label="Decimal" disabled={!activeNumericDescriptor?.allowsDecimal} className={`${numericKeyClass} text-sm`} onClick={() => appendNumericKey(".")}>.</button>}
            <button type="button" className={`${numericKeyClass} text-[11px]`} onClick={eraseNumericKey}>Borrar</button>
            <div className="hmi-number-pad-actions col-span-3 grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1.08fr)] gap-1">
              <button type="button" className={`${numericKeyClass} text-[11px]`} onClick={clearNumericEdit}>Limpiar</button>
              <button type="button" onClick={confirmNumericEdit} disabled={!isNumericEditValid} aria-describedby={numericEditErrorMessage ? "warehouse-t2-numeric-edit-error" : undefined}
                className="min-h-11 rounded border border-emerald-800 bg-emerald-800 px-0.5 text-[11px] font-bold text-white outline-none hover:bg-emerald-900 focus-visible:ring-2 focus-visible:ring-cyan-700 disabled:border-zinc-400 disabled:bg-zinc-200 disabled:text-zinc-700">Confirmar</button>
              <button type="button" className={`${numericKeyClass} text-[11px]`} onClick={cancelNumericEdit}>Cancelar</button>
            </div>
          </div>
          {numericEditErrorMessage && <p id="warehouse-t2-numeric-edit-error" role="alert" className="mt-2 flex items-start gap-1 rounded border border-rose-400 bg-rose-50 p-1.5 text-xs font-semibold text-rose-900"><CircleAlert className="mt-0.5 size-3 shrink-0" aria-hidden="true" />{numericEditErrorMessage}</p>}
          <p className="mt-1 text-[11px] text-zinc-700">Enter confirma · Esc cancela</p>
        </section>}

        </div>

      </section>

      {!props.connectedSimulation&&<div className="hmi-tools min-w-0 space-y-2">
      <section aria-label="Envases" className="hmi-crates rounded-md border border-zinc-300 bg-white p-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-zinc-900">{props.evaluationReadOnly ? "Envases · referencia" : "Envases QA"}</h2>
            <p className="rounded border-2 border-[#0e7490] bg-[#ecfeff] px-2 py-1 text-right text-[12px] font-extrabold leading-tight text-[#0f172a]">{unitsMode ? "SIN JABAS · ENVASE SE · TARA: 0.0 kg" : props.selectedCrateTypeCode ? `ENVASE QA: ${props.selectedCrateTypeCode} · TARA: ${props.taraUnitaria.toFixed(1)} kg` : props.evaluationReadOnly ? "Sin envase seleccionado" : "Seleccione un envase QA"}</p>
          </div>
          {unitsMode && <p className="mt-1 text-xs text-zinc-700">Envases disponibles en modo Con jabas.</p>}
          <div className="mt-2 flex flex-col items-stretch gap-2 sm:flex-row">
            <div className="grid min-w-0 flex-1 grid-cols-2 gap-1 sm:grid-cols-4" aria-label="Selección de envases QA">
              {quickCrateTypeCodes.map((code) => {
                const crateType = findWarehouseT2QaCrateType(code)!;
                return <button key={code} type="button" disabled={Boolean(activeNumericField) || unitsMode}
                  title={props.evaluationReadOnly ? "Catálogo referencial; tara no validada." : activeNumericField ? "Confirme o cancele la edición numérica antes de cambiar el envase." : unitsMode ? "Sin jabas: el envase es SE (sin envase)." : `Envase ${crateType.code} · Tara ${crateType.tareKg.toFixed(1)} kg`}
                  onClick={() => chooseCrateType(crateType.code)} aria-pressed={props.selectedCrateTypeCode === crateType.code}
                  className={`${choiceClass} px-2 py-1 text-left text-xs`}>
                  Envase {crateType.code}<span className="block text-[11px] font-medium">{props.evaluationReadOnly ? "Tara no validada" : `Tara ${crateType.tareKg.toFixed(1)} kg`}</span>
                </button>;
              })}
            </div>
            <button type="button" disabled={Boolean(activeNumericField) || unitsMode} onClick={() => setIsOtherCratesOpen(true)}
              className={`${choiceClass} shrink-0 px-2 text-xs`}>{props.evaluationReadOnly ? "Otros envases" : "Otros envases QA"}</button>
          </div>
      </section>

      <section aria-label="Comandos rápidos" className="hmi-products min-w-0 rounded-md border border-zinc-300 bg-white p-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-zinc-900">{props.evaluationReadOnly ? "Productos y atajos" : "Productos y atajos QA"}</h2>
          <button type="button" onClick={() => { resetShortcutForm(); setIsShortcutConfigOpen(true); }}
            className={`${choiceClass} px-2 text-xs`}>{props.evaluationReadOnly ? "Configurar atajos" : "Configurar atajos QA"}</button>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {activeShortcuts.map((shortcut) => <button key={shortcut.id} type="button" disabled={Boolean(activeNumericField)}
            title={activeNumericField ? "Confirme o cancele la edición numérica antes de usar atajos." : undefined}
            onClick={() => props.onSelectShortcut(shortcut)} aria-pressed={props.selectedShortcutId === shortcut.id}
            className={`${choiceClass} min-w-0 break-words px-2 py-1 text-left font-mono text-sm`}>{shortcut.code}<span className="block font-sans text-xs font-medium">{shortcut.product.description}</span></button>)}
        </div>
        {!activeShortcuts.length && <p className="mt-1 text-xs text-zinc-700">{props.evaluationReadOnly ? "Sin atajos conectados." : "Sin atajos activos. Revise Configurar atajos QA."}</p>}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-cyan-200 bg-cyan-50 p-2 text-sm text-cyan-950">
          <p className="font-semibold">{props.selectedProduct ? `Producto QA: ${props.selectedProduct.description} (${props.selectedProduct.code})` : "Producto: No seleccionado"}</p>
          {props.selectedProduct && <button type="button" disabled={Boolean(activeNumericField)} onClick={props.onClearProduct}
            className={`${choiceClass} px-2 text-xs`}>Limpiar producto QA</button>}
        </div>
        {props.selectedShortcutId && <p className="mt-1 text-xs font-semibold text-cyan-900">ATAJO SELECCIONADO · {props.shortcuts.find((item) => item.id === props.selectedShortcutId)?.code} · {props.avesRealesManuallyCorrected ? `aves reales corregidas manualmente (${props.avesReales}; teóricas ${props.avesTeoricas})` : "aves reales propuestas automáticamente"}.</p>}
        <p className="mt-1 text-xs text-zinc-700">{unitsMode ? "Sin jabas: el atajo solo elige el producto. Ingrese las aves manualmente." : "Seleccionar no cambia tara, envase ni registra una captura."}</p>
      </section>
      </div>}
    </fieldset>

    <aside aria-label="Contexto operativo QA" className="hmi-context min-w-0 space-y-2">
      {props.syntheticPanel && <IntF035HmiContextQa rows={props.syntheticRouteRows ?? []} mode={props.evaluationReadOnly ? "connected" : "synthetic"} />}
      {props.syntheticPanel && props.syntheticModules && props.selectedContextId && <label className="block text-xs font-bold text-zinc-900">Módulo sintético QA
        <select value={syntheticModuleId} onChange={event => setSyntheticModuleId(event.target.value)} className="mt-1 block min-h-10 w-full rounded border border-zinc-500 bg-white p-2 text-sm text-zinc-950">
          <option value="">Seleccionar módulo QA</option>
          {props.syntheticModules.filter(module => module.purchaseOrderId === props.selectedContextId).map(module => <option key={module.id} value={module.id}>{module.label}</option>)}
        </select>
      </label>}
      {!props.syntheticPanel && <section aria-label="Proveedores módulos y contexto QA" className="min-w-0 rounded-md border border-zinc-300 bg-white p-3 text-zinc-900">
        <h2 className="text-sm font-bold">Proveedores · Módulos</h2>
        <p className="mt-0.5 text-xs text-zinc-700">Contexto T1 · solo lectura · pedidos de compra{props.syntheticContext ? " · DATOS SINTÉTICOS QA" : ""}</p>
        <div role="group" aria-label="Contexto T1 solo lectura" className="mt-2">
          {props.contextsStatus === "loading" && <p role="status" className="rounded border border-zinc-300 bg-zinc-50 p-2 text-sm text-zinc-700">Cargando contextos T1…</p>}
          {props.contextsStatus === "error" && <p role="alert" className="rounded border border-rose-400 bg-rose-50 p-2 text-sm font-semibold text-rose-900">No fue posible listar los contextos T1.</p>}
          {props.contextsStatus === "success" && props.contextOptions.length === 0 && <p className="rounded border border-zinc-300 bg-zinc-50 p-2 text-sm text-zinc-700">Sin pedidos de compra T1 disponibles.</p>}
          {props.contextOptions.length > 0 && <ul className="space-y-1.5">{props.contextOptions.map((option) => {
            const isSelected = props.selectedContextId === option.id;
            return <li key={option.id}><button type="button" aria-pressed={isSelected} disabled={props.contextsStatus !== "success"}
              onClick={() => props.onSelectContext(isSelected ? "" : option.id)}
              className={`${choiceClass} w-full break-words px-2 py-2 text-left text-sm`}>
              <span className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                <span className="font-mono text-xs">{option.code}</span>
                <span className="font-semibold">{warehouseT2PurchaseOrderStatusLabel(option.operationalStatus)}</span>
              </span>
              <span className="block">{option.supplierName}</span>
              {option.farmName && <span className="block text-xs font-medium text-zinc-700">{option.farmName}</span>}
            </button></li>;
          })}</ul>}
        </div>
        {props.contextError && <p role="alert" className="mt-2 text-sm font-semibold text-rose-900">{props.contextError}</p>}
        {props.contextStatus === "loading" && <p role="status" className="mt-2 text-sm text-zinc-700">Cargando contexto…</p>}
        {props.receptionContext && <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 rounded border border-cyan-200 bg-cyan-50 p-2 text-sm text-cyan-950">
          <div className="min-w-0"><dt className="text-xs">Pedido seleccionado</dt><dd className="break-words font-bold">{props.receptionContext.purchaseOrder.code}</dd></div>
          <div className="min-w-0"><dt className="text-xs">Proveedor</dt><dd className="break-words font-semibold">{props.receptionContext.supplier.name}</dd></div>
          {props.receptionContext.destination && <div className="min-w-0"><dt className="text-xs">Destino del pedido</dt><dd className="break-words">{props.receptionContext.destination}</dd></div>}
        </dl>}
        {props.syntheticModules && props.selectedContextId && <label className="mt-2 block text-xs font-bold text-zinc-900">Módulo sintético QA
          <select value={syntheticModuleId} onChange={event => setSyntheticModuleId(event.target.value)} className="mt-1 block min-h-10 w-full rounded border border-zinc-500 bg-white p-2 text-sm text-zinc-950">
            <option value="">Seleccionar módulo QA</option>
            {props.syntheticModules.filter(module => module.purchaseOrderId === props.selectedContextId).map(module => <option key={module.id} value={module.id}>{module.label}</option>)}
          </select>
        </label>}
        <p className="mt-2 text-xs text-zinc-700">Selección visual de contexto; no asocia pedidos a capturas. Módulo y reglas por camión pendientes. No altera las capturas.</p>
      </section>}

      <WarehouseT2DispatchCustomerBlocks blocks={props.dispatchCustomerBlocks} selectedKey={props.selectedDispatchCustomerKey} onSelect={props.onSelectDispatchCustomer} mode={props.evaluationReadOnly ? "connected" : "qa"} detailsByKey={props.evaluationDetails} />
    </aside>
      </div>

      {!props.connectedSimulation&&<section className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-sm border border-slate-600 bg-slate-850 px-3 py-1" aria-label="Resumen descriptivo de sesión QA"><dl className="flex flex-wrap items-end gap-x-5 gap-y-1 text-[10px]"><div><dt className="text-slate-400">Capturas QA históricas · vigentes</dt><dd className="font-bold text-slate-100">{props.captures.length} · {summary.captureCount}</dd></div><div><dt className="text-slate-400">Registros QA históricos · vigentes</dt><dd className="font-bold text-slate-100">{props.qaRegistrations.length} · {props.qaRegistrations.filter(registration => isWarehouseT2QaCaptureCurrent(props.tickets, registration.captureId)).length}</dd></div><div><dt className="text-slate-500">Capturas pendientes de registro QA</dt><dd className="font-bold text-slate-100">{pendingRegistrationCount}</dd></div><div><dt className="text-slate-500">Peso neto acumulado vigente</dt><dd className="font-bold text-slate-100">{formatKg(summary.netWeightKg)}</dd></div><div><dt className="text-slate-400">Peso neto histórico</dt><dd className="font-bold text-slate-100">{formatKg(historicalSummary.netWeightKg)}</dd></div><div><dt className="text-slate-500">Jabas capturadas vigentes</dt><dd className="font-bold text-slate-100">{summary.crateCount}</dd></div></dl><div className="flex gap-2"><button type="button" disabled={props.evaluationReadOnly} onClick={() => setIsClosedHistoryOpen(true)} className="min-h-10 rounded-sm border border-slate-600 px-3 text-[10px] font-extrabold text-slate-100">Historial cerrados ({closedTickets.length})</button><button ref={triggerRef} type="button" disabled={props.evaluationReadOnly} onClick={() => setIsCaptureTrayOpen(true)} className="min-h-10 rounded-sm border border-slate-600 bg-slate-200 px-3 text-[10px] font-extrabold text-slate-950 outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-slate-850">Revisar capturas QA ({props.captures.length})</button></div></section>}
      <div className="hmi-ticket-notices flex shrink-0 flex-col gap-1">
      {props.pendingReweighingCaptureId && <div role="status" className="rounded border border-amber-400 bg-amber-950 p-2 text-xs font-bold text-amber-100">Repesaje pendiente en {props.pendingReweighingTicketCode} · {props.pendingReweighingCaptureId}. Complete este repesaje antes de iniciar otro. <button type="button" onClick={() => { props.onContinueReweighing(); setTicketDetailId(null); }} className="ml-2 min-h-10 rounded border border-amber-300 px-2">Continuar repesaje</button></div>}
      {props.selectedTicket && <p role="status" className="shrink-0 rounded-sm border border-cyan-300 bg-cyan-950 px-3 py-2 text-xs font-bold text-cyan-100">Ticket {props.selectedTicket.code} seleccionado · las nuevas capturas válidas se asociarán explícitamente a este ticket QA.</p>}
      {ticketNotice && <p role="status" className="shrink-0 rounded-sm border border-amber-400 bg-amber-950 px-3 py-2 text-xs font-bold text-amber-100">{ticketNotice}</p>}
      {props.selectedTicket && props.captures.some((capture) => !isWarehouseT2QaCaptureAssociated(props.tickets, capture.id)) && <section aria-label="Asociar captura a ticket seleccionado" className="hmi-unassigned-captures shrink-0 rounded-sm border border-cyan-500 bg-slate-900 p-2 text-xs"><b>Capturas sin ticket: </b>{props.captures.filter((capture) => !isWarehouseT2QaCaptureAssociated(props.tickets, capture.id)).map((capture) => <button key={capture.id} type="button" disabled={Boolean(activeNumericField)} onClick={() => assignCaptureToSelectedTicket(capture)} className="ml-2 min-h-10 rounded border border-cyan-600 px-2 font-bold disabled:opacity-50">Asociar {capture.id.slice(0, 8)} · {formatKg(capture.pesoNeto)}</button>)}</section>}

      </div>

      {props.connectedSimulation?<WarehouseT2ConnectedTickets model={props.connectedSimulation}/>: <fieldset disabled={props.evaluationReadOnly} className="hmi-ticket-band flex shrink-0 flex-col gap-2">
        <section aria-label="Siete posiciones de tickets QA" className="hmi-ticket-positions min-w-0 overflow-x-auto pb-1 [scrollbar-gutter:stable]" tabIndex={0} aria-describedby="warehouse-t2-ticket-scroll-hint"><p id="warehouse-t2-ticket-scroll-hint" className="mb-1 text-[10px] font-semibold text-slate-600 xl:hidden">Deslice horizontalmente para ver todas las listas y sus acciones.</p><div className="hmi-ticket-grid grid min-w-[1100px] grid-cols-7 gap-1.5 xl:min-w-0">{prototypeLists.map((number) => {
          const highlight = "border-slate-600";
          const ticket = openTicketsByPosition.get(number); const totals = ticket ? calculateWarehouseT2QaTicketTotals(ticket) : null; const selected = ticket?.id === props.selectedTicketId;
          return <article key={number} aria-label={`Lista ${number}: ${ticket ? `ticket ${ticket.code} abierto` : "libre"}`} className={`hmi-ticket-card flex min-h-[236px] flex-col rounded-sm border bg-slate-900 ${highlight} ${selected ? "ring-2 ring-white" : ""}`}>
            <header className="border-b border-slate-600 bg-slate-800 px-1.5 py-1.5"><p className="text-[10px] font-extrabold uppercase tracking-tight text-slate-200">Lista {number}</p><p className="text-[9px] uppercase text-slate-500">{ticket ? "Abierto" : props.evaluationReadOnly ? "No conectado" : "Libre"}{selected ? " · Seleccionado" : ""}</p></header>
            <div className="hmi-ticket-body flex flex-1 flex-col p-1.5">{ticket && totals ? <><p className="font-mono text-xs font-extrabold text-white">{ticket.code}</p><dl className="hmi-ticket-totals mt-2 space-y-1 text-[9px]"><div>Pesadas históricas · vigentes: <b>{totals.weighingCount} · {totals.activeWeighingCount}</b></div><div>Jabas: <b>{totals.crateCount}</b></div><div>Aves reales: <b>{totals.actualBirds}</b></div><div>Kg netos: <b>{formatKg(totals.netWeightKg)}</b></div></dl><div className="hmi-ticket-entries mt-2 overflow-x-auto" role="region" aria-label={`Pesadas de la lista ${number}`} tabIndex={0}><table className="min-w-full text-left text-[8px]"><thead className="text-slate-500"><tr><th>Producto</th><th>Neto</th><th>Jabas</th><th>Aves</th><th>Envase</th></tr></thead><tbody>{ticket.weighings.map(({ captureId, capturedSnapshot, status }) => <tr key={captureId} className="border-t border-slate-700"><td>{captureProductLabel(capturedSnapshot)} · {status === "ANULADA" ? "ANULADA" : "VIGENTE"}</td><td>{capturedSnapshot.pesoNeto.toFixed(2)}</td><td>{capturedSnapshot.cantidadJabas}</td><td>{capturedSnapshot.avesReales}</td><td>{capturedSnapshot.container.code ?? "Sin envase"}</td></tr>)}</tbody></table>{ticket.weighings.length === 0 && <p className="py-1 text-[8px] text-slate-500">Sin pesadas asociadas.</p>}</div><button ref={selected ? ticketDetailTriggerRef : undefined} type="button" disabled={Boolean(activeNumericField)} onClick={(event) => { ticketDetailTriggerRef.current = event.currentTarget; if (selected) selectTicket(ticket.id, true); else selectTicket(ticket.id); }} aria-pressed={selected} className="mt-auto min-h-11 rounded border border-cyan-500 bg-cyan-950 px-1 text-[10px] font-extrabold text-cyan-100 outline-none hover:bg-cyan-900 focus-visible:ring-2 focus-visible:ring-[#60a5fa] disabled:cursor-not-allowed disabled:opacity-50">{selected ? "Ver detalles" : "Seleccionar lista"}</button></> : <><p className="flex flex-1 items-center text-center text-[10px] leading-tight text-slate-400">{props.evaluationReadOnly ? "Sin información de tickets" : "Estado Libre"}</p><button type="button" disabled={Boolean(activeNumericField)} onClick={() => props.onCreateTicket(number)} className="min-h-11 rounded border border-emerald-600 bg-emerald-950 px-1 text-[10px] font-extrabold text-emerald-100 outline-none hover:bg-emerald-900 focus-visible:ring-2 focus-visible:ring-[#60a5fa] disabled:cursor-not-allowed disabled:opacity-50">Crear ticket</button></>}</div>
            <footer className="border-t border-slate-700 px-1.5 py-1 text-[9px] text-slate-500">{props.evaluationReadOnly ? "Sin conexión operativa" : "QA · sin persistencia"}</footer>
          </article>;
        })}</div></section>
      </fieldset>}
      {ticketDetail && <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#111827]/80 p-4" role="presentation"><section role="dialog" aria-modal="true" aria-labelledby="warehouse-t2-ticket-detail-title" onKeyDown={trapDialogFocus} className="flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-md border-2 border-cyan-500 bg-[#f8fafc] text-[#111827] shadow-2xl"><header className="flex shrink-0 items-start justify-between gap-3 border-b border-[#cbd5e1] px-4 py-3"><div><h2 id="warehouse-t2-ticket-detail-title" className="text-base font-extrabold">Detalle de ticket {ticketDetail.code}</h2><p className="mt-1 text-[11px] font-semibold text-[#334155]">Lista {ticketDetail.position} · Ticket seleccionado · Escape para cerrar</p><p className="mt-1 text-[11px] text-[#475569]">{ticketLogisticsSummary(ticketDetail)}</p></div><button ref={ticketDetailCloseRef} type="button" onClick={() => setTicketDetailId(null)} className="min-h-11 rounded-sm border border-[#334155] bg-white px-3 text-[11px] font-extrabold text-[#111827] outline-none hover:bg-[#e2e8f0] focus-visible:ring-2 focus-visible:ring-[#1d4ed8] focus-visible:ring-offset-2">Volver a listas</button></header><div className="min-h-0 overflow-y-auto p-4"><dl className="grid grid-cols-3 gap-2 rounded-sm border border-[#94a3b8] bg-white p-3 text-[11px]"><div><dt className="text-[#475569]">Capturas históricas · vigentes</dt><dd className="font-extrabold">{calculateWarehouseT2QaTicketTotals(ticketDetail).weighingCount} · {calculateWarehouseT2QaTicketTotals(ticketDetail).activeWeighingCount}</dd></div><div><dt className="text-[#475569]">Jabas vigentes</dt><dd className="font-extrabold">{calculateWarehouseT2QaTicketTotals(ticketDetail).crateCount}</dd></div><div><dt className="text-[#475569]">Aves vigentes</dt><dd className="font-extrabold">{calculateWarehouseT2QaTicketTotals(ticketDetail).actualBirds}</dd></div><div><dt className="text-[#475569]">Kg netos vigentes</dt><dd className="font-extrabold">{formatKg(calculateWarehouseT2QaTicketTotals(ticketDetail).netWeightKg)}</dd></div></dl><div className="mt-3 space-y-2">{ticketDetail.weighings.length === 0 ? <p className="rounded-sm border border-dashed border-[#94a3b8] p-3 text-xs text-[#475569]">Este ticket aún no tiene pesadas asociadas.</p> : ticketDetail.weighings.map(({ captureId, capturedSnapshot, logisticsContext, status, annulment }) => { const annulled = status === "ANULADA"; const replacement = ticketDetail.weighings.find((candidate) => candidate.capturedSnapshot.id_pesada_anulada === captureId); return <article key={captureId} className={`rounded-sm border p-3 text-xs ${annulled ? "border-rose-500 bg-rose-50 text-rose-950" : "border-emerald-500 bg-emerald-50 text-[#111827]"}`}><div className="flex flex-wrap items-center justify-between gap-2"><b className="font-mono">{captureId}</b><span className="font-semibold">Balanza {capturedSnapshot.scaleId}</span><span className={`rounded px-2 py-0.5 text-[10px] font-extrabold ${annulled ? "bg-rose-700 text-white" : "bg-emerald-700 text-white"}`}>{annulled ? "ANULADA" : "VIGENTE"}</span></div><p className="mt-1">Producto: {captureProductLabel(capturedSnapshot)} · {captureContainerLabel(capturedSnapshot)}</p><p className="mt-1">{weighingLogisticsSummary(logisticsContext)}</p><dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-5"><div><dt>Jabas</dt><dd>{isWarehouseT2QaUnitsWeighing(capturedSnapshot) ? "0 (sin jabas)" : capturedSnapshot.cantidadJabas}</dd></div><div><dt>Aves</dt><dd>{capturedSnapshot.avesReales}</dd></div><div><dt>Peso bruto</dt><dd>{formatKg(capturedSnapshot.pesoBruto)}</dd></div><div><dt>Tara</dt><dd>{formatKg(capturedSnapshot.taraTotal)}</dd></div><div><dt>Peso neto</dt><dd className="font-bold">{formatKg(capturedSnapshot.pesoNeto)}</dd></div></dl>{annulled ? <p className="mt-2 font-bold">Excluida de totales · Motivo: {annulment?.reason} · Operador QA: {annulment?.operatorDisplay} · {annulment?.annulledAt ? new Date(annulment.annulledAt).toLocaleString() : "—"} · {replacement ? `Reemplazada por ${replacement.captureId}` : "Repesaje pendiente"}</p> : <><p className="mt-2 font-bold text-emerald-900">Incluida en totales</p>{ticketDetail.status === "OPEN" && <button type="button" disabled={Boolean(props.pendingReweighingCaptureId)} title={props.pendingReweighingCaptureId ? "Complete el repesaje pendiente antes de iniciar otro." : undefined} onClick={() => { if (props.pendingReweighingCaptureId) { setTicketNotice("Complete el repesaje pendiente antes de iniciar otro."); return; } setReweighingCaptureId(captureId); }} className="mt-3 min-h-10 disabled:opacity-50 rounded border border-amber-700 bg-amber-100 px-3 font-extrabold text-amber-950">Repesar</button>}</>}</article>; })}</div>{isCloseTicketConfirmationOpen ? <section className="mt-4 rounded-sm border-2 border-[#b45309] bg-[#fffbeb] p-3 text-xs" aria-label="Confirmación de cierre"><p className="font-extrabold text-[#78350f]">¿Confirmar cierre de {ticketDetail.code}?</p><p className="mt-1 text-[#78350f]">La posición quedará libre en esta sesión QA; el ticket cerrado conservará su historial.</p>{ticketCloseError && <p role="alert" aria-live="assertive" className="mt-3 rounded border-2 border-[#b91c1c] bg-[#fef2f2] px-3 py-2 font-bold text-[#991b1b]">{ticketCloseError}</p>}<div className="mt-3 flex gap-2"><button type="button" onClick={closeTicket} className="min-h-11 rounded-sm border border-[#92400e] bg-[#92400e] px-3 font-extrabold text-white outline-none hover:bg-[#78350f] focus-visible:ring-2 focus-visible:ring-[#1d4ed8] focus-visible:ring-offset-2">Confirmar cierre</button><button type="button" onClick={() => { setIsCloseTicketConfirmationOpen(false); setTicketCloseError(null); }} className="min-h-11 rounded-sm border border-[#475569] bg-white px-3 font-extrabold text-[#111827] outline-none hover:bg-[#e2e8f0] focus-visible:ring-2 focus-visible:ring-[#1d4ed8] focus-visible:ring-offset-2">Cancelar</button></div></section> : <button type="button" onClick={() => { setTicketCloseError(null); setIsCloseTicketConfirmationOpen(true); }} className="mt-4 min-h-11 rounded-sm border border-[#92400e] bg-[#92400e] px-3 text-xs font-extrabold text-white outline-none hover:bg-[#78350f] focus-visible:ring-2 focus-visible:ring-[#1d4ed8] focus-visible:ring-offset-2">Cerrar ticket</button>}</div></section></div>}
      {reweighingCaptureId && <div role="presentation" className="fixed inset-0 z-40 grid place-items-center bg-slate-950/70 p-4"><section role="dialog" aria-modal="true" aria-labelledby="warehouse-t2-reweighing-title" className="w-full max-w-md rounded-md border-2 border-amber-700 bg-[#fffbeb] p-4 text-sm text-[#111827] shadow-2xl"><h2 id="warehouse-t2-reweighing-title" className="font-extrabold text-[#78350f]">Confirmar repesaje QA</h2><p className="mt-2 font-medium text-[#1f2937]">Se anulará la pesada por <b>error de pesada</b>. Operador: <b>Operador QA local</b>; esta identidad es solo QA, no autenticación productiva.</p><label className="mt-3 block text-xs font-extrabold text-[#1f2937]">Detalle adicional opcional<textarea autoFocus value={reweighingNote} onChange={(event) => setReweighingNote(event.target.value)} className="mt-1 min-h-24 w-full rounded border-2 border-[#64748b] bg-white p-2 text-sm text-[#111827] placeholder:text-[#475569] outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-[#1d4ed8] focus:ring-offset-2 focus:ring-offset-[#fffbeb]" /></label><p className="mt-2 text-xs font-semibold text-[#92400e]">Después debe capturar una lectura nueva, online y estable. El peso anterior nunca se reutiliza.</p><div className="mt-4 flex flex-wrap justify-end gap-2"><button type="button" onClick={() => { setReweighingCaptureId(null); setReweighingNote(""); }} className="min-h-11 rounded border border-[#475569] bg-white px-3 py-2 font-bold text-[#111827] outline-none hover:bg-[#e2e8f0] focus-visible:ring-2 focus-visible:ring-[#1d4ed8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#fffbeb]">Cancelar</button><button type="button" onClick={confirmReweighing} className="min-h-11 rounded border border-[#92400e] bg-[#92400e] px-3 py-2 font-bold text-white outline-none hover:bg-[#78350f] focus-visible:ring-2 focus-visible:ring-[#1d4ed8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#fffbeb]">Confirmar Repesar</button></div></section></div>}
      {isClosedHistoryOpen && <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#111827]/80 p-4" role="presentation"><section role="dialog" aria-modal="true" aria-labelledby="warehouse-t2-closed-history-title" className="flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-md border-2 border-[#64748b] bg-[#f8fafc] text-[#111827] shadow-2xl"><header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#cbd5e1] px-4 py-3"><h2 id="warehouse-t2-closed-history-title" className="text-base font-extrabold">Historial de tickets QA cerrados</h2><button type="button" onClick={() => setIsClosedHistoryOpen(false)} className="min-h-11 rounded-sm border border-[#334155] bg-white px-3 text-[11px] font-extrabold text-[#111827] outline-none hover:bg-[#e2e8f0] focus-visible:ring-2 focus-visible:ring-[#1d4ed8] focus-visible:ring-offset-2">Cerrar</button></header><div className="min-h-0 overflow-y-auto p-4 text-xs">{closedTickets.length === 0 ? <p className="text-[#475569]">No hay tickets cerrados en esta sesión QA.</p> : closedTickets.map((ticket) => <article key={ticket.id} className="mb-2 rounded-sm border border-[#94a3b8] bg-white p-3"><b>{ticket.code}</b><p>Lista {ticket.position} · {ticket.weighings.length} pesadas · cerrado {ticket.closedAt ? new Date(ticket.closedAt).toLocaleString() : "—"}</p>{ticket.weighings.map(({ captureId, capturedSnapshot, status }) => { const annulled = status === "ANULADA"; return <p key={captureId} className={`mt-1 rounded px-2 py-1 ${annulled ? "bg-rose-50 text-rose-950" : "bg-emerald-50 text-emerald-950"}`}><b>{annulled ? "ANULADA · Excluida de totales" : "VIGENTE · Incluida en totales"}</b> · Producto: {captureProductLabel(capturedSnapshot)} · {captureContainerLabel(capturedSnapshot)}</p>; })}</article>)}</div></section></div>}
      {isShortcutConfigOpen && <section role="dialog" aria-modal="true" aria-label="Configurar atajos QA" className="absolute inset-3 z-20 overflow-auto rounded-md border-2 border-[#075985] bg-[#f8fafc] p-4 text-[#111827] shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#cbd5e1] pb-3"><div><h2 className="text-base font-extrabold text-[#111827]">Configurar atajos QA</h2><p className="mt-1 text-[11px] font-extrabold tracking-wide text-[#075985]">CONFIGURACIÓN QA · NO GUARDADA</p></div><button type="button" onClick={() => setIsShortcutConfigOpen(false)} className="min-h-11 rounded-sm border border-[#334155] bg-white px-3 text-[11px] font-extrabold text-[#111827] outline-none hover:bg-[#e2e8f0] focus-visible:ring-2 focus-visible:ring-[#1d4ed8] focus-visible:ring-offset-2">Volver al HMI</button></div>
        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]"><div className="space-y-2">{props.shortcuts.map((shortcut) => <article key={shortcut.id} className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#94a3b8] bg-white p-3"><div className="text-[11px] font-medium text-[#1f2937]"><b className="font-extrabold text-[#111827]">{shortcut.code}</b> · {shortcut.product.code} — {shortcut.product.description} · {shortcut.birdsPerCrate} aves/jaba <span className={`ml-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-extrabold ${shortcut.active ? "bg-[#dcfce7] text-[#166534]" : "bg-[#fef3c7] text-[#92400e]"}`}>{shortcut.active ? "ACTIVO · DISPONIBLE" : "INACTIVO · NO DISPONIBLE"}</span></div><div className="flex gap-2"><button type="button" onClick={() => beginShortcutEdit(shortcut)} className="min-h-10 rounded-sm border border-[#1e40af] bg-white px-3 text-[10px] font-extrabold text-[#1e3a8a] outline-none hover:bg-[#dbeafe] focus-visible:ring-2 focus-visible:ring-[#1d4ed8] focus-visible:ring-offset-2">Editar</button><button type="button" onClick={() => props.onShortcutsChange(setWarehouseT2QaShortcutActive(props.shortcuts, shortcut.id, !shortcut.active))} className="min-h-10 rounded-sm border border-[#334155] bg-[#334155] px-3 text-[10px] font-extrabold text-white outline-none hover:bg-[#475569] focus-visible:ring-2 focus-visible:ring-[#1d4ed8] focus-visible:ring-offset-2">{shortcut.active ? "Desactivar" : "Reactivar"}</button></div></article>)}</div>
          <form onSubmit={(event) => { event.preventDefault(); saveShortcut(); }} className="rounded-sm border border-[#075985] bg-white p-3 shadow-sm"><h3 className="text-[11px] font-extrabold uppercase text-[#111827]">{editingShortcutId ? "Editar atajo" : "Nuevo atajo"}</h3><p className="mt-1 text-[10px] font-medium text-[#334155]">Los cambios se aplican solo durante esta sesión QA.</p><label className="mt-3 block text-[10px] font-extrabold text-[#1f2937]">Código visible<input required value={shortcutCode} onChange={(event) => setShortcutCode(event.target.value)} placeholder="Ej.: M6" className="mt-1 min-h-11 w-full rounded-sm border border-[#475569] bg-white px-2 text-[13px] font-semibold text-[#111827] placeholder:text-[#475569] outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-[#1d4ed8] focus:ring-offset-1" /></label><label className="mt-3 block text-[10px] font-extrabold text-[#1f2937]">Producto existente<select onChange={(event) => chooseProduct(event.target.value)} className="mt-1 min-h-11 w-full rounded-sm border border-[#475569] bg-white px-2 text-[13px] font-semibold text-[#111827] outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-[#1d4ed8] focus:ring-offset-1"><option value="">Personalizado / editar abajo</option>{products.map((product) => <option key={`${product.code}|${product.description}`} value={`${product.code}|${product.description}`}>{product.code} · {product.description}</option>)}</select></label><label className="mt-3 block text-[10px] font-extrabold text-[#1f2937]">Código producto<input required value={productCode} onChange={(event) => setProductCode(event.target.value)} className="mt-1 min-h-11 w-full rounded-sm border border-[#475569] bg-white px-2 text-[13px] font-semibold text-[#111827] outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-[#1d4ed8] focus:ring-offset-1" /></label><label className="mt-3 block text-[10px] font-extrabold text-[#1f2937]">Descripción producto<input required value={productDescription} onChange={(event) => setProductDescription(event.target.value)} className="mt-1 min-h-11 w-full rounded-sm border border-[#475569] bg-white px-2 text-[13px] font-semibold text-[#111827] outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-[#1d4ed8] focus:ring-offset-1" /></label><label className="mt-3 block text-[10px] font-extrabold text-[#1f2937]">Aves/jaba<input required type="number" min="1" step="1" value={shortcutBirds} onChange={(event) => setShortcutBirds(event.target.value)} className="mt-1 min-h-11 w-full rounded-sm border border-[#475569] bg-white px-2 text-[13px] font-semibold text-[#111827] outline-none focus:border-[#1d4ed8] focus:ring-2 focus:ring-[#1d4ed8] focus:ring-offset-1" /></label>{shortcutError && <p role="alert" className="mt-3 rounded-sm border border-[#b91c1c] bg-[#fef2f2] px-2 py-2 text-[10px] font-bold text-[#991b1b]">{shortcutError}</p>}<div className="mt-4 flex gap-2"><button type="submit" className="min-h-11 flex-1 rounded-sm border border-[#166534] bg-[#166534] px-2 text-[10px] font-extrabold text-white outline-none hover:bg-[#14532d] focus-visible:ring-2 focus-visible:ring-[#1d4ed8] focus-visible:ring-offset-2">Aplicar en sesión QA</button><button type="button" onClick={resetShortcutForm} className="min-h-11 rounded-sm border border-[#475569] bg-white px-3 text-[10px] font-bold text-[#1f2937] outline-none hover:bg-[#e2e8f0] focus-visible:ring-2 focus-visible:ring-[#1d4ed8] focus-visible:ring-offset-2">Cancelar</button></div></form></div>
      </section>}
      {isOtherCratesOpen && <section role="dialog" aria-modal="true" aria-label="Otros envases QA" className="absolute inset-3 z-20 overflow-auto rounded-md border-2 border-[#075985] bg-[#f8fafc] p-4 text-[#111827] shadow-2xl"><div className="flex items-start justify-between gap-3 border-b border-[#cbd5e1] pb-3"><div><h2 className="text-base font-extrabold">Otros envases QA</h2><p className="mt-1 text-[11px] font-semibold text-[#334155]">Selección de sesión: aplica sólo la tara unitaria.</p></div><button type="button" onClick={() => setIsOtherCratesOpen(false)} className="min-h-11 rounded-sm border border-[#334155] bg-white px-3 text-[11px] font-extrabold text-[#111827]">Volver al HMI</button></div><div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{compactCrateTypeCodes.map((code) => { const crateType = findWarehouseT2QaCrateType(code)!; return <button key={code} type="button" onClick={() => chooseCrateType(code)} className="min-h-11 rounded-sm border border-[#075985] bg-white px-2 text-left text-[11px] font-extrabold text-[#111827] outline-none hover:bg-[#e0f2fe] focus-visible:ring-2 focus-visible:ring-[#1d4ed8]"><span className="block">Envase {crateType.code}</span><span className="font-semibold text-[#075985]">Tara {crateType.tareKg.toFixed(1)} kg</span></button>; })}</div></section>}
    </div>

    {isCaptureTrayOpen && <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/80 p-4" role="presentation"><section role="dialog" aria-modal="true" aria-labelledby="warehouse-t2-capture-tray-title" className="flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-slate-500 bg-slate-900 shadow-xl"><header className="flex items-center justify-between gap-3 border-b border-slate-700 px-4 py-3"><div><h2 id="warehouse-t2-capture-tray-title" className="text-sm font-bold text-slate-100">Capturas de sesión QA — sin asignación operativa</h2><p className="text-[10px] text-slate-400">Consulta en memoria. Cerrar con Escape.</p></div><button ref={closeRef} type="button" onClick={() => setIsCaptureTrayOpen(false)} className="min-h-10 rounded border border-slate-500 px-3 text-xs font-bold text-slate-100 outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-primary">Cerrar</button></header><div className="min-h-0 overflow-y-auto p-4"><dl className="mb-3 grid grid-cols-5 gap-2 rounded border border-slate-700 bg-slate-950 p-2 text-[10px]"><div><dt className="text-slate-500">Capturas</dt><dd className="font-bold">{summary.captureCount}</dd></div><div><dt className="text-slate-500">Bruto</dt><dd className="font-bold">{formatKg(summary.grossWeightKg)}</dd></div><div><dt className="text-slate-500">Tara total</dt><dd className="font-bold">{formatKg(summary.totalTareKg)}</dd></div><div><dt className="text-slate-500">Neto</dt><dd className="font-bold">{formatKg(summary.netWeightKg)}</dd></div><div><dt className="text-slate-500">Jabas</dt><dd className="font-bold">{summary.crateCount}</dd></div></dl>{registrationNotice && <p role="status" className="mb-3 rounded border border-emerald-500 bg-emerald-950 p-2 text-xs text-emerald-100">Registro de prueba confirmado en memoria. No guardado en el sistema operativo.</p>}{preparedCapture && <section className="mb-3 rounded border border-cyan-500 bg-slate-950 p-3 text-xs"><h3 className="font-bold">Preparar registro QA</h3><label className="mt-2 block">Destino QA<select value={destinationId} onChange={(event) => setDestinationId(event.target.value)} className="ml-2 min-h-10 rounded border border-slate-600 bg-slate-900 px-2"><option value="">Seleccionar destino QA</option>{warehouseT2QaDestinations.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><dl className="mt-2 grid grid-cols-3 gap-2"><div>Captura: {preparedCapture.id}</div><div>Balanza: {preparedCapture.scaleId}</div><div>Neto: {formatKg(preparedCapture.pesoNeto)}</div><div>Jabas: {preparedCapture.cantidadJabas}</div><div>Aves reales: {preparedCapture.avesReales}</div><div>Destino: {destination?.label ?? "Pendiente"}</div></dl><button type="button" disabled={!destination || !isWarehouseT2QaCaptureCurrent(props.tickets, preparedCapture.id)} onClick={confirmQaRegistration} className="mt-3 min-h-10 rounded border border-emerald-700 bg-emerald-700 px-3 font-bold text-white disabled:cursor-not-allowed disabled:border-[#9ca3af] disabled:bg-[#e5e7eb] disabled:text-[#4b5563]">Confirmar registro QA</button><button type="button" onClick={cancelQaRegistration} className="ml-2 min-h-10 rounded border border-slate-500 px-3 font-bold">Cancelar</button></section>}{props.captures.length === 0 ? <p className="rounded border border-dashed border-slate-700 p-4 text-center text-sm text-slate-400">Aún no hay capturas QA en esta sesión.</p> : <div className="space-y-2">{props.captures.map((capture) => <article key={capture.id} className="rounded border border-slate-700 bg-slate-950 p-3 text-xs"><div className="flex items-center justify-between gap-2"><strong className="font-mono text-slate-100">{capture.id.slice(0, 8)}</strong><span className="text-slate-400">{capture.scaleId} · {new Date(capture.capturedAt).toLocaleTimeString()}</span></div><dl className="mt-2 grid grid-cols-6 gap-2"><div><dt className="text-slate-500">Bruto</dt><dd>{formatKg(capture.pesoBruto)}</dd></div><div><dt className="text-slate-500">Tara total</dt><dd>{formatKg(capture.taraTotal)}</dd></div><div><dt className="text-slate-500">Neto</dt><dd>{formatKg(capture.pesoNeto)}</dd></div><div><dt className="text-slate-500">Jabas</dt><dd>{capture.cantidadJabas}</dd></div><div><dt className="text-slate-500">Aves reales</dt><dd>{capture.avesReales}</dd></div><div><dt className="text-slate-500">Origen</dt><dd>{capture.source}</dd></div></dl><button type="button" disabled={!isWarehouseT2QaCaptureCurrent(props.tickets, capture.id) || isWarehouseT2QaCaptureRegistered(props.qaRegistrations, capture.id) || preparedCaptureId === capture.id} onClick={() => { setPreparedCaptureId(capture.id); setDestinationId(""); setRegistrationNotice(false); }} className="mt-2 min-h-10 rounded border border-cyan-700 px-3 text-[10px] font-bold disabled:cursor-not-allowed disabled:text-slate-500">{!isWarehouseT2QaCaptureCurrent(props.tickets, capture.id) ? "Anulada · solo historial" : isWarehouseT2QaCaptureRegistered(props.qaRegistrations, capture.id) ? "Registro QA confirmado" : "Preparar registro QA"}</button></article>)}</div>}<section className="mt-4 border-t border-slate-700 pt-3"><h3 className="text-xs font-bold">REGISTROS DE SESIÓN QA</h3>{props.qaRegistrations.map((registration) => <article key={registration.id} className="mt-2 rounded border border-emerald-700 bg-slate-950 p-2 text-xs"><b>{registration.id} · {isWarehouseT2QaCaptureCurrent(props.tickets, registration.captureId) ? "VIGENTE" : "HISTÓRICO · CAPTURA ANULADA"}</b><p>Captura: {registration.captureId} · Destino QA: {warehouseT2QaDestinations.find((item) => item.id === registration.syntheticDestinationId)?.label}</p><p>Balanza: {registration.capturedSnapshot.scaleId} · Neto: {formatKg(registration.capturedSnapshot.pesoNeto)} · Jabas: {registration.capturedSnapshot.cantidadJabas} · Aves reales: {registration.capturedSnapshot.avesReales}</p></article>)}</section></div></section></div>}
    {isCaptureTrayOpen && <aside aria-label="Identidad por captura QA" className="absolute bottom-6 left-6 z-20 max-h-40 max-w-md overflow-y-auto rounded border border-cyan-500 bg-slate-950/95 p-2 text-[10px] text-slate-100 shadow-xl"><b>Identidad de las pesadas</b>{props.captures.map((capture) => <p key={capture.id} className="mt-1">{capture.id.slice(0, 8)} · Producto: {captureProductLabel(capture)} · {captureContainerLabel(capture)} · Aves/jaba: {capture.avesPorJaba ?? "No aplica"}</p>)}{props.qaRegistrations.map((registration) => <p key={registration.id} className="mt-1 border-t border-slate-700 pt-1 text-emerald-200">Registro QA {registration.syntheticDestinationId}: Producto: {captureProductLabel(registration.capturedSnapshot)} · {captureContainerLabel(registration.capturedSnapshot)}</p>)}</aside>}
  </div>;
}
