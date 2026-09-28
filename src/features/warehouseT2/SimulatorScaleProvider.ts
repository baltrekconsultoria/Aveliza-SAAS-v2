import type { ScaleProvider, ScaleListener } from "./scaleProvider";
import type { ScaleReading } from "./types";

type SimulatedScaleState = Pick<ScaleReading, "scaleId" | "weightKg" | "stable" | "online">;

const SIMULATION_SEQUENCE: readonly (readonly SimulatedScaleState[])[] = [
  [
    { scaleId: "BAL-01", weightKg: 24.8, stable: true, online: true },
    { scaleId: "BAL-02", weightKg: 26.9, stable: false, online: true },
    { scaleId: "BAL-03", weightKg: 0, stable: true, online: false },
  ],
  [
    { scaleId: "BAL-01", weightKg: 25.1, stable: false, online: true },
    { scaleId: "BAL-02", weightKg: 26.9, stable: true, online: true },
    { scaleId: "BAL-03", weightKg: 18.4, stable: false, online: true },
  ],
  [
    { scaleId: "BAL-01", weightKg: 25.1, stable: true, online: true },
    { scaleId: "BAL-02", weightKg: 0, stable: true, online: false },
    { scaleId: "BAL-03", weightKg: 18.7, stable: true, online: true },
  ],
] as const;

function readingFrom(state: SimulatedScaleState): ScaleReading {
  return {
    ...state,
    unit: "kg",
    capturedAt: new Date().toISOString(),
    source: "simulator",
  };
}

/** Deterministic in-memory provider intended only for the Warehouse T2 preview. */
export class SimulatorScaleProvider implements ScaleProvider {
  private cursor = 0;
  private readings: ScaleReading[] = SIMULATION_SEQUENCE[0].map(readingFrom);
  private listeners = new Set<ScaleListener>();
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly intervalMs = 3000) {}

  getSnapshot(): readonly ScaleReading[] {
    return this.readings.map((reading) => ({ ...reading }));
  }

  subscribe(listener: ScaleListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  start(): void {
    if (this.timer !== null || this.intervalMs <= 0) return;
    this.timer = setInterval(() => this.step(), this.intervalMs);
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** Advances one predefined state; exposed for deterministic QA without waiting. */
  step(): void {
    this.cursor = (this.cursor + 1) % SIMULATION_SEQUENCE.length;
    this.readings = SIMULATION_SEQUENCE[this.cursor].map(readingFrom);
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }
}
