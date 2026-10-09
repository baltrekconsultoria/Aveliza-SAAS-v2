import { datetimeLocalLimaToIso } from "./routeDateTime";
import type { RouteOperationalStatus } from "../../types/routesCloud";

interface BuildUpdateRouteEtaValueParams {
  routeStatus: RouteOperationalStatus;
  estimatedDestinationArrival: string;
  estimatedDestinationArrivalTouched: boolean;
}

/**
 * Preserves update_route's three ETA meanings: omitted preserves, null clears,
 * and an ISO instant updates. ETA is a scheduled-route-only T1 field.
 */
export function buildUpdateRouteEtaValue({
  routeStatus,
  estimatedDestinationArrival,
  estimatedDestinationArrivalTouched,
}: BuildUpdateRouteEtaValueParams): string | null | undefined {
  if (routeStatus !== "scheduled" || !estimatedDestinationArrivalTouched) {
    return undefined;
  }
  if (estimatedDestinationArrival === "") return null;
  return datetimeLocalLimaToIso(estimatedDestinationArrival);
}
