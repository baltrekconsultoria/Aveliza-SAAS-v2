import { normalizeDriverRouteRepositoryError } from "../routes/driverRoutesRepositorySupport";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

// The one deliberate exception: route.internal_request_reservation means
// the reservation primitive saw its own row vanish under a retried insert
// twice in a row (route_reserve_operation_request's own comment: "retries
// a vanished concurrent reservation at most once") - a transient
// server-side race, not a business rejection. Safe, and expected, to retry
// with the exact same client_operation_id (section 16).
const TRANSIENT_MESSAGES: ReadonlySet<string> = new Set(["route.internal_request_reservation"]);

// Section 14: only a genuine network/transport failure may enqueue an
// operation offline. Reuses driverRoutesRepositorySupport's own "connection"
// bucket (already detects TypeError/fetch/PGRST00x/network-pattern
// messages) rather than re-implementing that detection - a second,
// diverging classifier would be exactly the kind of parallel system the
// checkpoint asks not to build.
export function isRetriableOfflineError(error: unknown): boolean {
  const record = isRecord(error) ? error : null;
  const message = record && typeof record.message === "string" ? record.message : "";
  if (TRANSIENT_MESSAGES.has(message)) return true;
  return normalizeDriverRouteRepositoryError(error).code === "connection";
}
