import { datetimeLocalLimaToIso } from "./routeDateTime";

interface BuildDriverDestinationEtaValueParams {
  estimatedDestinationArrivalT1At: string | null;
  isModifying: boolean;
  datetimeLocalValue: string;
}

/**
 * Builds the Driver-owned destination ETA for finish_loading_and_depart.
 * A null is intentional: it either keeps T1 as effective ETA or says that
 * the Driver did not provide an ETA when no T1 exists.
 */
export function buildDriverDestinationEtaValue({
  estimatedDestinationArrivalT1At,
  isModifying,
  datetimeLocalValue,
}: BuildDriverDestinationEtaValueParams): string | null {
  if (estimatedDestinationArrivalT1At !== null && !isModifying) return null;
  if (datetimeLocalValue === "") return null;
  return datetimeLocalLimaToIso(datetimeLocalValue);
}
