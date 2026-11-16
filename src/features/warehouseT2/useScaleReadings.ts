import { useEffect, useRef, useState } from "react";
import type { ScaleProvider } from "./scaleProvider";
import type { ScaleReading } from "./types";

// The provider boundary can receive untyped external data at runtime. Never
// expose malformed readings as capturable; no unit conversion is implied.
export function isValidScaleReading(value: unknown): value is ScaleReading {
  if (!value || typeof value !== "object") return false;
  const r = value as Record<string, unknown>;
  return typeof r.scaleId === "string" && r.scaleId.trim().length > 0 &&
    typeof r.weightKg === "number" && Number.isFinite(r.weightKg) &&
    typeof r.online === "boolean" && typeof r.stable === "boolean" && r.unit === "kg" &&
    typeof r.capturedAt === "string" && Number.isFinite(Date.parse(r.capturedAt)) &&
    (r.source === "simulator" || r.source === "hardware");
}
const validReadings = (values: readonly ScaleReading[]) => values.filter(isValidScaleReading).map((reading) => ({ ...reading }));

export function useScaleReadings(provider: ScaleProvider): {
  readings: readonly ScaleReading[];
  getCurrentReadings: () => readonly ScaleReading[];
} {
  const [readings, setReadings] = useState<readonly ScaleReading[]>(() => validReadings(provider.getSnapshot()));
  const latest = useRef<{ provider: ScaleProvider; readings: readonly ScaleReading[] }>({ provider, readings });

  useEffect(() => {
    let active = true;
    const receive = (next: readonly ScaleReading[]) => {
      if (!active) return;
      const valid = validReadings(next);
      latest.current = { provider, readings: valid };
      setReadings(valid);
    };
    receive(provider.getSnapshot());
    const unsubscribe = provider.subscribe(receive);
    provider.start();
    return () => { active = false; unsubscribe(); provider.stop(); };
  }, [provider]);

  return { readings, getCurrentReadings: () => latest.current.provider === provider ? latest.current.readings : [] };
}
