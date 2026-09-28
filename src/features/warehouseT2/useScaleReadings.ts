import { useEffect, useState } from "react";
import type { ScaleProvider } from "./scaleProvider";
import type { ScaleReading } from "./types";

export function useScaleReadings(provider: ScaleProvider): readonly ScaleReading[] {
  const [readings, setReadings] = useState<readonly ScaleReading[]>(() => provider.getSnapshot());

  useEffect(() => {
    setReadings(provider.getSnapshot());
    const unsubscribe = provider.subscribe(setReadings);
    provider.start();
    return () => {
      unsubscribe();
      provider.stop();
    };
  }, [provider]);

  return readings;
}
