import assert from "node:assert/strict";
import {
  createT2InventoryState, executeT2InventoryCommand, projectT2CrateEquivalent,
  readT2BucketAvailability,
  type T2InventoryCommand, type T2InventoryIdentity, type T2InventoryResult,
  type T2InventoryState,
} from "./t2InventoryContract";

// INT-03 fixtures only. Never real purchases, balances, JWT or live Supabase.
const identity: T2InventoryIdentity = {
  productId: "POLLO_HEMBRA", variantId: "TAM_M", sizeId: "MEDIANO",
  sex: "HEMBRA", conditionId: "VIVA", unit: "UND",
};
const other: T2InventoryIdentity = { ...identity, productId: "GALLINA" };
const initial = createT2InventoryState([
  { id: "TEMP", scope: "SITE1", locationId: "TEMP-M1", zone: "TEMPORAL",
    lotId: "LOT-1", identity, physical: 0, version: 0 },
  { id: "STOCK", scope: "SITE1", locationId: "STOCK-M1", zone: "STOCK",
    lotId: "LOT-1", identity, physical: 0, version: 0 },
  { id: "OTHER", scope: "SITE1", locationId: "STOCK-M2", zone: "STOCK",
    lotId: "LOT-1", identity: other, physical: 20, version: 0 },
], [
  { id: "D1", externalOrderId: "sale-1", externalLineId: "sale-1-line-1",
    identity, pending: 80, version: 0 },
  { id: "D2", externalOrderId: "sale-2", externalLineId: "sale-2-line-1",
    identity, pending: 70, version: 0 },
  { id: "D3", externalOrderId: "sale-3", externalLineId: "sale-3-line-1",
    identity: other, pending: 40, version: 0 },
]);
const base = { actorId: "QA-OPERATOR", recordedAt: "2026-11-24T12:00:00Z" };
const act = <T extends T2InventoryCommand>(state: T2InventoryState, command: T): T2InventoryResult =>
  executeT2InventoryCommand(state, command);
const success = (r: T2InventoryResult): T2InventoryState => {
  assert.equal(r.outcome.ok, true, JSON.stringify(r.outcome));
  return r.state;
};
const denied = (r: T2InventoryResult, expected: string, prior: T2InventoryState): void => {
  assert.deepEqual(r.outcome, { ok: false, code: expected });
  assert.equal(r.state, prior, "failed transition must be atomic and return prior state");
  assert.equal(r.replayed, false);
};
const availability = (s: T2InventoryState, id: string) => {
  const v = readT2BucketAvailability(s, id);
  assert.ok(v);
  return v;
};
const arrival: T2InventoryCommand = {
  ...base, kind: "ARRIVAL", requestKey: "arrive-1",
  arrivalRef: "T1-ARRIVE-1", lotId: "LOT-1", bucketId: "TEMP",
};
const receive: T2InventoryCommand = {
  ...base, kind: "RECEIVE", requestKey: "recv-1",
  arrivalRef: "T1-ARRIVE-1", receiptBusinessKey: "T1-RECEIPT-LINE-1",
  bucketId: "TEMP", quantity: 100, expectedVersion: 0,
};
// Arrival is context; never increases stock.
let state = success(act(initial, arrival));
assert.equal(availability(state, "TEMP").physical, 0);
assert.equal(availability(state, "STOCK").physical, 0);
denied(act(initial, receive), "NOT_FOUND", initial);

state = success(act(state, receive));
assert.equal(availability(state, "TEMP").physical, 100);
assert.equal(availability(state, "TEMP").available, 0);
assert.equal(availability(state, "TEMP").reservable, false);
assert.equal(state.receiptBusinessKeys.size, 1);
let repeat = act(state, { ...receive });
assert.equal(repeat.replayed, true);
assert.equal(repeat.state, state);
denied(act(state, { ...receive, requestKey: "recv-same-business-key" }),
  "DUPLICATE_BUSINESS_RECEIPT", state);
denied(act(state, { ...receive, quantity: 90 }), "IDEMPOTENCY_CONFLICT", state);
denied(act(state, { ...receive, requestKey: "recv-stale", receiptBusinessKey: "different", expectedVersion: 0 }),
  "VERSION_CONFLICT", state);

const move: T2InventoryCommand = { ...base, kind: "MOVE", requestKey: "move-1",
  from: { bucketId: "TEMP", expectedVersion: 1 },
  to: { bucketId: "STOCK", expectedVersion: 0 }, quantity: 90,
};
state = success(act(state, move));
assert.equal(availability(state, "TEMP").physical, 10);
assert.equal(availability(state, "STOCK").physical, 90);
assert.equal(availability(state, "STOCK").available, 90);
assert.equal(availability(state, "STOCK").version, 1);
denied(act(state, { ...move, requestKey: "move-again",
  from: { bucketId: "TEMP", expectedVersion: 2 },
  to: { bucketId: "OTHER", expectedVersion: 0 } }),
  "IDENTITY_MISMATCH", state);
denied(act(state, { ...move, requestKey: "move-too-much",
  from: { bucketId: "TEMP", expectedVersion: 2 },
  to: { bucketId: "STOCK", expectedVersion: 1 }, quantity: 11 }),
  "INSUFFICIENT_AVAILABLE", state);

const reserve1: T2InventoryCommand = {
  ...base, kind: "RESERVE", requestKey: "reserve-1", reservationId: "R1",
  lines: [{ demandId: "D1", bucketId: "STOCK", quantity: 60,
    expectedDemandVersion: 0, expectedBucketVersion: 1 }],
};
const beforeReserve = state;
state = success(act(state, reserve1));
assert.equal(availability(state, "STOCK").physical, 90, "reservation must NOT change physical");
assert.equal(availability(state, "STOCK").reserved, 60);
assert.equal(availability(state, "STOCK").available, 30);
assert.equal(state.demands.get("D1")?.pending, 20);
assert.equal(state.buckets.get("STOCK")?.version, 2);

// Two separate demand requests competing for same stock: stale version and over-allocation.
denied(act(state, {
  ...reserve1, requestKey: "reserve-stale", reservationId: "R2",
  lines: [{ demandId: "D2", bucketId: "STOCK", quantity: 35,
    expectedDemandVersion: 0, expectedBucketVersion: 1 }],
}), "VERSION_CONFLICT", state);
denied(act(state, {
  ...reserve1, requestKey: "reserve-overload", reservationId: "R2",
  lines: [{ demandId: "D2", bucketId: "STOCK", quantity: 35,
    expectedDemandVersion: 0, expectedBucketVersion: 2 }],
}), "INSUFFICIENT_AVAILABLE", state);
denied(act(state, {
  ...reserve1, requestKey: "reserve-temporal", reservationId: "R3",
  lines: [{ demandId: "D2", bucketId: "TEMP", quantity: 2,
    expectedDemandVersion: 0, expectedBucketVersion: 2 }],
}), "TEMPORAL_NOT_RESERVABLE", state);
denied(act(state, {
  ...reserve1, requestKey: "reserve-identity", reservationId: "R3",
  lines: [{ demandId: "D3", bucketId: "STOCK", quantity: 2,
    expectedDemandVersion: 0, expectedBucketVersion: 2 }],
}), "IDENTITY_MISMATCH", state);
denied(act(state, {
  ...reserve1, requestKey: "reserve-batch-partial", reservationId: "R3",
  lines: [
    { demandId: "D2", bucketId: "STOCK", quantity: 20, expectedDemandVersion: 0, expectedBucketVersion: 2 },
    { demandId: "D3", bucketId: "STOCK", quantity: 20, expectedDemandVersion: 0, expectedBucketVersion: 2 },
  ],
}), "IDENTITY_MISMATCH", state);
assert.equal(availability(state, "STOCK").reserved, 60, "failed batch must not reserve any line");

// Undo: reopens pending quantity, physical stays fixed; cannot undo after authorize.
const undo1: T2InventoryCommand = { ...base, kind: "UNDO", requestKey: "undo-1",
  reservationId: "R1", expectedVersion: 1, reason: "Cancelado antes de autorización" };
denied(act(state, { ...undo1, requestKey: "undo-without-reason", reason: "" }), "INVALID_REQUEST", state);
const afterUndo = success(act(state, undo1));
assert.equal(availability(afterUndo, "STOCK").physical, 90);
assert.equal(availability(afterUndo, "STOCK").reserved, 0);
assert.equal(afterUndo.demands.get("D1")?.pending, 80);
assert.equal(afterUndo.reservations.get("R1")?.status, "RELEASED");
denied(act(afterUndo, { ...undo1, requestKey: "undo-again" }), "INVALID_STATE", afterUndo);

// New reservation, authorized departure: consume physical ONCE, without a second pending decrement.
const reserve2: T2InventoryCommand = {
  ...base, kind: "RESERVE", requestKey: "reserve-2", reservationId: "R2",
  lines: [{ demandId: "D1", bucketId: "STOCK", quantity: 60,
    expectedDemandVersion: 2, expectedBucketVersion: 3 }],
};
state = success(act(afterUndo, reserve2));
const authorize: T2InventoryCommand = { ...base, kind: "AUTHORIZE", requestKey: "auth-2",
  reservationId: "R2", expectedVersion: 1 };
state = success(act(state, authorize));
denied(act(state, { ...undo1, requestKey: "undo-after-auth", reservationId: "R2", expectedVersion: 2 }),
  "INVALID_STATE", state);
const depart: T2InventoryCommand = { ...base, kind: "DEPART", requestKey: "depart-2",
  reservationId: "R2", expectedVersion: 2 };
state = success(act(state, depart));
assert.equal(availability(state, "STOCK").physical, 30);
assert.equal(availability(state, "STOCK").reserved, 0);
assert.equal(availability(state, "STOCK").available, 30);
assert.equal(state.demands.get("D1")?.pending, 20);
assert.equal(state.reservations.get("R2")?.status, "DEPARTED");
assert.equal(state.events.filter(x => x.kind === "DEPART").length, 1);
repeat = act(state, depart);
assert.equal(repeat.replayed, true);
assert.equal(repeat.state, state);
denied(act(state, { ...depart, requestKey: "depart-again" }), "INVALID_STATE", state);

// Returns are NOT available before receipt acceptance, and default to temporary.
const returnRequest: T2InventoryCommand = { ...base, kind: "RETURN_REQUEST",
  requestKey: "return-request-1", returnId: "RETURN-1", reservationId: "R2",
  demandId: "D1", sourceBucketId: "STOCK", destinationBucketId: "TEMP", quantity: 20,
  reason: "Devolución informada desde reparto",
};
const returnBefore = availability(state, "TEMP").physical;
denied(act(state, { ...returnRequest, requestKey: "return-missing-reason", reason: "" }),
  "INVALID_REQUEST", state);
state = success(act(state, returnRequest));
assert.equal(availability(state, "TEMP").physical, returnBefore);
assert.equal(availability(state, "TEMP").available, 0);
denied(act(state, { ...returnRequest, requestKey: "return-exceeds", returnId: "RETURN-2", quantity: 41 }),
  "RETURN_EXCEEDS_DEPARTED", state);
denied(act(state, { ...returnRequest, requestKey: "return-into-stock",
  returnId: "RETURN-2", destinationBucketId: "OTHER", quantity: 3 }),
  "IDENTITY_MISMATCH", state);

const returnAccept: T2InventoryCommand = {
  ...base, kind: "RETURN_ACCEPT", requestKey: "return-accept-1",
  returnId: "RETURN-1", expectedDestinationVersion: 2,
};
state = success(act(state, returnAccept));
assert.equal(availability(state, "TEMP").physical, returnBefore + 20);
assert.equal(availability(state, "TEMP").available, 0, "return to TEMP must remain non-reservable");
assert.equal(availability(state, "STOCK").physical, 30);
assert.equal(state.demands.get("D1")?.pending, 20, "accepted return must not auto-reopen sale");
// A return may be requested to STOCK, but not RECEIVED there under the default
// fail-closed policy; its existence alone must never increase available stock.
const directStockRequest: T2InventoryCommand = {
  ...returnRequest, requestKey: "request-direct-stock", returnId: "RETURN-STOCK",
  destinationBucketId: "STOCK", quantity: 10,
};
state = success(act(state, directStockRequest));
const beforeDeniedStockReturn = state;
denied(act(state, { ...base, kind: "RETURN_ACCEPT", requestKey: "accept-direct-stock",
  returnId: "RETURN-STOCK", expectedDestinationVersion: availability(state, "STOCK").version,
}), "RETURN_TO_STOCK_NOT_APPROVED", state);
assert.equal(availability(state, "STOCK").physical, 30);
assert.equal(state, beforeDeniedStockReturn);
denied(act(state, { ...returnAccept, requestKey: "return-accept-again", expectedDestinationVersion: 3 }),
  "INVALID_STATE", state);
assert.equal(act(state, returnAccept).replayed, true);

// Grouping and atomicity: two compatible orders share one physical bucket.
const bundle: T2InventoryCommand = {
  ...base, kind: "RESERVE", requestKey: "batch-1", reservationId: "BUNDLE",
  lines: [
    { demandId: "D1", bucketId: "STOCK", quantity: 40, expectedDemandVersion: 0, expectedBucketVersion: 1 },
    { demandId: "D2", bucketId: "STOCK", quantity: 50, expectedDemandVersion: 0, expectedBucketVersion: 1 },
  ],
};
const bundleState = success(act(beforeReserve, bundle));
assert.equal(availability(bundleState, "STOCK").available, 0);
assert.equal(availability(bundleState, "STOCK").reserved, 90);
assert.equal(availability(bundleState, "STOCK").physical, 90);
assert.equal(bundleState.buckets.get("STOCK")?.version, 2);

// RF-07 / RF-25: a SINGLE demand can be fulfilled from two distinct lots,
// with native quantities; dedupe per (demand,bucket), aggregate demand once.
const splitInitial = createT2InventoryState([
  { ...beforeReserve.buckets.get("STOCK")! },
  { id: "STOCK-LOT2", scope: "SITE1", locationId: "STOCK-M2",
    zone: "STOCK", lotId: "LOT-2", identity, physical: 40, version: 0 },
], [{ ...initial.demands.get("D1")! }]);
const splitReserve: T2InventoryCommand = {
  ...base, kind: "RESERVE", requestKey: "split-reserve", reservationId: "R-SPLIT",
  lines: [
    { demandId: "D1", bucketId: "STOCK", quantity: 50,
      expectedDemandVersion: 0, expectedBucketVersion: 1 },
    { demandId: "D1", bucketId: "STOCK-LOT2", quantity: 30,
      expectedDemandVersion: 0, expectedBucketVersion: 0 },
  ],
};
const split = success(act(splitInitial, splitReserve));
assert.equal(split.demands.get("D1")?.pending, 0);
assert.equal(split.demands.get("D1")?.version, 1);
assert.equal(availability(split, "STOCK").reserved, 50);
assert.equal(availability(split, "STOCK-LOT2").reserved, 30);
const unsplit = success(act(split, {
  ...base, kind: "UNDO", requestKey: "undo-split",
  reservationId: "R-SPLIT", expectedVersion: 1, reason: "Cancelación QA de lote dividido",
}));
assert.equal(unsplit.demands.get("D1")?.pending, 80);
assert.equal(unsplit.demands.get("D1")?.version, 2);
assert.equal(availability(unsplit, "STOCK").reserved, 0);
assert.equal(availability(unsplit, "STOCK-LOT2").reserved, 0);
denied(act(splitInitial, { ...splitReserve, requestKey: "duplicate-pair",
  lines: [splitReserve.kind === "RESERVE" ? splitReserve.lines[0]! : {
    demandId: "D1", bucketId: "STOCK", quantity: 50,
    expectedDemandVersion: 0, expectedBucketVersion: 1,
  }, splitReserve.kind === "RESERVE" ? splitReserve.lines[0]! : {
    demandId: "D1", bucketId: "STOCK", quantity: 50,
    expectedDemandVersion: 0, expectedBucketVersion: 1,
  }],
}), "INVALID_REQUEST", splitInitial);
denied(act(splitInitial, { ...splitReserve, requestKey: "over-total",
  lines: splitReserve.kind === "RESERVE" ? [
    { ...splitReserve.lines[0]!, quantity: 60 },
    { ...splitReserve.lines[1]!, quantity: 30 },
  ] : [],
}), "INSUFFICIENT_DEMAND", splitInitial);

// Return provenance is bucket-specific, not inferred from commercial demand.
denied(act(state, { ...returnRequest, requestKey: "bad-return-source",
  returnId: "RETURN-WRONG", sourceBucketId: "OTHER", quantity: 1,
}), "NOT_FOUND", state);

// Unit conversion is a projection only. Native quantities remain untouched.
const density = { revisionId: "DENS-R3", scopeId: "LOT-1",
  evidenceRef: "MEASURED-1", birdsPerCrate: 10, source: "ACTUAL_LOAD" as const };
assert.deepEqual(projectT2CrateEquivalent(9, "UND", density),
  { ok: true, crates: 1, densityRevisionId: "DENS-R3" });
assert.deepEqual(projectT2CrateEquivalent(12, "UND", density),
  { ok: true, crates: 2, densityRevisionId: "DENS-R3" });
assert.deepEqual(projectT2CrateEquivalent(12, "JABAS", null),
  { ok: true, crates: 12, densityRevisionId: null });
assert.deepEqual(projectT2CrateEquivalent(1250, "KG_MILLI", density),
  { ok: false, code: "INCOMPATIBLE_UNIT" });
assert.deepEqual(projectT2CrateEquivalent(9, "UND", null),
  { ok: false, code: "MISSING_DENSITY" });

// Basic anti-overflow and fail-closed malformed input.
denied(act(state, { ...arrival, requestKey: "" }), "INVALID_REQUEST", state);
assert.throws(() => createT2InventoryState([
  { ...initial.buckets.get("STOCK")!, physical: Number.NaN },
], []), /INVALID_BUCKET/);
assert.equal(state.events.every(e => e.actorId === "QA-OPERATOR"), true);
assert.equal(state.receipts.size, state.events.length);
console.log("INT03 PASS: arrival / receipt / move / reserve / undo / authorize / depart / return / idempotency / conservation");
