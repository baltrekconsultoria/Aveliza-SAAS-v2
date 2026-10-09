import { formatRouteDateTimeLima } from "./routeDateTime";

export type RouteEtaSource = "none" | "t1" | "driver_override" | "driver";

export interface RouteEtaDisplay {
  effective: string;
  t1: string;
  driver: string;
  source: RouteEtaSource;
  sourceLabel: string | null;
}

/**
 * Presents the ETA values returned by the backend. The effective value is
 * deliberately not derived here: the backend defines driver ETA ?? T1 ETA.
 */
export function buildRouteEtaDisplay({
  effectiveAt,
  t1At,
  driverAt,
}: {
  effectiveAt: string | null;
  t1At: string | null;
  driverAt: string | null;
}): RouteEtaDisplay {
  const source: RouteEtaSource = driverAt
    ? t1At
      ? "driver_override"
      : "driver"
    : t1At
      ? "t1"
      : "none";

  const sourceLabel =
    source === "t1"
      ? "Programada por T1"
      : source === "driver_override"
        ? "Modificada por chofer"
        : source === "driver"
          ? "Informada por chofer"
          : null;

  return {
    effective: formatRouteDateTimeLima(effectiveAt),
    t1: formatRouteDateTimeLima(t1At),
    driver: formatRouteDateTimeLima(driverAt),
    source,
    sourceLabel,
  };
}
