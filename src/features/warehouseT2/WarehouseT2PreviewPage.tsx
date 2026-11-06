import { Activity, Scale } from "lucide-react";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { SimulatorScaleProvider } from "./SimulatorScaleProvider";
import type { ScaleReading, WarehouseT2PreviewCapture, WarehouseT2QaCapturedProduct, WarehouseT2ReceptionContext, WarehouseT2ReceptionContextOption } from "./types";
import { createWarehouseT2ReceptionContextSource } from "./warehouseT2ReceptionContextSource";
import { useScaleReadings } from "./useScaleReadings";
import { calculateNetWeight, calculateTheoreticalBirds, calculateTotalTare, canCaptureWeight } from "./weighingCalculations";
import { WarehouseT2DispatchSheet } from "./WarehouseT2DispatchSheet";
import { WarehouseT2DispatchBoard } from "./WarehouseT2DispatchBoard";
import { WarehouseT2WeighingHmi } from "./WarehouseT2WeighingHmi";
import { WarehouseT2SalesOrdersQaView } from "./WarehouseT2SalesOrdersQaView";
import { WarehouseT2QaMovementsView, initialWarehouseT2QaMovementTransition, reduceWarehouseT2QaMovementTransition } from "./WarehouseT2QaMovementsView";
import { WarehouseT2QaTraceabilityView } from "./WarehouseT2QaTraceabilityView";
import { registerWarehouseT2QaCapture, type WarehouseT2QaRegistration } from "./warehouseT2QaRegistrationModel";
import { applyWarehouseT2QaShortcut, initialWarehouseT2QaShortcuts, type WarehouseT2QaShortcut } from "./warehouseT2QaShortcuts";
import { associateWarehouseT2QaCapture, createWarehouseT2QaTicket, getWarehouseT2QaTicket, type WarehouseT2QaTicket } from "./warehouseT2QaTicketModel";
import { findWarehouseT2QaCrateType } from "./warehouseT2QaCrateTypes";

function numberValue(value: string): number { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; }

export function WarehouseT2PreviewPage() {
  const provider = useMemo(() => new SimulatorScaleProvider(), []);
  const receptionContextSource = useMemo(() => createWarehouseT2ReceptionContextSource(), []);
  const readings = useScaleReadings(provider);
  const [activeView, setActiveView] = useState<"dispatch" | "sheet" | "weighing" | "sales-orders" | "movements" | "traceability">("dispatch");
  const [cantidadJabas, setCantidadJabas] = useState(1);
  const [taraUnitaria, setTaraUnitaria] = useState(2.1);
  const [selectedCrateTypeCode, setSelectedCrateTypeCode] = useState<string | null>(null);
  const [tareOrigin, setTareOrigin] = useState<"qa_default" | "manual">("qa_default");
  const [avesPorJaba, setAvesPorJaba] = useState(10);
  const [avesReales, setAvesReales] = useState(10);
  const [shortcuts, setShortcuts] = useState<readonly WarehouseT2QaShortcut[]>(initialWarehouseT2QaShortcuts);
  const [selectedShortcutId, setSelectedShortcutId] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<WarehouseT2QaCapturedProduct | null>(null);
  const [captures, setCaptures] = useState<WarehouseT2PreviewCapture[]>([]);
  const [qaRegistrations, setQaRegistrations] = useState<WarehouseT2QaRegistration[]>([]);
  const [tickets, setTickets] = useState<readonly WarehouseT2QaTicket[]>([]);
  const [movementTransition, dispatchMovementTransition] = useReducer(reduceWarehouseT2QaMovementTransition, initialWarehouseT2QaMovementTransition);
  const movements = movementTransition.movements;
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [contextOptions, setContextOptions] = useState<WarehouseT2ReceptionContextOption[]>([]);
  const [selectedContextId, setSelectedContextId] = useState("");
  const [receptionContext, setReceptionContext] = useState<WarehouseT2ReceptionContext | null>(null);
  const [contextsStatus, setContextsStatus] = useState<"loading" | "success" | "error">("loading");
  const [contextStatus, setContextStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [contextError, setContextError] = useState<string | null>(null);
  const captureSequence = useRef(0);
  const captureInFlight = useRef(false);
  const taraTotal = calculateTotalTare({ crateCount: cantidadJabas, tarePerCrateKg: taraUnitaria });
  const avesTeoricas = calculateTheoreticalBirds({ crateCount: cantidadJabas, birdsPerCrate: avesPorJaba });

  useEffect(() => { let active = true; void receptionContextSource.listAvailableContexts().then((options) => { if (active) { setContextOptions(options); setContextsStatus("success"); } }).catch(() => { if (active) { setContextsStatus("error"); setContextError("No fue posible cargar los contextos T1."); } }); return () => { active = false; }; }, [receptionContextSource]);
  useEffect(() => { let active = true; if (!selectedContextId) { setReceptionContext(null); setContextStatus("idle"); return () => { active = false; }; } setContextStatus("loading"); setContextError(null); void receptionContextSource.getContext(selectedContextId).then((context) => { if (active) { setReceptionContext(context); setContextStatus("success"); } }).catch(() => { if (active) { setReceptionContext(null); setContextStatus("error"); setContextError("No fue posible cargar el contexto T1 seleccionado."); } }); return () => { active = false; }; }, [receptionContextSource, selectedContextId]);
  function capture(reading: ScaleReading) {
    if (captureInFlight.current || !canCaptureWeight({ reading, crateCount: cantidadJabas, tarePerCrateKg: taraUnitaria, birdsPerCrate: avesPorJaba, actualBirds: avesReales })) return;
    captureInFlight.current = true;
    captureSequence.current += 1;
    const id = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `warehouse-t2-${Date.now()}-${captureSequence.current}`;
    const capturedAt = new Date().toISOString();
    const snapshot: WarehouseT2PreviewCapture = {
      id, scaleId: reading.scaleId, pesoBruto: reading.weightKg, taraUnitaria, cantidadJabas, taraTotal,
      pesoNeto: calculateNetWeight({ grossWeightKg: reading.weightKg, totalTareKg: taraTotal }), avesPorJaba, avesTeoricas, avesReales, capturedAt, source: reading.source,
      product: selectedProduct ? { ...selectedProduct } : null,
      container: selectedCrateTypeCode ? { mode: "catalog", code: selectedCrateTypeCode, tareKg: taraUnitaria } : { mode: "without_catalog", code: null, tareKg: taraUnitaria, origin: tareOrigin },
    };
    setCaptures((current) => [snapshot, ...current]);
    if (selectedTicketId) setTickets((current) => {
      const outcome = associateWarehouseT2QaCapture(current, { ticketId: selectedTicketId, capture: snapshot, associatedAt: capturedAt });
      return outcome.ok ? outcome.tickets : current;
    });
    // The immutable capture is committed before the provider publishes its next full scene.
    provider.advanceAfterAcceptedCapture();
    queueMicrotask(() => { captureInFlight.current = false; });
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
    setQaRegistrations((current) => registerWarehouseT2QaCapture({ captures, registrations: current, captureId, syntheticDestinationId, registeredAt: new Date().toISOString() }));
  }
  function selectShortcut(shortcut: WarehouseT2QaShortcut) {
    const proposal = applyWarehouseT2QaShortcut(shortcut, cantidadJabas);
    setAvesPorJaba(proposal.birdsPerCrate);
    setAvesReales(proposal.actualBirds);
    setSelectedShortcutId(shortcut.id);
    setSelectedProduct({ code: shortcut.product.code, description: shortcut.product.description, source: "qa_shortcut" });
  }
  function selectCrateType(code: string) {
    const crateType = findWarehouseT2QaCrateType(code);
    if (!crateType) return;
    setSelectedCrateTypeCode(crateType.code);
    setTaraUnitaria(crateType.tareKg);
  }
  function setManualTare(value: string) {
    setTaraUnitaria(numberValue(value));
    setSelectedCrateTypeCode(null);
    setTareOrigin("manual");
  }
  return <section className={activeView === "dispatch" ? "flex min-h-0 flex-1 flex-col gap-2 animate-fadeIn" : "space-y-2 animate-fadeIn"}>
    <header className="flex shrink-0 items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 shadow-sm"><div className="flex min-w-0 items-center gap-2"><Scale className="size-5 shrink-0 text-slate-300" /><div className="min-w-0"><h1 className="text-sm font-bold text-slate-100">Almacén / Pesadas T2</h1><p className="truncate text-[11px] text-slate-400">QA efímero · simulador determinista · sin persistencia ni hardware</p></div></div><span className="hidden shrink-0 items-center gap-1 text-[11px] font-semibold text-slate-400 sm:inline-flex"><Activity className="size-3.5" /> Ciclo activo</span></header>
    <nav aria-label="Vistas de Warehouse T2" className="flex shrink-0 gap-1 overflow-x-auto rounded-xl border border-slate-700 bg-slate-900 p-1.5 shadow-sm">{(["dispatch", "sheet", "weighing", "sales-orders", "movements", "traceability"] as const).map((view) => { const label = view === "dispatch" ? "Tablero de despacho" : view === "sheet" ? "Hoja de despacho QA" : view === "weighing" ? "Pesaje HMI" : view === "sales-orders" ? "Pedidos de Venta QA" : view === "movements" ? "Movimientos QA" : "Trazabilidad QA"; return <button key={view} type="button" role="tab" aria-selected={activeView === view} aria-controls={`warehouse-t2-${view}-view`} onClick={() => setActiveView(view)} className={`min-h-10 shrink-0 flex-1 rounded-lg border px-3 text-xs font-bold outline-none focus-visible:ring-2 focus-visible:ring-slate-200 ${activeView === view ? "border-slate-300 bg-slate-200 text-slate-950" : "border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800"}`}>{label}</button>; })}</nav>
    {activeView === "dispatch" && <div id="warehouse-t2-dispatch-view" role="tabpanel" className="flex min-h-0 flex-1"><WarehouseT2DispatchBoard /></div>}
    {activeView === "sheet" && <div id="warehouse-t2-sheet-view" role="tabpanel" className="w-full"><WarehouseT2DispatchSheet /></div>}
    {activeView === "weighing" && <div id="warehouse-t2-weighing-view" role="tabpanel"><WarehouseT2WeighingHmi readings={readings} captures={captures} qaRegistrations={qaRegistrations} onConfirmQaRegistration={confirmQaRegistration} tickets={tickets} selectedTicketId={selectedTicketId} onCreateTicket={createTicket} onSelectTicket={setSelectedTicketId} onTicketsChange={setTickets} selectedTicket={getWarehouseT2QaTicket(tickets, selectedTicketId)} cantidadJabas={cantidadJabas} taraUnitaria={taraUnitaria} selectedCrateTypeCode={selectedCrateTypeCode} onSelectCrateType={selectCrateType} avesPorJaba={avesPorJaba} avesReales={avesReales} taraTotal={taraTotal} avesTeoricas={avesTeoricas} selectedProduct={selectedProduct} onClearProduct={() => setSelectedProduct(null)} onCantidadJabas={(value) => { setCantidadJabas(numberValue(value)); setSelectedShortcutId(null); }} onTaraUnitaria={setManualTare} onAvesPorJaba={(value) => { setAvesPorJaba(numberValue(value)); setSelectedShortcutId(null); }} onAvesReales={(value) => setAvesReales(numberValue(value))} onCapture={capture} shortcuts={shortcuts} selectedShortcutId={selectedShortcutId} onSelectShortcut={selectShortcut} onShortcutsChange={setShortcuts} contextOptions={contextOptions} selectedContextId={selectedContextId} onSelectContext={setSelectedContextId} receptionContext={receptionContext} contextsStatus={contextsStatus} contextStatus={contextStatus} contextError={contextError} /></div>}
    {activeView === "sales-orders" && <div id="warehouse-t2-sales-orders-view" role="tabpanel"><WarehouseT2SalesOrdersQaView /></div>}
    {activeView === "movements" && <div id="warehouse-t2-movements-view" role="tabpanel"><WarehouseT2QaMovementsView tickets={tickets} movements={movements} transition={movementTransition} onTransition={dispatchMovementTransition} /></div>}
    {activeView === "traceability" && <div id="warehouse-t2-traceability-view" role="tabpanel"><WarehouseT2QaTraceabilityView /></div>}
  </section>;
}
