import type { ScaleProvider, ScaleListener } from "./scaleProvider";
import type { ScaleReading } from "./types";

type SimulatedScaleState = Pick<ScaleReading, "scaleId" | "weightKg" | "stable" | "online">;

const SIMULATION_SEQUENCE: readonly (readonly SimulatedScaleState[])[] = [
  [
    { scaleId: "BAL-01", weightKg: 96.8, stable: true, online: true },
    { scaleId: "BAL-02", weightKg: 26.9, stable: false, online: true },
    { scaleId: "BAL-03", weightKg: 0, stable: true, online: false },
  ],
  [
    { scaleId: "BAL-01", weightKg: 25.1, stable: false, online: true },
    { scaleId: "BAL-02", weightKg: 92.9, stable: true, online: true },
    { scaleId: "BAL-03", weightKg: 18.4, stable: false, online: true },
  ],
  [
    { scaleId: "BAL-01", weightKg: 89.5, stable: true, online: true },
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
  private readings: ScaleReading[] = SIMULATION_SEQUENCE[0].map(readingFrom);
  private sceneIndex = 0;
  private listeners = new Set<ScaleListener>();

  getSnapshot(): readonly ScaleReading[] {
    return this.readings.map((reading) => ({ ...reading }));
  }

  subscribe(listener: ScaleListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  start(): void {
    // Deliberately inert: simulated readings advance only after a valid capture.
  }

  stop(): void {
    // Kept for the provider lifecycle contract; there is no autonomous process.
  }

  /** Advances one complete deterministic scene after, and only after, an accepted capture. */
  advanceAfterAcceptedCapture(): void {
    this.sceneIndex = (this.sceneIndex + 1) % SIMULATION_SEQUENCE.length;
    this.readings = SIMULATION_SEQUENCE[this.sceneIndex].map(readingFrom);
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }
}
