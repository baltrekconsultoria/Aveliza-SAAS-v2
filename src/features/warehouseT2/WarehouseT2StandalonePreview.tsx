import { Activity, Scale } from "lucide-react";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { ReactNode } from "react";
import { SimulatorScaleProvider } from "./SimulatorScaleProvider";
import type { ScaleProvider } from "./scaleProvider";

import type { ScaleReading, WarehouseT2PreviewCapture, WarehouseT2QaCapturedProduct, WarehouseT2QaWeighingMode, WarehouseT2ReceptionContext, WarehouseT2ReceptionContextOption } from "./types";
import { WAREHOUSE_T2_QA_NO_CRATE_CODE } from "./warehouseT2QaCrateTypes";
import { createStandaloneQaContextSource as createWarehouseT2ReceptionContextSource } from "./warehouseT2StandaloneQaContext";
import { isValidScaleReading, useScaleReadings } from "./useScaleReadings";
import { calculateNetWeight, calculateTheoreticalBirds, calculateTotalTare } from "./weighingCalculations";
import { WarehouseT2DispatchSheet } from "./WarehouseT2DispatchSheet";
import { cloneDispatchSheetLines, INITIAL_DISPATCH_SHEET_LINES, initialDispatchQaZoneOrder, initialDispatchQaRowOrder } from "./warehouseT2DispatchSheetModel";
import { WarehouseT2SharedDispatchBoard } from "./WarehouseT2SharedDispatchBoard";
import { createBoardLedger } from "./warehouseT2BoardLedger";
import { INITIAL_DISPATCH_BOARD_ORDERS } from "./warehouseT2DispatchBoardModel";
import { deriveDispatchCustomerBlocks, initialDispatchBoardSequence, type DispatchBoardSequence } from "./warehouseT2DispatchSequenceModel";
import { WarehouseT2WeighingHmi } from "./WarehouseT2WeighingHmi";
import { WarehouseT2StandaloneSources } from "./WarehouseT2StandaloneSources";
import { updatePurchaseReceptionCorrection, type PurchaseReceptionCorrections } from "./warehouseT2PurchaseReceptionQa";

import { WarehouseT2QaMovementsView, initialWarehouseT2QaMovementTransition, reduceWarehouseT2QaMovementTransition } from "./WarehouseT2QaMovementsView";
import { WarehouseT2QaTraceabilityView, initialWarehouseT2QaTraceabilitySession, type WarehouseT2QaTraceabilitySession } from "./WarehouseT2QaTraceabilityView";
import { registerWarehouseT2QaCapture, type WarehouseT2QaRegistration } from "./warehouseT2QaRegistrationModel";
import { applyWarehouseT2QaShortcut, initialWarehouseT2QaShortcuts, type WarehouseT2QaShortcut } from "./warehouseT2QaShortcuts";
import { startWarehouseT2QaSessionReweighing, findWarehouseT2QaPendingReweighing, associateWarehouseT2QaCapture, createWarehouseT2QaTicket, getWarehouseT2QaTicket, type WarehouseT2QaTicket } from "./warehouseT2QaTicketModel";
import { findWarehouseT2QaCrateType } from "./warehouseT2QaCrateTypes";
import { isWarehouseT2QaCrateCount, validateWarehouseT2QaCapture, warehouseT2QaCaptureReasonMessage } from "./warehouseT2QaCaptureEligibility";

function numberValue(value: string): number { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; }

export function WarehouseT2StandalonePreview({ scaleProvider, hardwareReadOnly = false, dispatchExperiment, moduleActive = true }: {
  scaleProvider?: ScaleProvider; hardwareReadOnly?: boolean; dispatchExperiment?: ReactNode; moduleActive?: boolean;
} = {}) {
  const simulator = useMemo(() => new SimulatorScaleProvider(), []);
  const provider: ScaleProvider = scaleProvider ?? simulator;
  // Only the unchanged synthetic QA flow advances the simulator after capture.
  const onQaCaptureAccepted = scaleProvider ? undefined : () => simulator.advanceAfterAcceptedCapture();
  const receptionContextSource = useMemo(() => createWarehouseT2ReceptionContextSource(), []);
  const { readings, getCurrentReadings } = useScaleReadings(provider);
  const [sheetLines, setSheetLines] = useState(() => cloneDispatchSheetLines(INITIAL_DISPATCH_SHEET_LINES));
  const [sheetZones, setSheetZones] = useState(initialDispatchQaZoneOrder);
  const [sheetRows, setSheetRows] = useState(initialDispatchQaRowOrder);
  const [dispatchLedger, setDispatchLedger] = useState(createBoardLedger);
  const [purchaseCorrections, setPurchaseCorrections] = useState<PurchaseReceptionCorrections>(() => new Map());
  const [activeView, setActiveView] = useState<"dispatch" | "sheet" | "weighing" | "sales-orders" | "demo-sources" | "movements" | "traceability">("dispatch");
  const [cantidadJabas, setCantidadJabas] = useState(1);
  const [taraUnitaria, setTaraUnitaria] = useState(2.1);
  const [selectedCrateTypeCode, setSelectedCrateTypeCode] = useState<string | null>(null);
  const [avesPorJaba, setAvesPorJaba] = useState(10);
  const [avesReales, setAvesReales] = useState(10);
  const [avesRealesManuallyCorrected, setAvesRealesManuallyCorrected] = useState(false);
  // FB04-02: the "without crates" modality keeps its own values, so the traditional state above is never overwritten
  // and returning to "Con jabas" restores it exactly. Birds are typed manually (no default, no shortcut proposal).
  const [weighingMode, setWeighingMode] = useState<WarehouseT2QaWeighingMode>("CRATED");
  const [avesUnidades, setAvesUnidades] = useState(0);
  const [shortcuts, setShortcuts] = useState<readonly WarehouseT2QaShortcut[]>(initialWarehouseT2QaShortcuts);
  const [selectedShortcutId, setSelectedShortcutId] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<WarehouseT2QaCapturedProduct | null>(null);
  const [captures, setCaptures] = useState<WarehouseT2PreviewCapture[]>([]);
  const [qaRegistrations, setQaRegistrations] = useState<WarehouseT2QaRegistration[]>([]);
  const [tickets, setTickets] = useState<readonly WarehouseT2QaTicket[]>([]);
  // Lifted so the isolated synthetic demo survives a tab unmount, while a page refresh still clears it.
  const [traceabilitySession, setTraceabilitySession] = useState<WarehouseT2QaTraceabilitySession>(initialWarehouseT2QaTraceabilitySession);
  const [movementTransition, dispatchMovementTransition] = useReducer(reduceWarehouseT2QaMovementTransition, initialWarehouseT2QaMovementTransition);
  const movements = movementTransition.movements;
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const ticketsRef = useRef(tickets);
  ticketsRef.current = tickets;
  const pendingReweighing = findWarehouseT2QaPendingReweighing(tickets);
  // F2-FEEDBACK03: ephemeral Board presentation sequence shared with the HMI. Assignments stay inside the Board; reload restarts both.
  const [dispatchSequence, setDispatchSequence] = useState<DispatchBoardSequence>(() => initialDispatchBoardSequence(INITIAL_DISPATCH_BOARD_ORDERS));
  const [selectedDispatchCustomerKey, setSelectedDispatchCustomerKey] = useState<string | null>(null);
  const dispatchCustomerBlocks = useMemo(() => deriveDispatchCustomerBlocks(INITIAL_DISPATCH_BOARD_ORDERS, dispatchSequence), [dispatchSequence]);
  const [contextOptions, setContextOptions] = useState<WarehouseT2ReceptionContextOption[]>([]);
  const [selectedContextId, setSelectedContextId] = useState("");
  const [receptionContext, setReceptionContext] = useState<WarehouseT2ReceptionContext | null>(null);
  const [contextsStatus, setContextsStatus] = useState<"loading" | "success" | "error">("loading");
  const [contextStatus, setContextStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [contextError, setContextError] = useState<string | null>(null);
  const captureSequence = useRef(0);
  const captureInFlight = useRef(false);
  const unitsMode = weighingMode === "UNITS_NO_CRATE";
  // Effective values: SE (units) forces 0 crates / tare 0 / SE container; density is not applicable.
  const effectiveCrates = unitsMode ? 0 : cantidadJabas;
  const effectiveTare = unitsMode ? 0 : taraUnitaria;
  const effectiveCrateCode = unitsMode ? WAREHOUSE_T2_QA_NO_CRATE_CODE : selectedCrateTypeCode;
  const effectiveBirds = unitsMode ? avesUnidades : avesReales;
  const taraTotal = calculateTotalTare({ crateCount: effectiveCrates, tarePerCrateKg: effectiveTare });
  const avesTeoricas = unitsMode ? null : calculateTheoreticalBirds({ crateCount: cantidadJabas, birdsPerCrate: avesPorJaba });

  useEffect(() => { let active = true; void receptionContextSource.listAvailableContexts().then((options) => { if (active) { setContextOptions(options); setContextsStatus("success"); } }).catch(() => { if (active) { setContextsStatus("error"); setContextError("No fue posible cargar los contextos T1."); } }); return () => { active = false; }; }, [receptionContextSource]);
  useEffect(() => { let active = true; if (!selectedContextId) { setReceptionContext(null); setContextStatus("idle"); return () => { active = false; }; } setContextStatus("loading"); setContextError(null); void receptionContextSource.getContext(selectedContextId).then((context) => { if (active) { setReceptionContext(context); setContextStatus("success"); } }).catch(() => { if (active) { setReceptionContext(null); setContextStatus("error"); setContextError("No fue posible cargar el contexto T1 seleccionado."); } }); return () => { active = false; }; }, [receptionContextSource, selectedContextId]);
  function capture(reading: ScaleReading, numericEditPending: boolean): string | null {
    // Defense in depth: hardware cannot create snapshots even if a handler is invoked directly.
    if (hardwareReadOnly || reading.source === "hardware") return "Modo hardware QA: captura deshabilitada; estabilidad no comprobada.";
    if (captureInFlight.current) return "Hay una captura en curso; espere antes de repetirla.";
    const current = getCurrentReadings().find((candidate) => candidate.scaleId === reading.scaleId);
    const providerSnapshot = provider.getSnapshot().find((candidate) => candidate?.scaleId === reading.scaleId);
    const sameReading = (candidate: unknown): candidate is ScaleReading => isValidScaleReading(candidate) &&
      candidate.online && candidate.stable && candidate.scaleId === reading.scaleId &&
      candidate.weightKg === reading.weightKg && candidate.unit === reading.unit &&
      candidate.capturedAt === reading.capturedAt && candidate.source === reading.source &&
      candidate.online === reading.online && candidate.stable === reading.stable;
    // Both the last notification and the provider's current snapshot must agree.
    if (!sameReading(current) || !sameReading(providerSnapshot)) return "La lectura cambió o dejó de estar disponible.";
    const container = effectiveCrateCode ? { mode: "catalog" as const, code: effectiveCrateCode, tareKg: effectiveTare } : null;
    const eligibility = validateWarehouseT2QaCapture({ reading, crateCount: effectiveCrates, tarePerCrateKg: effectiveTare, birdsPerCrate: unitsMode ? null : avesPorJaba, actualBirds: effectiveBirds, product: selectedProduct, container, numericEditPending, weighingMode });
    if (eligibility.ok === false) return warehouseT2QaCaptureReasonMessage(eligibility.reason);
    captureInFlight.current = true;
    captureSequence.current += 1;
    const id = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `warehouse-t2-${Date.now()}-${captureSequence.current}`;
    const capturedAt = new Date().toISOString();
    const pending = findWarehouseT2QaPendingReweighing(ticketsRef.current);
    const replacementOf = pending && pending.ticket.id === selectedTicketId ? pending.weighing.captureId : null;
    const snapshot: WarehouseT2PreviewCapture = {
      id, scaleId: reading.scaleId, pesoBruto: reading.weightKg, taraUnitaria: effectiveTare, cantidadJabas: effectiveCrates, taraTotal,
      pesoNeto: calculateNetWeight({ grossWeightKg: reading.weightKg, totalTareKg: taraTotal }), avesPorJaba: unitsMode ? null : avesPorJaba, avesTeoricas, avesReales: effectiveBirds, capturedAt, source: reading.source,
      product: selectedProduct ? { ...selectedProduct } : null,
      container: container!,
      ...(replacementOf ? { id_pesada_anulada: replacementOf } : {}),
      // Traditional captures keep the exact historical shape (no discriminant); only SE captures carry it.
      ...(unitsMode ? { weighingMode: "UNITS_NO_CRATE" as const } : {}),
    };
    if (selectedTicketId) {
      const original = replacementOf ? pending?.weighing : null;
      const outcome = associateWarehouseT2QaCapture(ticketsRef.current, { ticketId: selectedTicketId, capture: snapshot, associatedAt: capturedAt, ...(original?.logisticsContext ? { logisticsContext: original.logisticsContext } : {}) });
      if (outcome.ok === false) { captureInFlight.current = false; return "No se pudo asociar la captura: " + outcome.reason + ". Continúe el repesaje para recuperar producto y envase."; }
      ticketsRef.current = outcome.tickets;
      setTickets(outcome.tickets);
    }
    setCaptures((current) => [snapshot, ...current]);
    // The immutable capture is committed before the provider publishes its next full scene.
    onQaCaptureAccepted?.();
    queueMicrotask(() => { captureInFlight.current = false; });
    return null;
  }
  function continueReweighing() {
    const pending = findWarehouseT2QaPendingReweighing(ticketsRef.current);
    if (!pending) return;
    const original = pending.weighing.capturedSnapshot;
    setSelectedTicketId(pending.ticket.id);
    setSelectedProduct(original.product ? { ...original.product } : null);
    setSelectedShortcutId(null);
    setWeighingMode(original.weighingMode === "UNITS_NO_CRATE" ? "UNITS_NO_CRATE" : "CRATED");
    if (original.weighingMode !== "UNITS_NO_CRATE") {
      setCantidadJabas(original.cantidadJabas);
      setTaraUnitaria(original.taraUnitaria);
      setSelectedCrateTypeCode(original.container.mode === "catalog" ? original.container.code : null);
      setAvesPorJaba(original.avesPorJaba ?? 0);
      setAvesReales(original.avesReales);
      setAvesRealesManuallyCorrected(true);
    } else setAvesUnidades(original.avesReales);
  }
  function startReweighing(ticketId: string, captureId: string, operatorId: string, operatorDisplay: string, additionalText: string): string | null {
    const outcome = startWarehouseT2QaSessionReweighing(ticketsRef.current, { ticketId, captureId, operatorId, operatorDisplay, additionalText, annulledAt: new Date().toISOString() });
    if (outcome.ok === false) return outcome.reason === "reweighing_pending" ? "Ya existe un repesaje pendiente. Continúe ese repesaje antes de iniciar otro." : "No se pudo iniciar el repesaje: " + outcome.reason;
    ticketsRef.current = outcome.tickets;
    setTickets(outcome.tickets);
    continueReweighing();
    return null;
  }
  function createTicket(position: number) {
    setTickets((current) => {
      const sequence = current.length + 1;
      const outcome = createWarehouseT2QaTicket(current, { id: `qa-ticket-${Date.now()}-${sequence}`, code: `QA-${String(sequence).padStart(3, "0")}`, position, createdAt: new Date().toISOString() });
      if (outcome.ok) setSelectedTicketId(outcome.ticket.id);
      return outcome.ok ? outcome.tickets : current;
    });
  }
  function confirmQaRegistration(captureId: string, syntheticDestinationId: string) {
    setQaRegistrations((current) => registerWarehouseT2QaCapture({ captures, tickets: ticketsRef.current, registrations: current, captureId, syntheticDestinationId, registeredAt: new Date().toISOString() }));
  }
  function selectShortcut(shortcut: WarehouseT2QaShortcut) {
    if (unitsMode) {
      // Without crates a shortcut only selects the product; it never proposes birds/crate or birds.
      setSelectedProduct({ code: shortcut.product.code, description: shortcut.product.description, source: "qa_shortcut" });
      return;
    }
    const proposal = applyWarehouseT2QaShortcut(shortcut, cantidadJabas);
    setAvesPorJaba(proposal.birdsPerCrate);
    setAvesReales(proposal.actualBirds);
    setAvesRealesManuallyCorrected(false);
    setSelectedShortcutId(shortcut.id);
    setSelectedProduct({ code: shortcut.product.code, description: shortcut.product.description, source: "qa_shortcut" });
  }
  // FIX03: clearing the product also drops the shortcut that originated it (highlight, aria-pressed, notice, aves auto-proposal).
  // Crate/tare and every numeric value (aves/jaba, aves reales, jabas) are left exactly as they are.
  function clearProduct() {
    setSelectedProduct(null);
    setSelectedShortcutId(null);
  }
  function selectCrateType(code: string) {
    if (unitsMode) return;
    const crateType = findWarehouseT2QaCrateType(code);
    // SE is only reachable through the "Sin jabas" modality: it is never stored as a traditional crate selection.
    if (!crateType || crateType.code === WAREHOUSE_T2_QA_NO_CRATE_CODE) return;
    setSelectedCrateTypeCode(crateType.code);
    setTaraUnitaria(crateType.tareKg);
  }
  function setManualTare(value: string) {
    if (unitsMode) return;
    setTaraUnitaria(numberValue(value));
    setSelectedCrateTypeCode(null);
  }
  function setCrateCount(value: string) {
    if (unitsMode) return;
    const parsed = Number(value);
    if (!isWarehouseT2QaCrateCount(parsed)) return;
    setCantidadJabas(parsed);
    const shortcut = shortcuts.find((item) => item.id === selectedShortcutId && item.active);
    if (shortcut && !avesRealesManuallyCorrected) setAvesReales(parsed * shortcut.birdsPerCrate);
  }
  function setDensity(value: string) {
    if (unitsMode) return;
    const parsed = numberValue(value);
    setAvesPorJaba(parsed);
    const compatible = shortcuts.find((shortcut) => shortcut.active && shortcut.birdsPerCrate === parsed && selectedProduct?.code === shortcut.product.code && selectedProduct.description === shortcut.product.description);
    setSelectedShortcutId(compatible?.id ?? null);
  }
  return <section className={activeView === "dispatch" ? "flex min-h-0 flex-1 flex-col gap-2 animate-fadeIn" : "space-y-2 animate-fadeIn"}>
    <header className="flex shrink-0 items-center justify-between gap-3 rounded-xl border border-slate-300 bg-white px-3 py-2 shadow-sm"><div className="flex min-w-0 items-center gap-2"><Scale className="size-5 shrink-0 text-cyan-700" /><div className="min-w-0"><h1 className="text-sm font-bold text-slate-950">Almacén / Pesadas T2</h1><p className="truncate text-[11px] text-slate-600">{hardwareReadOnly ? "QA hardware · pesos reales · solo lectura · sin capturas ni persistencia" : "QA efímero · simulador determinista · sin persistencia ni hardware"}</p></div></div><span className="hidden shrink-0 items-center gap-1 text-[11px] font-semibold text-slate-600 sm:inline-flex"><Activity className="size-3.5" /> Ciclo activo</span></header>
    <nav aria-label="Vistas de Warehouse T2" className="flex shrink-0 gap-1 overflow-x-auto rounded-xl border border-slate-300 bg-white p-1.5 shadow-sm">{(["demo-sources", "sheet", "dispatch", "weighing"] as const).map((view) => { const label = view === "dispatch" ? "Tablero de despacho" : view === "sheet" ? "Hoja de despacho QA" : view === "weighing" ? "Pesaje HMI" : view === "demo-sources" ? "Compras y Balance QA" : "Compras y Balance QA"; return <button key={view} type="button" role="tab" aria-selected={activeView === view} aria-controls={`warehouse-t2-${view}-view`} onClick={() => setActiveView(view)} className={`min-h-10 shrink-0 flex-1 rounded-lg border px-3 text-xs font-bold outline-none focus-visible:ring-2 focus-visible:ring-cyan-700 focus-visible:ring-offset-2 ${activeView === view ? "border-cyan-800 bg-cyan-800 text-white" : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"}`}>{label}</button>; })}</nav>
    {activeView === "dispatch" && <div id="warehouse-t2-dispatch-view" role="tabpanel" className="flex min-h-0 flex-1"><WarehouseT2SharedDispatchBoard session={{ ledger: dispatchLedger, setLedger: setDispatchLedger }} sequence={dispatchSequence} onSequenceChange={setDispatchSequence} onRestoreSequence={() => setDispatchSequence(initialDispatchBoardSequence(INITIAL_DISPATCH_BOARD_ORDERS))} /></div>}
    {activeView === "dispatch" && !hardwareReadOnly && dispatchExperiment}
    {activeView === "sheet" && moduleActive && <div id="warehouse-t2-sheet-view" role="tabpanel" className="w-full"><WarehouseT2DispatchSheet session={{ lines: sheetLines, setLines: setSheetLines, zoneOrder: sheetZones, setZoneOrder: setSheetZones, rowOrder: sheetRows, setRowOrder: setSheetRows }} /></div>}
    {activeView === "weighing" && moduleActive && <div id="warehouse-t2-weighing-view" role="tabpanel"><WarehouseT2WeighingHmi syntheticContext syntheticModules={[{ id: "qa-module-01", purchaseOrderId: "00000000-0000-4000-8000-000000000001", label: "Módulo sintético QA Norte" }, { id: "qa-module-02", purchaseOrderId: "00000000-0000-4000-8000-000000000001", label: "Módulo sintético QA Centro" }, { id: "qa-module-03", purchaseOrderId: "00000000-0000-4000-8000-000000000002", label: "Módulo sintético QA Sur" }]} hardwareReadOnly={hardwareReadOnly} readings={readings} captures={captures} qaRegistrations={qaRegistrations} onConfirmQaRegistration={confirmQaRegistration} tickets={tickets} selectedTicketId={selectedTicketId} onCreateTicket={createTicket} onSelectTicket={setSelectedTicketId} onTicketsChange={setTickets} selectedTicket={getWarehouseT2QaTicket(tickets, selectedTicketId)} pendingReweighingCaptureId={pendingReweighing?.weighing.captureId ?? null} pendingReweighingTicketCode={pendingReweighing?.ticket.code ?? null} onContinueReweighing={continueReweighing} onStartReweighing={startReweighing} cantidadJabas={effectiveCrates} taraUnitaria={effectiveTare} selectedCrateTypeCode={effectiveCrateCode} weighingMode={weighingMode} onSelectWeighingMode={setWeighingMode} onSelectCrateType={selectCrateType} avesPorJaba={avesPorJaba} avesReales={effectiveBirds} avesRealesManuallyCorrected={avesRealesManuallyCorrected} taraTotal={taraTotal} avesTeoricas={avesTeoricas} selectedProduct={selectedProduct} onClearProduct={clearProduct} onCantidadJabas={setCrateCount} onTaraUnitaria={setManualTare} onAvesPorJaba={setDensity} onAvesReales={(value) => { if (unitsMode) { setAvesUnidades(numberValue(value)); return; } setAvesReales(numberValue(value)); setAvesRealesManuallyCorrected(true); }} onCapture={capture} shortcuts={shortcuts} selectedShortcutId={unitsMode ? null : selectedShortcutId} onSelectShortcut={selectShortcut} onShortcutsChange={setShortcuts} contextOptions={contextOptions} selectedContextId={selectedContextId} onSelectContext={setSelectedContextId} receptionContext={receptionContext} contextsStatus={contextsStatus} contextStatus={contextStatus} contextError={contextError} dispatchCustomerBlocks={dispatchCustomerBlocks} selectedDispatchCustomerKey={selectedDispatchCustomerKey} onSelectDispatchCustomer={setSelectedDispatchCustomerKey} /></div>}

    {activeView === "demo-sources" && <div id="warehouse-t2-demo-sources-view" role="tabpanel"><WarehouseT2StandaloneSources corrections={purchaseCorrections} onCorrection={(id, correction) => setPurchaseCorrections(current => updatePurchaseReceptionCorrection(current, id, correction))} /></div>}
    {activeView === "movements" && <div id="warehouse-t2-movements-view" role="tabpanel"><WarehouseT2QaMovementsView tickets={tickets} movements={movements} transition={movementTransition} onTransition={dispatchMovementTransition} /></div>}
    {activeView === "traceability" && <div id="warehouse-t2-traceability-view" role="tabpanel"><WarehouseT2QaTraceabilityView tickets={tickets} session={traceabilitySession} onSessionChange={setTraceabilitySession} /></div>}
  </section>;
}
