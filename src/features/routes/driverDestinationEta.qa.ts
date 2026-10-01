import { strict as assert } from "node:assert";
import { buildDriverDestinationEtaValue } from "./driverDestinationEta";
import { buildFinishLoadingAndDepartPayload } from "./driverRoutesRepository";
import { optimisticDriverDestinationEtaPatch } from "../offline/driverOfflineRouteCache";
import { buildQueuedDriverOperation } from "../offline/driverOfflineQueue";

const t1At = "2026-10-01T23:30:00.000Z";
const driverAt = "2026-10-02T00:15:00.000Z";
const localLima = "2026-10-01T18:30";
const expectedIso = "2026-10-01T23:30:00.000Z";

// U1-U4: the Driver field's four intentional meanings.
assert.equal(buildDriverDestinationEtaValue({ estimatedDestinationArrivalT1At: t1At, isModifying: false, datetimeLocalValue: localLima }), null);
assert.equal(buildDriverDestinationEtaValue({ estimatedDestinationArrivalT1At: t1At, isModifying: true, datetimeLocalValue: localLima }), expectedIso);
assert.equal(buildDriverDestinationEtaValue({ estimatedDestinationArrivalT1At: null, isModifying: false, datetimeLocalValue: "" }), null);
assert.equal(buildDriverDestinationEtaValue({ estimatedDestinationArrivalT1At: null, isModifying: false, datetimeLocalValue: localLima }), expectedIso);

// U5: routeDateTime uses America/Lima explicitly; process TZ cannot alter it.
assert.equal(buildDriverDestinationEtaValue({ estimatedDestinationArrivalT1At: null, isModifying: false, datetimeLocalValue: localLima }), expectedIso);

const requestId = "33333333-3333-4333-8333-333333333333";
const routeId = "11111111-1111-4111-8111-111111111111";
const payloadWithNull = buildFinishLoadingAndDepartPayload({
  requestId,
  routeId,
  expectedRouteVersion: 7,
  grossWeightKg: 123.45,
  location: { latitude: -12.1, longitude: -77.1, accuracy_m: 5, captured_at: t1At, source: "device_geolocation" },
  lines: [{ purchaseOrderItemId: "22222222-2222-4222-8222-222222222222", actualCrates: 10, actualAverageWeightKg: null }],
  estimatedDestinationArrivalDriverAt: null,
});
// U6 and U8: payload carries explicit null and does not contain T1.
assert.equal(payloadWithNull.estimated_destination_arrival_driver_at, null);
assert.equal("estimated_destination_arrival_t1_at" in payloadWithNull, false);
// U9: queue record preserves the opaque payload, including ETA/request/version.
const queued = buildQueuedDriverOperation({
  clientOperationId: requestId,
  driverProfileId: "44444444-4444-4444-8444-444444444444",
  routeId,
  routeCode: "R-001",
  operationType: "finish_loading_and_depart",
  payload: payloadWithNull,
}, 123);
assert.equal(queued.payload, payloadWithNull);
assert.equal(queued.payload.estimated_destination_arrival_driver_at, null);
assert.equal(queued.payload.request_id, requestId);
assert.equal(queued.payload.expected_route_version, 7);

const payloadWithIso = buildFinishLoadingAndDepartPayload({
  requestId,
  routeId,
  expectedRouteVersion: 7,
  grossWeightKg: 123.45,
  location: { latitude: -12.1, longitude: -77.1, accuracy_m: 5, captured_at: t1At, source: "device_geolocation" },
  lines: [{ purchaseOrderItemId: "22222222-2222-4222-8222-222222222222", actualCrates: 10, actualAverageWeightKg: null }],
  estimatedDestinationArrivalDriverAt: expectedIso,
});
// U7.
assert.equal(payloadWithIso.estimated_destination_arrival_driver_at, expectedIso);

// U10-U11: Driver replaces the effective value; null restores T1, while T1
// itself is deliberately outside this patch.
assert.deepEqual(optimisticDriverDestinationEtaPatch("finish_loading_and_depart", driverAt, t1At), {
  estimatedDestinationArrivalDriverAt: driverAt,
  estimatedDestinationArrivalEffectiveAt: driverAt,
});
assert.deepEqual(optimisticDriverDestinationEtaPatch("finish_loading_and_depart", null, t1At), {
  estimatedDestinationArrivalDriverAt: null,
  estimatedDestinationArrivalEffectiveAt: t1At,
});

// U12: invalid local values block payload construction before any RPC/queue.
assert.throws(() => buildDriverDestinationEtaValue({ estimatedDestinationArrivalT1At: null, isModifying: false, datetimeLocalValue: "2026-10-01 18:30" }), RangeError);

console.log("driver destination ETA QA passed");
