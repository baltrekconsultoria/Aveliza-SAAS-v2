import { useEffect, useRef, useState } from "react";
import type { ScaleReading } from "./types";
import {
  acknowledgeTrialState, advanceTrialState, attemptHardwareQaTrial,
  checkTrialObservation, emptyHardwareQaTrialState, QA_MIN_SAMPLES,
  type HardwareQaTrialReceipt, type HardwareQaTrialState,
} from "./hardwareQaTrial";

const IDS = ["BAL-01", "BAL-02", "BAL-03"] as const;
type TrialStates = Record<string, HardwareQaTrialState>;
const initialStates = (): TrialStates => Object.fromEntries(IDS.map(id => [id, emptyHardwareQaTrialState()]));
const reasonLabel: Record<string, string> = {
  offline: "Sin lectura actual",
  sin_peso: "Coloque una carga para el ensayo",
  muestras_insuficientes: "Observando variación temporal (mín. 6 lecturas y 4 s)",
  variacion: "Variación superior al margen provisional",
  ya_ensayado: "Ya ensayado: retire la carga hasta cero para rearmar",
};

type Props = {
  readings: readonly ScaleReading[];
  getCurrentReadings: () => readonly ScaleReading[];
};

/**
 * The production Capturar path stays disabled. These ephemeral QA receipts
 * are for UI verification only and are never passed to tickets or operations.
 */
export function HardwareQaDryRunPanel({ readings, getCurrentReadings }: Props) {
  const [states, setStates] = useState<TrialStates>(initialStates);
  const statesRef = useRef<TrialStates>(states);
  const [receipts, setReceipts] = useState<HardwareQaTrialReceipt[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const next = { ...statesRef.current };
    let changed = false;
    const now = Date.now();
    for (const id of IDS) {
      const before = next[id];
      const after = advanceTrialState(before, readings.find(r => r.scaleId === id), now);
      if (after !== before) { next[id] = after; changed = true; }
    }
    if (changed) { statesRef.current = next; setStates(next); }
  }, [readings]);

  const update = (id: string, value: HardwareQaTrialState) => {
    const next = { ...statesRef.current, [id]: value };
    statesRef.current = next;
    setStates(next);
  };

  const runTrial = (id: string, visible: ScaleReading | undefined) => {
    const current = getCurrentReadings().find(r => r.scaleId === id);
    const result = attemptHardwareQaTrial(statesRef.current[id], visible, current, Date.now());
    if (result.ok === false) { setNotice(result.error); return; }
    update(id, result.next); // synchronous lock before the next click
    setReceipts(previous => [result.receipt, ...previous].slice(0, 15));
    setNotice(`ENSAYO QA ${id}: ${result.receipt.weightKg.toFixed(1)} kg. NO es una pesada registrada.`);
  };

  return <section aria-label="Ensayo QA supervisado de balanzas" className="mt-2 rounded-sm border border-cyan-700 bg-slate-900 p-2 text-slate-100">
    <h2 className="text-xs font-extrabold uppercase tracking-wide text-cyan-200">F2-HW-02 · Ensayo de captura QA (NO OPERATIVO)</h2>
    <p className="mt-1 text-[11px] text-slate-200">La variación acotada NO certifica estabilidad metrológica ni estado ST. Se requiere confirmación visual del indicador. No modifica capturas, tickets, pedidos ni registros; los ensayos existen únicamente mientras esta vista está abierta.</p>
    <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-3">
      {IDS.map(id => {
        const visible = readings.find(r => r.scaleId === id);
        const state = states[id];
        const observation = checkTrialObservation(state, visible, Date.now());
        const manual = observation.ready && state.acknowledgedWeightKg !== null &&
          !!visible && Math.abs(visible.weightKg - state.acknowledgedWeightKg) <= 0.2;
        return <section key={id} className="rounded-sm border border-slate-600 bg-slate-800 p-2" aria-label={`Ensayo ${id}`}>
          <p className="text-xs font-extrabold text-white">{id}</p>
          <p className="mt-1 text-[11px] text-slate-200">{observation.ready
            ? `Variación acotada ${observation.spreadKg.toFixed(2)} kg en ${observation.count} lecturas (${(observation.elapsedMs / 1000).toFixed(1)} s)`
            : `${reasonLabel[observation.ready === false ? observation.reason : "muestras_insuficientes"]} · ${observation.count}/${QA_MIN_SAMPLES} lecturas`}</p>
          <p className="mt-1 text-[10px] font-semibold text-amber-300">ESTABILIDAD FÍSICA NO CERTIFICADA</p>
          <label className="mt-2 flex min-h-10 items-start gap-2 text-[11px]">
            <input type="checkbox" className="mt-1" aria-label={`Verifiqué visualmente ${id}`} checked={Boolean(manual)}
              disabled={!observation.ready} onChange={e => {
                if (!visible || !e.target.checked) {
                  update(id, { ...state, acknowledgedWeightKg: null });
                } else {
                  update(id, acknowledgeTrialState(state, visible, Date.now()));
                }
              }} />
            <span>Verifiqué visualmente que el indicador físico está detenido para este ensayo.</span>
          </label>
          <button type="button" className="mt-2 min-h-10 w-full rounded border border-cyan-400 bg-cyan-900 px-2 text-xs font-bold text-white enabled:hover:bg-cyan-800 disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!observation.ready || !manual || state.blockedUntilUnload}
            onClick={() => runTrial(id, visible)}>Ensayar captura (no guarda)</button>
        </section>;
      })}
    </div>
    {notice && <p role="status" className="mt-2 rounded bg-slate-800 p-2 text-xs text-cyan-100">{notice}</p>}
    <div className="mt-2">
      <h3 className="text-[11px] font-bold text-cyan-100">Ensayos temporales: {receipts.length}</h3>
      {receipts.length > 0 && <ul className="mt-1 max-h-28 list-disc overflow-y-auto pl-5 text-[11px]">
        {receipts.map(receipt => <li key={receipt.id}>{receipt.scaleId} · {receipt.weightKg.toFixed(1)} kg · {new Date(receipt.testedAt).toLocaleTimeString()} · ENSAYO NO OPERATIVO</li>)}
      </ul>}
    </div>
  </section>;
}
