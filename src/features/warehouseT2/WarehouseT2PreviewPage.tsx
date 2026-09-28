import { useMemo, useRef, useState } from "react";
import { Activity, CheckCircle2, CircleAlert, Scale, Wifi, WifiOff } from "lucide-react";
import { SimulatorScaleProvider } from "./SimulatorScaleProvider";
import type { ScaleReading, WarehouseT2PreviewCapture } from "./types";
import { useScaleReadings } from "./useScaleReadings";
import {
  calculateNetWeight,
  calculateTheoreticalBirds,
  calculateTotalTare,
  canCaptureWeight,
} from "./weighingCalculations";

function numberValue(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatKg(value: number): string {
  return `${value.toFixed(2)} kg`;
}

export function WarehouseT2PreviewPage() {
  const provider = useMemo(() => new SimulatorScaleProvider(), []);
  const readings = useScaleReadings(provider);
  const [cantidadJabas, setCantidadJabas] = useState(1);
  const [taraUnitaria, setTaraUnitaria] = useState(2.1);
  const [avesPorJaba, setAvesPorJaba] = useState(10);
  const [avesReales, setAvesReales] = useState(10);
  const [captures, setCaptures] = useState<WarehouseT2PreviewCapture[]>([]);
  const captureSequence = useRef(0);

  const taraTotal = calculateTotalTare({ crateCount: cantidadJabas, tarePerCrateKg: taraUnitaria });
  const avesTeoricas = calculateTheoreticalBirds({ crateCount: cantidadJabas, birdsPerCrate: avesPorJaba });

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
    <section className="space-y-6 animate-fadeIn">
      <header className="rounded-2xl border border-amber-500/30 bg-gradient-to-r from-slate-900 to-slate-850 p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="flex gap-3">
            <div className="grid size-11 place-items-center rounded-xl bg-[#971d75]/20 text-[#e772bb]"><Scale className="size-6" /></div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-slate-100">Almacén / Pesadas T2</h1>
                <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold tracking-wider text-amber-300">PREVIEW · SIMULADOR</span>
              </div>
              <p className="mt-1 text-sm text-slate-400">Lecturas en memoria desde ScaleProvider. Sin persistencia, hardware ni integración operativa.</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400"><Activity className="size-4 text-[#e772bb]" /> Ciclo determinista activo</span>
        </div>
      </header>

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
                  {reading.online ? <Wifi className="size-5 text-emerald-400" aria-label="Online" /> : <WifiOff className="size-5 text-red-400" aria-label="Offline" />}
                </div>
                <p className="mt-7 font-mono text-4xl font-bold tracking-tight text-slate-100">{formatKg(reading.weightKg)}</p>
                <p className="mt-1 text-xs text-slate-500">Actualizado {new Date(reading.capturedAt).toLocaleTimeString()}</p>
                <div className="mt-5 grid grid-cols-2 gap-2 text-[11px] font-bold">
                  <span className={`rounded-lg border px-2.5 py-2 ${reading.online ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-red-500/30 bg-red-500/10 text-red-300"}`}>{reading.online ? "Online" : "Offline"}</span>
                  <span className={`rounded-lg border px-2.5 py-2 ${reading.stable ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-amber-500/30 bg-amber-500/10 text-amber-300"}`}>{reading.stable ? "Estable" : "Inestable"}</span>
                </div>
                <div className="mt-4 border-t border-slate-800 pt-3 text-xs text-slate-400"><span>Neto estimado: </span><strong className="text-slate-200">{netoEstimado}</strong></div>
                <button type="button" disabled={!canCapture} onClick={() => capture(reading)} className="mt-4 w-full rounded-xl bg-[#971d75] px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-white transition-colors hover:bg-[#801460] disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500">Capturar</button>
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
                <input type="number" min="0" step={step as string} value={value as number} onChange={(event) => (setValue as (value: number) => void)(numberValue(event.target.value))} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-[#e772bb]" />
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
    </section>
  );
}
