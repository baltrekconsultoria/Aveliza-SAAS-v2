import { strict as assert } from "node:assert";
import { datetimeLocalLimaToIso } from "./routeDateTime";
import { createRoutePayload } from "./routesRepository";
import type { CreateRouteParams } from "../../types/routesCloud";
import type { Json } from "../../types/database";

const UUIDS = {
  requestId: "11111111-1111-4111-8111-111111111111",
  purchaseOrderId: "22222222-2222-4222-8222-222222222222",
  originId: "33333333-3333-4333-8333-333333333333",
  driverId: "44444444-4444-4444-8444-444444444444",
  fleetUnitId: "55555555-5555-4555-8555-555555555555",
  trailerId: "66666666-6666-4666-8666-666666666666",
  farmId: "77777777-7777-4777-8777-777777777777",
  carrierId: "88888888-8888-4888-8888-888888888888",
  destinationId: "99999999-9999-4999-8999-999999999999",
  purchaseOrderItemId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
};

function params(estimatedDestinationArrivalT1At: string | null): CreateRouteParams {
  return {
    requestId: UUIDS.requestId,
    purchaseOrderId: UUIDS.purchaseOrderId,
    expectedCommercialVersion: 3,
    originId: UUIDS.originId,
    routeDate: "2026-10-01",
    departureOrder: null,
    defaultPriceCategory: 1,
    driverId: UUIDS.driverId,
    fleetUnitId: UUIDS.fleetUnitId,
    trailerId: UUIDS.trailerId,
    farmId: UUIDS.farmId,
    carrierId: UUIDS.carrierId,
    destinationId: UUIDS.destinationId,
    destination: null,
    observations: null,
    estimatedDestinationArrivalT1At,
    confirmOverallocation: false,
    lines: [
      {
        purchaseOrderItemId: UUIDS.purchaseOrderItemId,
        assignedCrates: 10,
        plannedAverageWeightKg: 2.5,
        priceCategory: null,
        observations: null,
        displayOrder: 1,
      },
    ],
  };
}

function asRecord(payload: Json): Record<string, Json> {
  assert.equal(typeof payload, "object");
  assert.notEqual(payload, null);
  assert.ok(!Array.isArray(payload));
  return payload as Record<string, Json>;
}

const emptyEtaPayload = asRecord(createRoutePayload(params(null)));
assert.equal(emptyEtaPayload.estimated_destination_arrival_t1_at, null);

const expectedIso = "2026-10-01T23:30:00.000Z";
const limaIso = datetimeLocalLimaToIso("2026-10-01T18:30");
assert.equal(limaIso, expectedIso);

const populatedEtaPayload = asRecord(createRoutePayload(params(limaIso)));
assert.equal(
  populatedEtaPayload.estimated_destination_arrival_t1_at,
  expectedIso,
);
assert.equal(
  Object.hasOwn(populatedEtaPayload, "estimated_destination_arrival_driver_at"),
  false,
);

const originalTimeZone = process.env.TZ;
try {
  for (const hostTimeZone of ["UTC", "Pacific/Auckland"]) {
    process.env.TZ = hostTimeZone;
    const payload = asRecord(
      createRoutePayload(
        params(datetimeLocalLimaToIso("2026-10-01T18:30")),
      ),
    );
    assert.equal(payload.estimated_destination_arrival_t1_at, expectedIso);
  }
} finally {
  if (originalTimeZone === undefined) {
    delete process.env.TZ;
  } else {
    process.env.TZ = originalTimeZone;
  }
}

console.log("createRoute payload QA passed");
