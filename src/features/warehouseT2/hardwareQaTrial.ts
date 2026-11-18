import type { ScaleReading } from "./types";

/**
 * A provisional, QA-only consistency observation, NEVER a metrological
 * assertion of the indicator's ST/US state. No capture business rule uses it.
 */
export const QA_MIN_SAMPLES = 6;
export const QA_MIN_OBSERVATION_MS = 4_000;
export const QA_MAX_SPREAD_KG = 0.2;
export const QA_MAX_SAMPLE_GAP_MS = 2_000;
export const QA_MAX_LAST_AGE_MS = 2_500;
const QA_ZERO_KG = 0.1;
const QA_REARM_ZERO_SAMPLES = 3;
const QA_HISTORY_LIMIT = 12;

export interface HardwareQaTrialState {
  samples: ScaleReading[];
  acknowledgedWeightKg: number | null;
  blockedUntilUnload: boolean;
  consecutiveZero: number;
  lastSeenTimestamp: string | null;
}
export interface HardwareQaTrialReceipt {
  id: string;
  scaleId: string;
  weightKg: number;
  measuredAt: string;
  testedAt: string;
  status: "ENSAYO_NO_OPERATIVO";
  checkedVisually: true;
  observedSpreadKg: number;
  sampleCount: number;
}
export const emptyHardwareQaTrialState = (): HardwareQaTrialState => ({
  samples: [], acknowledgedWeightKg: null, blockedUntilUnload: false, consecutiveZero: 0, lastSeenTimestamp: null,
});

export function isFreshTrialReading(reading: ScaleReading | undefined, now: number): reading is ScaleReading {
  if (!reading || reading.source !== "hardware" || !reading.online || reading.unit !== "kg" ||
      reading.stable !== false || !Number.isFinite(reading.weightKg) ||
      reading.weightKg < 0 || reading.weightKg > 500) return false;
  const timestamp = Date.parse(reading.capturedAt);
  const age = now - timestamp;
  return Number.isFinite(timestamp) && age >= -2_000 && age <= QA_MAX_LAST_AGE_MS;
}

/** Only accept distinct, strictly increasing timestamps. Disconnect does not rearm a load. */
export function advanceTrialState(previous: HardwareQaTrialState, reading: ScaleReading | undefined, now: number): HardwareQaTrialState {
  if (!isFreshTrialReading(reading, now)) return {
    ...previous, samples: [], acknowledgedWeightKg: null, consecutiveZero: 0,
  };
  const last = previous.samples.at(-1);
  const time = Date.parse(reading.capturedAt);
  if (previous.lastSeenTimestamp && Date.parse(previous.lastSeenTimestamp) >= time) return previous;
  if (reading.weightKg <= QA_ZERO_KG) {
    const consecutiveZero = previous.consecutiveZero + 1;
    return {
      ...previous, samples: [], acknowledgedWeightKg: null,
      blockedUntilUnload: previous.blockedUntilUnload && consecutiveZero < QA_REARM_ZERO_SAMPLES,
      consecutiveZero, lastSeenTimestamp: reading.capturedAt,
    };
  }
  const consistent = last && (time - Date.parse(last.capturedAt)) <= QA_MAX_SAMPLE_GAP_MS &&
    Math.abs(last.weightKg - reading.weightKg) <= QA_MAX_SPREAD_KG;
  const samples = consistent
    ? [...previous.samples, reading].slice(-QA_HISTORY_LIMIT)
    : [reading];
  // A manual check is invalidated when the load changes outside the QA tolerance.
  const acknowledgedWeightKg = previous.acknowledgedWeightKg !== null &&
    Math.abs(reading.weightKg - previous.acknowledgedWeightKg) <= QA_MAX_SPREAD_KG
    ? previous.acknowledgedWeightKg : null;
  return { ...previous, samples, acknowledgedWeightKg, consecutiveZero: 0, lastSeenTimestamp: reading.capturedAt };
}

export type TrialObservation =
  | { ready: false; reason: "offline" | "sin_peso" | "muestras_insuficientes" | "variacion" | "ya_ensayado"; count: number }
  | { ready: true; count: number; spreadKg: number; elapsedMs: number };

export function checkTrialObservation(state: HardwareQaTrialState, reading: ScaleReading | undefined, now: number): TrialObservation {
  if (!isFreshTrialReading(reading, now)) return { ready: false, reason: "offline", count: state.samples.length };
  if (reading.weightKg <= QA_ZERO_KG) return { ready: false, reason: "sin_peso", count: state.samples.length };
  if (state.blockedUntilUnload) return { ready: false, reason: "ya_ensayado", count: state.samples.length };
  const samples = state.samples;
  if (samples.length < QA_MIN_SAMPLES) return { ready: false, reason: "muestras_insuficientes", count: samples.length };
  const elapsedMs = Date.parse(samples.at(-1)!.capturedAt) - Date.parse(samples[0].capturedAt);
  if (elapsedMs < QA_MIN_OBSERVATION_MS) return { ready: false, reason: "muestras_insuficientes", count: samples.length };
  const weights = samples.map(s => s.weightKg);
  const spreadKg = Math.max(...weights) - Math.min(...weights);
  if (spreadKg > QA_MAX_SPREAD_KG + 1e-9) return { ready: false, reason: "variacion", count: samples.length };
  const last = samples.at(-1)!;
  if (last.scaleId !== reading.scaleId || last.capturedAt !== reading.capturedAt ||
      last.weightKg !== reading.weightKg) return { ready: false, reason: "muestras_insuficientes", count: samples.length };
  return { ready: true, count: samples.length, spreadKg, elapsedMs };
}

export function acknowledgeTrialState(state: HardwareQaTrialState, reading: ScaleReading | undefined, now: number): HardwareQaTrialState {
  if (!checkTrialObservation(state, reading, now).ready || !reading) return state;
  return { ...state, acknowledgedWeightKg: reading.weightKg };
}

export type TrialAttempt = { ok: true; receipt: HardwareQaTrialReceipt; next: HardwareQaTrialState } |
  { ok: false; error: string };

export function attemptHardwareQaTrial(
  state: HardwareQaTrialState,
  visible: ScaleReading | undefined,
  current: ScaleReading | undefined,
  now: number,
): TrialAttempt {
  const observation = checkTrialObservation(state, visible, now);
  if (!observation.ready) return { ok: false, error: "Lectura no elegible para ensayo QA." };
  if (!visible || !current || !isFreshTrialReading(current, now) ||
      visible.scaleId !== current.scaleId || visible.capturedAt !== current.capturedAt ||
      visible.weightKg !== current.weightKg || current.source !== "hardware") {
    return { ok: false, error: "El peso cambió o la lectura dejó de estar disponible." };
  }
  if (state.acknowledgedWeightKg === null ||
      Math.abs(current.weightKg - state.acknowledgedWeightKg) > QA_MAX_SPREAD_KG) {
    return { ok: false, error: "Falta confirmación visual actual del operador." };
  }
  return {
    ok: true,
    receipt: {
      id: `${visible.scaleId}-${visible.capturedAt}-${now}`,
      scaleId: visible.scaleId,
      weightKg: visible.weightKg,
      measuredAt: visible.capturedAt,
      testedAt: new Date(now).toISOString(),
      status: "ENSAYO_NO_OPERATIVO",
      checkedVisually: true,
      observedSpreadKg: observation.spreadKg,
      sampleCount: observation.count,
    },
    next: { ...state, acknowledgedWeightKg: null, blockedUntilUnload: true, consecutiveZero: 0 },
  };
}
