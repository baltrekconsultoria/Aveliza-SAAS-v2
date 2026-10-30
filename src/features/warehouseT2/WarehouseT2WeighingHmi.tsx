import { AlertTriangle, CircleAlert, Scale, WifiOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ScaleReading, WarehouseT2PreviewCapture, WarehouseT2ReceptionContext, WarehouseT2ReceptionContextOption } from "./types";
import { canCaptureWeight, summarizeWarehouseT2QaSession } from "./weighingCalculations";

type Props = { readings: readonly ScaleReading[]; captures: WarehouseT2PreviewCapture[]; cantidadJabas: number; taraUnitaria: number; avesPorJaba: number; avesReales: number; taraTotal: number; avesTeoricas: number; onCantidadJabas(value: string): void; onTaraUnitaria(value: string): void; onAvesPorJaba(value: string): void; onAvesReales(value: string): void; onCapture(reading: ScaleReading): void; contextOptions: WarehouseT2ReceptionContextOption[]; selectedContextId: string; onSelectContext(value: string): void; receptionContext: WarehouseT2ReceptionContext | null; contextsStatus: "loading" | "success" | "error"; contextStatus: "idle" | "loading" | "success" | "error"; contextError: string | null; };

const prototypeLists = Array.from({ length: 7 }, (_, index) => index + 1);
const keypadKeys = ["1", "2", "3", "4", "5", "6", "7", "0", "10", "11", "12", "+"];
const quickReferenceKeys = ["M7", "M8", "M6", "H9", "H8", "H6", "R10", "D6", "H10"];
const selectionReferenceKeys = ["M", "JC", "JR", "C", "JA", "CI", "JM", "+"];
const formatKg = (value: number) => `${value.toFixed(2)} kg`;

function NumberField({ label, value, step, onChange }: { label: string; value: number; step: string; onChange(value: string): void }) {
  return <label className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}<input aria-label={label} type="number" min="0" step={step} value={value} onChange={(event) => onChange(event.target.value)} className="mt-1 min-h-11 w-full rounded-sm border border-slate-600 bg-slate-950 px-2 text-sm font-semibold text-slate-100 outline-none focus:border-primary focus:ring-2 focus:ring-primary/30" /></label>;
}

function DisabledReferenceButton({ label, compact = false }: { label: string; compact?: boolean; key?: string }) {
  return <button type="button" disabled title="No disponible en este prototipo" className={`${compact ? "min-h-10" : "min-h-11"} rounded-sm border border-slate-600 bg-slate-900 px-2 text-[10px] font-extrabold text-slate-500 disabled:cursor-not-allowed disabled:opacity-90`}>{label}</button>;
}

export function WarehouseT2WeighingHmi(props: Props) {
  const [isCaptureTrayOpen, setIsCaptureTrayOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const summary = summarizeWarehouseT2QaSession(props.captures);

  useEffect(() => {
    if (!isCaptureTrayOpen) return;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setIsCaptureTrayOpen(false); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCaptureTrayOpen]);

  useEffect(() => { if (!isCaptureTrayOpen) triggerRef.current?.focus(); }, [isCaptureTrayOpen]);

  return <div className="relative min-h-[680px] overflow-auto overscroll-contain [scrollbar-gutter:stable] rounded-xl border border-slate-700 bg-[#e7e7e7] p-2 text-slate-200 shadow-sm lg:h-[calc(100dvh-14.5rem)] lg:min-h-0">
    <div className="flex min-h-[760px] min-w-[1180px] flex-col gap-2 lg:h-full">
      <div className="grid shrink-0 grid-cols-[112px_minmax(430px,1.75fr)_214px_250px] gap-2">
        <section aria-label="Teclado numérico de referencia" className="rounded-sm border border-slate-600 bg-slate-850 p-1.5">
          <h2 className="sr-only">Teclado numérico de referencia</h2>
          <div className="grid grid-cols-2 gap-1">{keypadKeys.map((key) => <DisabledReferenceButton key={key} label={key} compact />)}</div>
          <p className="mt-1.5 text-center text-[8px] font-bold uppercase tracking-wide text-slate-500">Sólo visual QA</p>
        </section>

        <section aria-label="Balanzas y datos rápidos" className="rounded-sm border border-slate-600 bg-slate-850 p-2">
          <div className="grid grid-cols-3 gap-2">{props.readings.map((reading) => {
            const canCapture = canCaptureWeight({ reading, crateCount: props.cantidadJabas, tarePerCrateKg: props.taraUnitaria, birdsPerCrate: props.avesPorJaba, actualBirds: props.avesReales });
            const anomaly = !reading.online || !reading.stable;
            return <article key={reading.scaleId} className={`rounded-sm border bg-slate-900 p-2 ${anomaly ? "border-amber-500" : "border-slate-600"}`}>
              <div className="flex items-center justify-between gap-1"><span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{reading.scaleId}</span>{!reading.online ? <WifiOff className="size-3.5 text-red-500" aria-label="Offline" /> : !reading.stable ? <AlertTriangle className="size-3.5 text-amber-600" aria-label="Inestable" /> : <Scale className="size-3.5 text-slate-400" aria-label="Lectura disponible" />}</div>
              <p className="mt-2 rounded-sm border border-slate-600 bg-slate-950 px-2 py-2 text-right font-mono text-2xl font-bold leading-none text-slate-100">{reading.weightKg.toFixed(1)}</p>
              <p className="mt-1 text-[10px] text-slate-500">kg · {new Date(reading.capturedAt).toLocaleTimeString()}</p>
              {anomaly ? <p className={`mt-1 flex items-center gap-1 text-[10px] font-bold ${!reading.online ? "text-red-500" : "text-amber-700"}`}>{!reading.online ? <><WifiOff className="size-3" /> OFFLINE</> : <><AlertTriangle className="size-3" /> INESTABLE</>}</p> : <p className="mt-1 text-[10px] font-semibold text-emerald-500">LECTURA ESTABLE</p>}
              <button type="button" disabled={!canCapture} onClick={() => props.onCapture(reading)} className="mt-2 min-h-11 w-full rounded-sm border border-slate-600 bg-slate-200 px-2 text-[11px] font-extrabold uppercase text-slate-950 outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-slate-850 disabled:cursor-not-allowed disabled:border-slate-700 disabled:bg-slate-800 disabled:text-slate-500">Capturar</button>
            </article>;
          })}</div>
          <div className="mt-2 rounded-sm border border-slate-600 bg-slate-900 p-2">
            <div className="flex items-center justify-between"><h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-300">Cantidad · tipo · peso · unidad</h2><span className="text-[10px] font-bold text-slate-500">QA EFÍMERO</span></div>
            <div className="mt-2 grid grid-cols-4 gap-1.5"><NumberField label="Jabas" value={props.cantidadJabas} step="1" onChange={props.onCantidadJabas} /><NumberField label="Tara kg" value={props.taraUnitaria} step="0.01" onChange={props.onTaraUnitaria} /><NumberField label="Aves/jaba" value={props.avesPorJaba} step="1" onChange={props.onAvesPorJaba} /><NumberField label="Aves reales" value={props.avesReales} step="1" onChange={props.onAvesReales} /></div>
            <dl className="mt-2 grid grid-cols-2 gap-1 border-t border-slate-700 pt-2 text-[10px]"><div><dt className="text-slate-500">Tara total</dt><dd className="font-bold text-slate-100">{formatKg(props.taraTotal)}</dd></div><div><dt className="text-slate-500">Aves teóricas</dt><dd className="font-bold text-slate-100">{props.avesTeoricas}</dd></div></dl>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-1" aria-label="Selecciones rápidas de referencia">{selectionReferenceKeys.map((key) => <DisabledReferenceButton key={key} label={key} compact />)}</div>
        </section>

        <section aria-label="Comandos de referencia" className="rounded-sm border border-slate-600 bg-slate-850 p-2">
          <h2 className="text-[10px] font-bold uppercase tracking-wider text-slate-300">Comandos rápidos</h2>
          <div className="mt-2 grid grid-cols-3 gap-1">{quickReferenceKeys.map((key) => <DisabledReferenceButton key={key} label={key} compact />)}</div>
          <div className="mt-2"><DisabledReferenceButton label="Ingresar unidades" /></div>
          <p className="mt-2 text-[9px] leading-tight text-slate-500">Rótulos de referencia; sin atajos ni acciones de negocio.</p>
        </section>

        <section aria-label="Proveedores módulos y contexto QA" className="rounded-sm border border-slate-600 bg-slate-850 p-2">
          <div className="flex border-b border-slate-600"><span className="px-2 py-1 text-[10px] font-extrabold text-slate-200">PROVEEDORES</span><span className="border-l border-slate-600 px-2 py-1 text-[10px] font-bold text-slate-500">MÓDULOS</span></div>
          <div className="mt-2 min-h-10 rounded-sm border border-dashed border-slate-600 bg-slate-900 px-2 py-1.5 text-[9px] text-slate-500">Datos de proveedor/módulo pendientes de contrato.</div>
          <label className="mt-2 block text-[10px] font-bold uppercase text-slate-500">Contexto T1 · solo lectura<select aria-label="Contexto T1 solo lectura" value={props.selectedContextId} disabled={props.contextsStatus !== "success"} onChange={(event) => props.onSelectContext(event.target.value)} className="mt-1 min-h-10 w-full rounded-sm border border-slate-600 bg-slate-950 px-1.5 text-[10px] text-slate-200 outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"><option value="">{props.contextsStatus === "loading" ? "Cargando…" : "Sin selección"}</option>{props.contextOptions.map((option) => <option key={option.id} value={option.id}>{option.code} · {option.supplierName}</option>)}</select></label>
          <p className={`mt-1 text-[10px] leading-tight ${props.contextError ? "text-red-500" : "text-slate-500"}`}>{props.contextError ?? (props.contextStatus === "loading" ? "Cargando contexto…" : props.receptionContext ? `${props.receptionContext.purchaseOrder.code} · ${props.receptionContext.supplier.name}` : "No altera las capturas.")}</p>
        </section>
      </div>

      <section className="flex shrink-0 items-center justify-between gap-2 rounded-sm border border-slate-600 bg-slate-850 px-3 py-1.5" aria-label="Resumen descriptivo de sesión QA"><dl className="grid grid-cols-3 gap-5 text-[10px]"><div><dt className="text-slate-500">Capturas QA</dt><dd className="font-bold text-slate-100">{summary.captureCount}</dd></div><div><dt className="text-slate-500">Peso neto acumulado</dt><dd className="font-bold text-slate-100">{formatKg(summary.netWeightKg)}</dd></div><div><dt className="text-slate-500">Jabas capturadas</dt><dd className="font-bold text-slate-100">{summary.crateCount}</dd></div></dl><button ref={triggerRef} type="button" onClick={() => setIsCaptureTrayOpen(true)} className="min-h-10 rounded-sm border border-slate-600 bg-slate-200 px-3 text-[10px] font-extrabold text-slate-950 outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-slate-850">Revisar capturas QA ({summary.captureCount})</button></section>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_126px] gap-2">
        <section aria-label="Siete listas operativas pendientes" className="grid min-h-0 grid-cols-7 gap-1.5">{prototypeLists.map((number) => {
          const highlight = number === 5 ? "border-cyan-500 bg-cyan-50" : number === 6 ? "border-amber-500" : "border-slate-600";
          return <article key={number} className={`flex min-h-0 flex-col overflow-hidden rounded-sm border bg-slate-900 ${highlight}`}>
            <header className={`border-b px-1.5 py-1.5 ${number === 5 ? "border-cyan-500 bg-cyan-100" : number === 6 ? "border-amber-500 bg-amber-100" : "border-slate-600 bg-slate-800"}`}><button type="button" disabled title="Acción pendiente de contrato funcional" className="min-h-9 w-full text-left text-[10px] font-extrabold uppercase tracking-tight text-slate-200 disabled:cursor-not-allowed">Agregar a lista {number}</button><p className="text-[9px] uppercase text-slate-500">Pendiente de validación</p></header>
            <div className="flex min-h-0 flex-1 flex-col p-1.5"><div className="h-5 shrink-0 border border-slate-700 bg-slate-950" /><p className="mt-2 flex flex-1 items-center justify-center text-center text-[10px] leading-tight text-slate-500">Sin columnas ni registros QA.</p></div>
            <footer className="border-t border-slate-700 px-1.5 py-1 text-[9px] text-slate-500">Totales: pendientes</footer>
          </article>;
        })}</section>
        <aside className="flex min-h-0 flex-col gap-2 rounded-sm border border-slate-600 bg-slate-850 p-2" aria-label="Acciones laterales"><h2 className="text-center text-[10px] font-bold uppercase tracking-wider text-slate-400">Acciones</h2>{["Clientes", "Grabar registro", "Consulta registros", "Quitar pesada", "Estándar ave"].map((label) => <DisabledReferenceButton key={label} label={label} />)}<DisabledReferenceButton label="Cerrar" /><div className="mt-auto border-t border-slate-700 pt-2 text-center text-[9px] leading-tight text-slate-500"><CircleAlert className="mx-auto mb-1 size-3" />Sin persistencia, stock ni ledger.</div></aside>
      </div>
    </div>

    {isCaptureTrayOpen && <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/80 p-4" role="presentation"><section role="dialog" aria-modal="true" aria-labelledby="warehouse-t2-capture-tray-title" className="flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-slate-500 bg-slate-900 shadow-xl"><header className="flex items-center justify-between gap-3 border-b border-slate-700 px-4 py-3"><div><h2 id="warehouse-t2-capture-tray-title" className="text-sm font-bold text-slate-100">Capturas de sesión QA — sin asignación operativa</h2><p className="text-[10px] text-slate-400">Consulta en memoria. Cerrar con Escape.</p></div><button ref={closeRef} type="button" onClick={() => setIsCaptureTrayOpen(false)} className="min-h-10 rounded border border-slate-500 px-3 text-xs font-bold text-slate-100 outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-primary">Cerrar</button></header><div className="min-h-0 overflow-y-auto p-4"><dl className="mb-3 grid grid-cols-5 gap-2 rounded border border-slate-700 bg-slate-950 p-2 text-[10px]"><div><dt className="text-slate-500">Capturas</dt><dd className="font-bold">{summary.captureCount}</dd></div><div><dt className="text-slate-500">Bruto</dt><dd className="font-bold">{formatKg(summary.grossWeightKg)}</dd></div><div><dt className="text-slate-500">Tara total</dt><dd className="font-bold">{formatKg(summary.totalTareKg)}</dd></div><div><dt className="text-slate-500">Neto</dt><dd className="font-bold">{formatKg(summary.netWeightKg)}</dd></div><div><dt className="text-slate-500">Jabas</dt><dd className="font-bold">{summary.crateCount}</dd></div></dl>{props.captures.length === 0 ? <p className="rounded border border-dashed border-slate-700 p-4 text-center text-sm text-slate-400">Aún no hay capturas QA en esta sesión.</p> : <div className="space-y-2">{props.captures.map((capture) => <article key={capture.id} className="rounded border border-slate-700 bg-slate-950 p-3 text-xs"><div className="flex items-center justify-between gap-2"><strong className="font-mono text-slate-100">{capture.id.slice(0, 8)}</strong><span className="text-slate-400">{capture.scaleId} · {new Date(capture.capturedAt).toLocaleTimeString()}</span></div><dl className="mt-2 grid grid-cols-6 gap-2"><div><dt className="text-slate-500">Bruto</dt><dd>{formatKg(capture.pesoBruto)}</dd></div><div><dt className="text-slate-500">Tara total</dt><dd>{formatKg(capture.taraTotal)}</dd></div><div><dt className="text-slate-500">Neto</dt><dd>{formatKg(capture.pesoNeto)}</dd></div><div><dt className="text-slate-500">Jabas</dt><dd>{capture.cantidadJabas}</dd></div><div><dt className="text-slate-500">Aves reales</dt><dd>{capture.avesReales}</dd></div><div><dt className="text-slate-500">Origen</dt><dd>{capture.source}</dd></div></dl></article>)}</div>}</div></section></div>}
  </div>;
}
