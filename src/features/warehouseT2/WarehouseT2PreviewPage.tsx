import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, CircleAlert, Scale, Wifi, WifiOff } from "lucide-react";
import { SimulatorScaleProvider } from "./SimulatorScaleProvider";
import type { ScaleReading, WarehouseT2PreviewCapture, WarehouseT2RouteContext } from "./types";
import type {
  WarehouseT2ReceptionContext,
  WarehouseT2ReceptionContextOption,
} from "./types";
import { createWarehouseT2ReceptionContextSource } from "./warehouseT2ReceptionContextSource";
import { createWarehouseT2RouteContextSource } from "./warehouseT2RouteContextSource";
import {
  warehouseT2PurchaseOrderStatusLabel,
  warehouseT2RouteStatusLabel,
} from "./warehouseT2StatusLabels";
import { useScaleReadings } from "./useScaleReadings";
import {
  calculateNetWeight,
  calculateTheoreticalBirds,
  calculateTotalTare,
  canCaptureWeight,
} from "./weighingCalculations";
import { buildWarehouseT2T1Diagnostics } from "./warehouseT2T1Diagnostics";
import { WarehouseT2DispatchSheet } from "./WarehouseT2DispatchSheet";
import { WarehouseT2DispatchBoard } from "./WarehouseT2DispatchBoard";

function numberValue(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatKg(value: number): string {
  return `${value.toFixed(2)} kg`;
}

function formatDiagnosticDelta(delta: number | null): string {
  if (delta === null) return "No comparable";
  if (delta === 0) return "Sin cambio";
  return delta > 0 ? `+${delta}` : String(delta);
}

export function WarehouseT2PreviewPage() {
  const provider = useMemo(() => new SimulatorScaleProvider(), []);
  const receptionContextSource = useMemo(
    () => createWarehouseT2ReceptionContextSource(),
    [],
  );
  const routeContextSource = useMemo(() => createWarehouseT2RouteContextSource(), []);
  const readings = useScaleReadings(provider);
  const [activeView, setActiveView] = useState<"dispatch" | "sheet" | "weighing">("dispatch");
  const [cantidadJabas, setCantidadJabas] = useState(1);
  const [taraUnitaria, setTaraUnitaria] = useState(2.1);
  const [avesPorJaba, setAvesPorJaba] = useState(10);
  const [avesReales, setAvesReales] = useState(10);
  const [captures, setCaptures] = useState<WarehouseT2PreviewCapture[]>([]);
  const [contextOptions, setContextOptions] = useState<WarehouseT2ReceptionContextOption[]>([]);
  const [selectedContextId, setSelectedContextId] = useState("");
  const [receptionContext, setReceptionContext] = useState<WarehouseT2ReceptionContext | null>(null);
  const [contextsStatus, setContextsStatus] = useState<"loading" | "success" | "error">("loading");
  const [contextStatus, setContextStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [contextError, setContextError] = useState<string | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState("");
  const [routeContext, setRouteContext] = useState<WarehouseT2RouteContext | null>(null);
  const [routeContextStatus, setRouteContextStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [routeContextError, setRouteContextError] = useState<string | null>(null);
  const captureSequence = useRef(0);

  const taraTotal = calculateTotalTare({ crateCount: cantidadJabas, tarePerCrateKg: taraUnitaria });
  const avesTeoricas = calculateTheoreticalBirds({ crateCount: cantidadJabas, birdsPerCrate: avesPorJaba });
  const t1Diagnostics = useMemo(
    () => receptionContext && routeContext
      ? buildWarehouseT2T1Diagnostics(receptionContext, routeContext)
      : null,
    [receptionContext, routeContext],
  );

  useEffect(() => {
    let active = true;
    void receptionContextSource.listAvailableContexts()
      .then((options) => {
        if (!active) return;
        setContextOptions(options);
        setContextsStatus("success");
      })
      .catch(() => {
        if (!active) return;
        setContextsStatus("error");
        setContextError("No fue posible cargar los contextos T1.");
      });
    return () => { active = false; };
  }, [receptionContextSource]);

  useEffect(() => {
    let active = true;
    setSelectedRouteId("");
    setRouteContext(null);
    setRouteContextStatus("idle");
    setRouteContextError(null);
    if (!selectedContextId) {
      setReceptionContext(null);
      setContextStatus("idle");
      return () => { active = false; };
    }
    setContextStatus("loading");
    setContextError(null);
    void receptionContextSource.getContext(selectedContextId)
      .then((context) => {
        if (!active) return;
        setReceptionContext(context);
        setContextStatus("success");
      })
      .catch(() => {
        if (!active) return;
        setReceptionContext(null);
        setContextStatus("error");
        setContextError("No fue posible cargar el contexto T1 seleccionado.");
      });
    return () => { active = false; };
  }, [receptionContextSource, selectedContextId]);

  useEffect(() => {
    let active = true;
    if (!selectedRouteId) {
      setRouteContext(null);
      setRouteContextStatus("idle");
      return () => { active = false; };
    }
    setRouteContext(null);
    setRouteContextStatus("loading");
    setRouteContextError(null);
    void routeContextSource.getRouteContext(selectedRouteId)
      .then((context) => {
        if (!active) return;
        setRouteContext(context);
        setRouteContextStatus("success");
      })
      .catch(() => {
        if (!active) return;
        setRouteContext(null);
        setRouteContextStatus("error");
        setRouteContextError("No fue posible cargar el detalle de Ruta T1 seleccionado.");
      });
    return () => { active = false; };
  }, [routeContextSource, selectedRouteId]);

  function selectReceptionContext(purchaseOrderId: string) {
    // Clear synchronously so a Route from the prior order is never rendered.
    setSelectedRouteId("");
    setRouteContext(null);
    setRouteContextStatus("idle");
    setRouteContextError(null);
    setSelectedContextId(purchaseOrderId);
  }

  function selectRoute(routeId: string) {
    setRouteContext(null);
    setRouteContextError(null);
    setSelectedRouteId(routeId);
  }

  function capture(reading: ScaleReading) {
    if (!canCaptureWeight({
      reading,
      crateCount: cantidadJabas,
      tarePerCrateKg: taraUnitaria,
      birdsPerCrate: avesPorJaba,
      actualBirds: avesReales,
    })) return;

    captureSequence.current += 1;
    const id = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `warehouse-t2-${Date.now()}-${captureSequence.current}`;
    const capturedAt = new Date().toISOString();
    const entry: WarehouseT2PreviewCapture = {
      id,
      scaleId: reading.scaleId,
      pesoBruto: reading.weightKg,
      taraUnitaria,
      cantidadJabas,
      taraTotal,
      pesoNeto: calculateNetWeight({ grossWeightKg: reading.weightKg, totalTareKg: taraTotal }),
      avesPorJaba,
      avesTeoricas,
      avesReales,
      capturedAt,
      source: reading.source,
    };
    setCaptures((current) => [entry, ...current]);
  }

  return (
    <section className={activeView === "dispatch" ? "flex min-h-0 flex-1 flex-col gap-3 animate-fadeIn" : "space-y-6 animate-fadeIn"}>
      <header className="shrink-0 rounded-2xl border border-amber-500/30 bg-gradient-to-r from-slate-900 to-slate-850 p-4 shadow-sm">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div className="flex gap-3">
            <div className="grid size-11 place-items-center rounded-xl bg-[#971d75]/20 text-[#e772bb]"><Scale className="size-6" /></div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-slate-100">Almacén / Pesadas T2</h1>
                <span className="rounded-full border border-amber-400 bg-amber-100 px-2 py-0.5 text-[10px] font-bold tracking-wider text-amber-950">PREVIEW · SIMULADOR</span>
              </div>
              <p className="mt-1 text-sm text-slate-400">Lecturas en memoria desde ScaleProvider. Sin persistencia, hardware ni integración operativa.</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400"><Activity className="size-4 text-[#e772bb]" /> Ciclo determinista activo</span>
        </div>
      </header>

      <nav aria-label="Vistas de Warehouse T2" className="flex shrink-0 gap-2 rounded-2xl border border-slate-700 bg-slate-900 p-2 shadow-sm">
        <button
          type="button"
          role="tab"
          aria-selected={activeView === "dispatch"}
          aria-controls="warehouse-t2-dispatch-view"
          onClick={() => setActiveView("dispatch")}
          className={`min-h-11 flex-1 rounded-xl border px-4 text-sm font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-cyan-200 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 ${activeView === "dispatch" ? "border-cyan-500 bg-cyan-100 text-cyan-950" : "border-slate-600 bg-slate-950 text-slate-100 hover:border-slate-400 hover:bg-slate-800"}`}
        >Tablero de despacho</button>
        <button
          type="button"
          role="tab"
          aria-selected={activeView === "sheet"}
          aria-controls="warehouse-t2-sheet-view"
          onClick={() => setActiveView("sheet")}
          className={`min-h-11 flex-1 rounded-xl border px-4 text-sm font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-cyan-200 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 ${activeView === "sheet" ? "border-cyan-500 bg-cyan-100 text-cyan-950" : "border-slate-600 bg-slate-950 text-slate-100 hover:border-slate-400 hover:bg-slate-800"}`}
        >Hoja de despacho QA</button>
        <button
          type="button"
          role="tab"
          aria-selected={activeView === "weighing"}
          aria-controls="warehouse-t2-weighing-view"
          onClick={() => setActiveView("weighing")}
          className={`min-h-11 flex-1 rounded-xl border px-4 text-sm font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-cyan-200 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 ${activeView === "weighing" ? "border-cyan-500 bg-cyan-100 text-cyan-950" : "border-slate-600 bg-slate-950 text-slate-100 hover:border-slate-400 hover:bg-slate-800"}`}
        >Pesaje HMI</button>
      </nav>

      {activeView === "dispatch" && <div id="warehouse-t2-dispatch-view" role="tabpanel" className="flex min-h-0 flex-1"><WarehouseT2DispatchBoard /></div>}
      {activeView === "sheet" && <div id="warehouse-t2-sheet-view" role="tabpanel" className="mx-auto w-full max-w-7xl"><WarehouseT2DispatchSheet /></div>}

      {activeView === "weighing" && <div id="warehouse-t2-weighing-view" role="tabpanel" className="mx-auto w-full max-w-7xl space-y-6">

      <section className="overflow-hidden rounded-2xl border border-cyan-500/25 bg-slate-900 shadow-sm">
        <div className="border-b border-slate-800 px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-slate-100">Contexto de recepción T1</h2>
            <span className="rounded-full border border-cyan-400 bg-cyan-100 px-2 py-0.5 text-[10px] font-bold tracking-wider text-cyan-950">SOLO LECTURA</span>
            {import.meta.env.VITE_AUTH_MODE === "mock" && <span className="rounded-full border border-violet-400 bg-violet-100 px-2 py-0.5 text-[10px] font-bold tracking-wider text-violet-950">DATOS SIMULADOS</span>}
          </div>
          <p className="mt-1 text-xs text-slate-400">No representa todavía un Pedido T2. La selección es informativa y no altera las capturas de pesaje.</p>
        </div>
        <div className="p-5">
          <label className="block max-w-xl text-xs font-semibold text-slate-400">
            Pedido T1
            <select
              value={selectedContextId}
              disabled={contextsStatus === "loading" || contextsStatus === "error"}
              onChange={(event) => selectReceptionContext(event.target.value)}
              className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-cyan-300 focus:ring-2 focus:ring-cyan-300/50 disabled:cursor-not-allowed disabled:text-slate-400"
            >
              <option value="">{contextsStatus === "loading" ? "Cargando contextos..." : "Seleccione un Pedido T1"}</option>
              {contextOptions.map((option) => <option key={option.id} value={option.id}>{option.code} · {option.supplierName}{option.farmName ? ` · ${option.farmName}` : ""}</option>)}
            </select>
          </label>
          {contextsStatus === "error" && <p className="mt-3 text-xs text-red-300">{contextError}</p>}
          {contextsStatus === "success" && contextOptions.length === 0 && <p className="mt-3 text-xs text-slate-500">No hay Pedidos T1 disponibles para mostrar.</p>}
          {contextStatus === "loading" && <p className="mt-4 text-sm text-slate-400">Cargando contexto de recepción…</p>}
          {contextStatus === "error" && <p className="mt-4 text-sm text-red-300">{contextError}</p>}
          {receptionContext && contextStatus === "success" && (
            <div className="mt-5 space-y-5">
              <dl className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-5">
                {[
                  ["Pedido", receptionContext.purchaseOrder.code],
                  ["Estado operacional", warehouseT2PurchaseOrderStatusLabel(receptionContext.purchaseOrder.operationalStatus)],
                  ["Proveedor", receptionContext.supplier.name],
                  ["Granja", receptionContext.farm.name ?? "—"],
                  ["Destino", receptionContext.destination ?? "—"],
                ].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3"><dt className="text-slate-500">{label}</dt><dd className="mt-1 font-semibold text-slate-200">{value}</dd></div>)}
              </dl>
              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full min-w-[780px] text-left text-xs"><thead className="bg-slate-950 text-[10px] uppercase tracking-wider text-slate-500"><tr>{["Producto", "Jabas solicitadas", "Aves / jaba", "Rango configurado", "Rango solicitado"].map((heading) => <th key={heading} className="px-4 py-3 font-bold">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-800">{receptionContext.lines.map((line) => <tr key={line.purchaseOrderItemId} className="text-slate-300"><td className="px-4 py-3 font-semibold text-slate-100">{line.product.name} <span className="font-normal text-slate-500">{line.product.code}</span></td><td className="px-4 py-3">{line.requestedCrates}</td><td className="px-4 py-3">{line.birdsPerCrate}</td><td className="px-4 py-3">{line.configuredWeightRangeKg.min}–{line.configuredWeightRangeKg.max} kg</td><td className="px-4 py-3">{line.requestedWeightRangeKg.min}–{line.requestedWeightRangeKg.max} kg</td></tr>)}</tbody></table>
                {receptionContext.lines.length === 0 && <p className="px-4 py-5 text-xs text-slate-500">El Pedido T1 no tiene líneas.</p>}
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Rutas T1 asociadas</h3>
                {receptionContext.routeSummaries.length === 0 ? <p className="mt-2 text-xs text-slate-500">No hay Rutas T1 asociadas.</p> : <div className="mt-2 flex flex-wrap gap-2">{receptionContext.routeSummaries.map((route) => <button key={route.id} type="button" onClick={() => selectRoute(route.id)} className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${selectedRouteId === route.id ? "border-cyan-400 bg-cyan-400/10" : "border-slate-800 bg-slate-950 hover:border-slate-600"}`}><span className="font-bold text-slate-200">{route.code}</span><span className="mx-2 text-slate-600">·</span><span className="text-slate-400">{warehouseT2RouteStatusLabel(route.status)}</span><span className="mx-2 text-slate-600">·</span><span className="text-slate-400">{route.assignedCratesTotal} jabas programadas</span></button>)}</div>}
              </div>
              {routeContextStatus === "loading" && <p className="text-sm text-slate-400">Cargando detalle de Ruta T1…</p>}
              {routeContextStatus === "error" && <p className="text-sm text-red-300">{routeContextError}</p>}
              {routeContext && routeContextStatus === "success" && (
                <section className="rounded-xl border border-cyan-500/25 bg-slate-950/60 p-4">
                  <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-bold text-slate-100">Detalle Ruta T1</h3><span className="rounded-full border border-cyan-400 bg-cyan-100 px-2 py-0.5 text-[10px] font-bold tracking-wider text-cyan-950">SOLO LECTURA</span></div>
                  <p className="mt-1 text-xs text-slate-400">Este detalle es informativo y todavía no define la unidad de recepción o pesaje.</p>
                  <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">{[
                    ["Código", routeContext.route.code], ["Estado", warehouseT2RouteStatusLabel(routeContext.route.status)], ["Fecha", routeContext.route.routeDate], ["Orden de salida", String(routeContext.route.departureOrder)],
                    ["Origen", routeContext.origin], ["Destino", routeContext.destination], ["Proveedor", routeContext.supplier.name], ["Granja", routeContext.farm.name],
                    ["Chofer", routeContext.logistics.driverName ?? "—"], ["Unidad", routeContext.logistics.fleetUnitPlate ?? "—"], ["Carreta", routeContext.logistics.trailerPlate ?? "—"],
                  ].map(([label, value]) => <div key={label} className="rounded-lg border border-slate-800 bg-slate-900 p-3"><dt className="text-slate-500">{label}</dt><dd className="mt-1 font-semibold text-slate-200">{value}</dd></div>)}</dl>
                  <p className="mt-4 text-xs text-slate-400">Las jabas del Pedido corresponden al snapshot conservado por la Ruta y pueden diferir del Pedido T1 actual.</p>
                  <div className="mt-2 overflow-x-auto rounded-lg border border-slate-800"><table className="w-full min-w-[820px] text-left text-xs"><thead className="bg-slate-900 text-[10px] uppercase tracking-wider text-slate-500"><tr>{["Producto", "Jabas Pedido (snapshot Ruta)", "Jabas programadas en Ruta", "Jabas reales registradas", "Aves / jaba"].map((heading) => <th key={heading} className="px-4 py-3 font-bold">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-800">{routeContext.lines.map((line) => <tr key={line.routeLineId} className="text-slate-300"><td className="px-4 py-3 font-semibold text-slate-100">{line.product.name} <span className="font-normal text-slate-500">{line.product.code}</span></td><td className="px-4 py-3">{line.orderedCratesSnapshot}</td><td className="px-4 py-3">{line.assignedCrates}</td><td className="px-4 py-3">{line.actualCrates}</td><td className="px-4 py-3">{line.birdsPerCrate}</td></tr>)}</tbody></table>{routeContext.lines.length === 0 && <p className="px-4 py-5 text-xs text-slate-500">La Ruta T1 no tiene líneas.</p>}</div>
                  {t1Diagnostics && (
                    <section className="mt-5 rounded-lg border border-slate-700 bg-slate-900/70 p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-slate-100">Comparativa T1</h4>
                        <span className="rounded-full border border-slate-400/30 bg-slate-400/10 px-2 py-0.5 text-[10px] font-bold tracking-wider text-slate-300">DIAGNÓSTICO</span>
                        <span className="rounded-full border border-slate-400/30 bg-slate-400/10 px-2 py-0.5 text-[10px] font-bold tracking-wider text-slate-300">SOLO LECTURA</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-400">Compara el Pedido T1 actual con el snapshot conservado por la Ruta y sus cantidades programadas/reales. Las diferencias son informativas y todavía no constituyen reglas de recepción.</p>
                      {!t1Diagnostics.samePurchaseOrder && <p className="mt-2 text-xs text-slate-400">Los contextos mostrados pertenecen a Pedidos T1 distintos; la comparativa sigue siendo solo informativa.</p>}
                      <div className="mt-3 overflow-x-auto rounded-lg border border-slate-800">
                        <table className="w-full min-w-[930px] text-left text-xs">
                          <thead className="bg-slate-950 text-[10px] uppercase tracking-wider text-slate-500"><tr>{["Producto", "Pedido actual", "Snapshot Pedido en Ruta", "Programadas en Ruta", "Reales registradas", "Δ actual vs snapshot"].map((heading) => <th key={heading} className="px-4 py-3 font-bold">{heading}</th>)}</tr></thead>
                          <tbody className="divide-y divide-slate-800">{t1Diagnostics.lines.map((line) => <tr key={line.purchaseOrderItemId} className="text-slate-300"><td className="px-4 py-3 font-semibold text-slate-100">{line.product.name} <span className="font-normal text-slate-500">{line.product.code}</span></td><td className="px-4 py-3">{line.currentRequestedCrates ?? "—"}</td><td className="px-4 py-3">{line.routeOrderedCratesSnapshot}</td><td className="px-4 py-3">{line.routeAssignedCrates}</td><td className="px-4 py-3">{line.routeActualCrates}</td><td className="px-4 py-3 text-slate-200">{formatDiagnosticDelta(line.currentVsSnapshotDelta)}</td></tr>)}</tbody>
                        </table>
                        {t1Diagnostics.lines.length === 0 && <p className="px-4 py-5 text-xs text-slate-500">La Ruta seleccionada no tiene líneas para comparar.</p>}
                      </div>
                      <p className="mt-2 text-xs text-slate-500">La Ruta seleccionada puede cubrir solo una parte de las líneas del Pedido.</p>
                    </section>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid gap-4 md:grid-cols-3">
          {readings.map((reading) => {
            const canCapture = canCaptureWeight({
              reading,
              crateCount: cantidadJabas,
              tarePerCrateKg: taraUnitaria,
              birdsPerCrate: avesPorJaba,
              actualBirds: avesReales,
            });
            const pesoNeto = calculateNetWeight({ grossWeightKg: reading.weightKg, totalTareKg: taraTotal });
            const netoEstimado = reading.online && reading.weightKg > taraTotal ? formatKg(pesoNeto) : "—";
            return (
              <article key={reading.scaleId} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div><p className="text-xs font-bold tracking-widest text-slate-500">{reading.scaleId}</p><p className="mt-1 text-sm font-semibold text-slate-300">Balanza simulada</p></div>
                  {reading.online ? <Wifi className="size-5 text-emerald-300" aria-label="Online" /> : <WifiOff className="size-5 text-red-300" aria-label="Offline" />}
                </div>
                <p className="mt-7 font-mono text-4xl font-bold tracking-tight text-slate-100">{formatKg(reading.weightKg)}</p>
                <p className="mt-1 text-xs text-slate-500">Actualizado {new Date(reading.capturedAt).toLocaleTimeString()}</p>
                <div className="mt-5 grid grid-cols-2 gap-2 text-[11px] font-bold">
                  <span className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 ${reading.online ? "border-emerald-300 bg-emerald-100 text-emerald-950" : "border-red-300 bg-red-100 text-red-950"}`}>{reading.online ? <><Wifi className="size-3.5" aria-hidden="true" />Online</> : <><WifiOff className="size-3.5" aria-hidden="true" />Offline</>}</span>
                  <span className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 ${reading.stable ? "border-emerald-300 bg-emerald-100 text-emerald-950" : "border-amber-300 bg-amber-100 text-amber-950"}`}>{reading.stable ? <><CheckCircle2 className="size-3.5" aria-hidden="true" />Estable</> : <><AlertTriangle className="size-3.5" aria-hidden="true" />⚠ Inestable</>}</span>
                </div>
                <div className="mt-4 border-t border-slate-800 pt-3 text-xs text-slate-400"><span>Neto estimado: </span><strong className="text-slate-200">{netoEstimado}</strong></div>
                <button type="button" disabled={!canCapture} onClick={() => capture(reading)} className="mt-4 min-h-11 w-full rounded-xl bg-[#971d75] px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-white transition-colors hover:bg-[#801460] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5a5d6] focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-400">Capturar</button>
              </article>
            );
          })}
        </div>

        <aside className="rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-100">Datos provisionales</h2>
          <p className="mt-1 text-xs text-slate-500">Solo para el cálculo en memoria de esta sesión.</p>
          <div className="mt-5 space-y-4">
            {[
              ["Cantidad de jabas", cantidadJabas, setCantidadJabas, "1"],
              ["Tara unitaria (kg)", taraUnitaria, setTaraUnitaria, "0.01"],
              ["Aves por jaba", avesPorJaba, setAvesPorJaba, "1"],
              ["Aves reales", avesReales, setAvesReales, "1"],
            ].map(([label, value, setValue, step]) => (
              <label key={label as string} className="block text-xs font-semibold text-slate-400">{label as string}
                <input type="number" min="0" step={step as string} value={value as number} onChange={(event) => (setValue as (value: number) => void)(numberValue(event.target.value))} className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-[#f5a5d6] focus:ring-2 focus:ring-[#e772bb]/50" />
              </label>
            ))}
          </div>
          <dl className="mt-5 space-y-2 border-t border-slate-800 pt-4 text-xs">
            <div className="flex justify-between gap-3"><dt className="text-slate-500">Tara total</dt><dd className="font-semibold text-slate-200">{formatKg(taraTotal)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-500">Aves teóricas</dt><dd className="font-semibold text-slate-200">{avesTeoricas}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-500">Aves reales</dt><dd className="font-semibold text-slate-200">{avesReales}</dd></div>
          </dl>
        </aside>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-sm">
        <div className="flex items-center gap-2 border-b border-slate-800 px-5 py-4"><CheckCircle2 className="size-4 text-[#e772bb]" /><h2 className="text-sm font-bold text-slate-100">Capturas de esta sesión</h2><span className="text-xs text-slate-500">{captures.length}</span></div>
        {captures.length === 0 ? <div className="flex items-center gap-2 px-5 py-8 text-sm text-slate-500"><CircleAlert className="size-4" /> Aún no hay capturas. Se eliminan al recargar.</div> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-xs"><thead className="bg-slate-950 text-[10px] uppercase tracking-wider text-slate-500"><tr>{["Hora", "Balanza", "Bruto", "Tara", "Neto", "Jabas", "Aves teóricas", "Aves reales", "Fuente"].map((heading) => <th key={heading} className="px-4 py-3 font-bold">{heading}</th>)}</tr></thead><tbody className="divide-y divide-slate-800">{captures.map((entry) => <tr key={entry.id} className="text-slate-300"><td className="px-4 py-3">{new Date(entry.capturedAt).toLocaleTimeString()}</td><td className="px-4 py-3 font-bold">{entry.scaleId}</td><td className="px-4 py-3">{formatKg(entry.pesoBruto)}</td><td className="px-4 py-3">{formatKg(entry.taraTotal)}</td><td className="px-4 py-3 font-bold text-slate-100">{formatKg(entry.pesoNeto)}</td><td className="px-4 py-3">{entry.cantidadJabas}</td><td className="px-4 py-3">{entry.avesTeoricas}</td><td className="px-4 py-3">{entry.avesReales}</td><td className="px-4 py-3 text-slate-500">{entry.source}</td></tr>)}</tbody></table></div>
        )}
      </section>
      </div>}
    </section>
  );
}
