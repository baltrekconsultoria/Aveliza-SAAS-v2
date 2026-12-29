import type { ScaleListener, ScaleProvider } from "./scaleProvider";
import type { ScaleReading } from "./types";

/** Deterministic test double: no clocks, timers, devices or external I/O. */
export class FakeScaleProvider implements ScaleProvider {
  private listeners = new Set<ScaleListener>();
  private readings: readonly ScaleReading[];
  private running = false;
  readonly events: string[] = [];
  constructor(initial: readonly ScaleReading[] = []) { this.readings = initial.map(r => ({ ...r })); }
  getSnapshot(): readonly ScaleReading[] { return this.readings.map(r => ({ ...r })); }
  subscribe(listener: ScaleListener): () => void {
    this.events.push("subscribe"); this.listeners.add(listener);
    return () => { this.events.push("unsubscribe"); this.listeners.delete(listener); };
  }
  start(): void { this.events.push("start"); this.running = true; }
  stop(): void { this.events.push("stop"); this.running = false; }
  publish(readings: readonly ScaleReading[]): void {
    this.events.push("publish");
    if (!this.running) return;
    this.readings = readings.map(r => ({ ...r }));
    for (const listener of this.listeners) listener(this.getSnapshot());
  }
}
