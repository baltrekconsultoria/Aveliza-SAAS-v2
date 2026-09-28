import type { ScaleReading } from "./types";

export type ScaleListener = (readings: readonly ScaleReading[]) => void;

/**
 * Boundary between the HMI and a source of scale readings. A future hardware
 * bridge can implement this contract without changing the HMI.
 */
export interface ScaleProvider {
  getSnapshot(): readonly ScaleReading[];
  subscribe(listener: ScaleListener): () => void;
  start(): void;
  stop(): void;
}
