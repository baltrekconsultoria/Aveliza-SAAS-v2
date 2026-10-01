import { strict as assert } from "node:assert";
import { buildUpdateRouteEtaValue } from "./editRouteEta";
import { updateRoutePayload } from "./routesRepository";
import type { Json } from "../../types/database";
import type { UpdateRouteParams } from "../../types/routesCloud";

const UUIDS = {
  requestId: "11111111-1111-4111-8111-111111111111",
  routeId: "22222222-2222-4222-8222-222222222222",
  driverId: "33333333-3333-4333-8333-333333333333",
  fleetUnitId: "44444444-4444-4444-8444-444444444444",
  trailerId: "55555555-5555-4555-8555-855555555555",
  farmId: "66666666-6666-4666-8666-666666666666",
  carrierId: "77777777-7777-4777-8777-777777777777",
  destinationId: "88888888-8888-4888-8888-888888888888",
  originId: "99999999-9999-4999-8999-999999999999",
};

function params(estimatedDestinationArrivalT1At?: string | null): UpdateRouteParams {
  return {
    requestId: UUIDS.requestId,
    routeId: UUIDS.routeId,
    expectedRouteVersion: 1,
    routeDate: "2026-10-01",
    departureOrder: 1,
    defaultPriceCategory: 1,
    driverId: UUIDS.driverId,
    fleetUnitId: UUIDS.fleetUnitId,
    trailerId: UUIDS.trailerId,
    farmId: UUIDS.farmId,
    carrierId: UUIDS.carrierId,
    destinationId: UUIDS.destinationId,
    destination: null,
    originId: UUIDS.originId,
    origin: null,
    observations: null,
    ...(estimatedDestinationArrivalT1At !== undefined
      ? { estimatedDestinationArrivalT1At }
      : {}),
    confirmOverallocation: false,
  };
}

function asRecord(payload: Json): Record<string, Json> {
  assert.equal(typeof payload, "object");
  assert.notEqual(payload, null);
  assert.ok(!Array.isArray(payload));
  return payload as Record<string, Json>;
}

// E1/E2: untouched always omits, whether the original backend ETA existed or was NULL.
assert.equal(buildUpdateRouteEtaValue({ routeStatus: "scheduled", estimatedDestinationArrival: "2026-10-01T18:30", estimatedDestinationArrivalTouched: false }), undefined);
assert.equal(buildUpdateRouteEtaValue({ routeStatus: "scheduled", estimatedDestinationArrival: "", estimatedDestinationArrivalTouched: false }), undefined);
// E3/E4/E5: clear, modify in Lima, and non-scheduled protection.
assert.equal(buildUpdateRouteEtaValue({ routeStatus: "scheduled", estimatedDestinationArrival: "", estimatedDestinationArrivalTouched: true }), null);
const expectedIso = "2026-10-01T23:30:00.000Z";
assert.equal(buildUpdateRouteEtaValue({ routeStatus: "scheduled", estimatedDestinationArrival: "2026-10-01T18:30", estimatedDestinationArrivalTouched: true }), expectedIso);
assert.equal(buildUpdateRouteEtaValue({ routeStatus: "moving", estimatedDestinationArrival: "2026-10-01T18:30", estimatedDestinationArrivalTouched: true }), undefined);

// E6/E7/E8/E9: repository mapper preserves omission/null/string and never emits driver ETA.
const undefinedPayload = asRecord(updateRoutePayload(params()));
assert.equal(Object.hasOwn(undefinedPayload, "estimated_destination_arrival_t1_at"), false);
const nullPayload = asRecord(updateRoutePayload(params(null)));
assert.equal(nullPayload.estimated_destination_arrival_t1_at, null);
const stringPayload = asRecord(updateRoutePayload(params(expectedIso)));
assert.equal(stringPayload.estimated_destination_arrival_t1_at, expectedIso);
assert.equal(Object.hasOwn(stringPayload, "estimated_destination_arrival_driver_at"), false);

// E10: Temporal's explicit Lima zone makes the conversion host-TZ independent.
const originalTimeZone = process.env.TZ;
try {
  for (const hostTimeZone of ["UTC", "Pacific/Auckland"]) {
    process.env.TZ = hostTimeZone;
    assert.equal(buildUpdateRouteEtaValue({ routeStatus: "scheduled", estimatedDestinationArrival: "2026-10-01T18:30", estimatedDestinationArrivalTouched: true }), expectedIso);
  }
} finally {
  if (originalTimeZone === undefined) delete process.env.TZ;
  else process.env.TZ = originalTimeZone;
}

console.log("editRoute ETA QA passed");
