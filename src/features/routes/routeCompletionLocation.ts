import type { RouteDetailEvent } from "../../types/routesCloud";

export interface RouteCompletionLocation {
  latitude: number;
  longitude: number;
  accuracyM: number;
  capturedAt: string;
  source: "device_geolocation";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Route event payloads are historical/audit data. A malformed location must
// never prevent the rest of a Route detail from rendering.
export function parseRouteCompletionLocation(value: unknown): RouteCompletionLocation | null {
  if (!isRecord(value)) return null;

  const { latitude, longitude, accuracy_m: accuracyM, captured_at: capturedAt, source } = value;
  if (
    typeof latitude !== "number" ||
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    typeof longitude !== "number" ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180 ||
    typeof accuracyM !== "number" ||
    !Number.isFinite(accuracyM) ||
    accuracyM < 0 ||
    typeof capturedAt !== "string" ||
    Number.isNaN(new Date(capturedAt).getTime()) ||
    source !== "device_geolocation"
  ) {
    return null;
  }

  return {
    latitude,
    longitude,
    accuracyM,
    capturedAt,
    source,
  };
}

// route_detail orders events by occurred_at DESC, id DESC. Iterate in that
// order so, if historical data contains multiple completion events, the first
// valid location deterministically belongs to the most recent one.
export function getRouteCompletionLocation(
  events: readonly RouteDetailEvent[],
): RouteCompletionLocation | null {
  for (const event of events) {
    if (event.eventType !== "completed") continue;
    const location = parseRouteCompletionLocation(event.payload.location);
    if (location) return location;
  }
  return null;
}
