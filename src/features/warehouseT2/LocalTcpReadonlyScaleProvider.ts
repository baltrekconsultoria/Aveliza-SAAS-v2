import type { ScaleListener, ScaleProvider } from "./scaleProvider";
import type { ScaleReading } from "./types";

/**
 * QA hardware only. This endpoint is the previously validated *local* read-only bridge.
 * Never talks to COM ports, Supabase or the Avicola5 Java process directly.
 */
export const LOCAL_TCP_WEIGHTS_URL = "http://127.0.0.1:18768/api/pesos";
const MAX_AGE_MS = 5_000;
const POLL_MS = 1_000;
const TIMEOUT_MS = 2_500;
const HARDWARE = [
  { balanza: 1, scaleId: "BAL-01", com: "COM5", tcp: 5003 },
  { balanza: 2, scaleId: "BAL-02", com: "COM3", tcp: 5005 },
  { balanza: 3, scaleId: "BAL-03", com: "COM13", tcp: 5013 },
] as const;

type RecordValue = Record<string, unknown>;
const record = (x: unknown): x is RecordValue => x !== null && typeof x === "object" && !Array.isArray(x);

function offline(scaleId: string, now: number): ScaleReading {
  return { scaleId, weightKg: 0, online: false, stable: false, unit: "kg", capturedAt: new Date(now).toISOString(), source: "hardware" };
}
export function offlineHardwareReadings(now = Date.now()): ScaleReading[] {
  return HARDWARE.map(({ scaleId }) => offline(scaleId, now));
}

/** Fail closed if the envelope or any identity is malformed; never infer stability. */
export function mapLocalTcpPayload(payload: unknown, now = Date.now()): ScaleReading[] {
  if (!record(payload) || payload.ok !== true ||
      payload.modo !== "REAL_SOLO_LECTURA_LABORATORIO" ||
      !Array.isArray(payload.balanzas) || payload.balanzas.length !== HARDWARE.length) {
    return offlineHardwareReadings(now);
  }
  const byId = new Map<number, RecordValue>();
  for (const item of payload.balanzas) {
    if (!record(item) || !Number.isInteger(item.balanza) ||
        byId.has(item.balanza as number)) return offlineHardwareReadings(now);
    byId.set(item.balanza as number, item);
  }
  for (const config of HARDWARE) {
    const item = byId.get(config.balanza);
    if (!item || item.com !== config.com || item.tcp !== config.tcp ||
        item.estabilidadVerificada !== false || typeof item.fresco !== "boolean" ||
        typeof item.conexion !== "string") return offlineHardwareReadings(now);
  }
  return HARDWARE.map(config => {
    const item = byId.get(config.balanza)!;
    const millis = typeof item.ultimaLectura === "string" ? Date.parse(item.ultimaLectura) : NaN;
    const age = now - millis;
    const valid = item.conexion === "conectado" && item.fresco === true &&
      item.estadoVisual === "recibiendo" && typeof item.pesoActualKg === "number" &&
      Number.isFinite(item.pesoActualKg) && item.pesoActualKg >= 0 && item.pesoActualKg <= 500 &&
      Number.isFinite(millis) && age >= -2_000 && age <= MAX_AGE_MS &&
      typeof item.edadMs === "number" && item.edadMs >= 0 && item.edadMs <= MAX_AGE_MS;
    return valid ? {
      scaleId: config.scaleId, weightKg: item.pesoActualKg as number,
      stable: false as const, online: true, unit: "kg" as const,
      capturedAt: new Date(millis).toISOString(), source: "hardware" as const,
    } : offline(config.scaleId, now);
  });
}

export class LocalTcpReadonlyScaleProvider implements ScaleProvider {
  private readings: ScaleReading[] = offlineHardwareReadings();
  private listeners = new Set<ScaleListener>();
  private active = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private controller: AbortController | null = null;
  private generation = 0;

  getSnapshot(): readonly ScaleReading[] { return this.readings.map(x => ({ ...x })); }
  subscribe(listener: ScaleListener): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  private publish(values: ScaleReading[]): void {
    this.readings = values;
    const copy = this.getSnapshot();
    this.listeners.forEach(listener => listener(copy));
  }
  start(): void {
    if (this.active) return;
    this.active = true;
    const generation = ++this.generation;
    this.publish(offlineHardwareReadings());
    void this.poll(generation);
    this.timer = setInterval(() => { void this.poll(generation); }, POLL_MS);
  }
  private async poll(generation: number): Promise<void> {
    if (!this.active || generation !== this.generation || this.controller) return;
    const controller = new AbortController();
    this.controller = controller;
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(LOCAL_TCP_WEIGHTS_URL, {
        method: "GET", cache: "no-store", credentials: "omit",
        redirect: "error", signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      if (!response.ok) throw new Error("Local connector HTTP failure");
      const json: unknown = await response.json();
      if (this.active && generation === this.generation) {
        this.publish(mapLocalTcpPayload(json));
      }
    } catch {
      if (this.active && generation === this.generation) this.publish(offlineHardwareReadings());
    } finally {
      clearTimeout(timeout);
      if (this.controller === controller) this.controller = null;
    }
  }
  stop(): void {
    this.active = false;
    ++this.generation;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.controller?.abort();
    this.controller = null;
    this.publish(offlineHardwareReadings());
  }
}
