import assert from "node:assert/strict";
import {
  calculateT2SignedLoss, planT2Correction, resolveT2EffectiveWeighing,
  validateT2DomainSnapshot,
  type T2DomainSnapshot, type T2WeighingIdentity, type T2DomainIssueCode,
} from "./t2DomainContract";

const w1: T2WeighingIdentity = {
  id: "psd-1", lotId: "lot-1", ticketId: "ticket-1",
  lineage: "ROOT", sourceWeighingId: null, replacesWeighingId: null,
  captureId: "capture-1", evidenceRef: "evidence-1",
  originId: "origin-1", destinationId: "mobile-1",
  productId: "product-1", netWeightKg: 1000, actualBirds: 100, crates: 10,
  containerId: "jaba-standard", capturedAt: "2026-11-24T10:00:00Z",
  recordedBy: "operator-1", weighingMode: "CRATED",
  status: "VALID", voidRecord: null,
};
const w2: T2WeighingIdentity = {
  ...w1, id: "psd-2", lotId: "lot-2", captureId: "capture-2",
  evidenceRef: "evidence-2", netWeightKg: 975, capturedAt: "2026-11-24T10:03:00Z",
};
const base: T2DomainSnapshot = {
  lots: [
    { id: "lot-1", source: { system: "T1_PURCHASE", externalId: "purchase-1", revisionRef: null }, supplierId: "supplier-1", productId: "product-1", vehiclePlate: "ABC-123", intakeDate: "2026-11-24" },
    { id: "lot-2", source: { system: "T1_FARM_GUIDE", externalId: "guide-2", revisionRef: null }, supplierId: "supplier-2", productId: "product-2", vehiclePlate: "DEF-456", intakeDate: "2026-11-24" },
  ],
  routes: [{ id: "route-1", originId: "origin-1", destinationId: "mobile-1", movementType: "CROSS_DOCK", active: true }],
  movements: [{ id: "movement-1", routeId: "route-1", movementType: "CROSS_DOCK", originId: "origin-1", destinationId: "mobile-1", documentRef: "doc-1", evidenceMode: "DIRECT_T1_MOBILE_SINGLE_WEIGHING" }],
  tickets: [{ id: "ticket-1", movementId: "movement-1", documentRef: "doc-1", kind: "CUSTOMER_OUTBOUND", status: "CLOSED" }],
  lists: [{ id: "list-1", customerId: "customer-1", ticketId: "ticket-1", status: "CLOSED" }],
  weighings: [w1, w2],
};
const snapshot = (change: Partial<T2DomainSnapshot>): T2DomainSnapshot => ({ ...base, ...change });
const codes = (data: T2DomainSnapshot, options?: { allowUnitsWithoutCrates?: boolean }) =>
  validateT2DomainSnapshot(data, options).map(issue => issue.code);
const has = (data: T2DomainSnapshot, code: T2DomainIssueCode) => assert.ok(codes(data).includes(code), `missing validation ${code}`);

// FQA-21, 22, 23, 24, 25, 26, 35:
// one ticket has weighings from two different T1 lots, one outbound customer list.
// Cross-dock is a single origin->destination record per captured weighing,
// not two records (one per side), and there is NO stock effect.
assert.deepEqual(codes(base), []);
const twoLists = snapshot({ lists: [...base.lists, { id: "list-2", customerId: "customer-1", ticketId: "ticket-1", status: "OPEN" }] });
has(twoLists, "list_ticket_reused");
assert.equal(codes(snapshot({ lists: [{ id: "list-1", customerId: "customer-1", ticketId: "ticket-1", status: "CLOSED" }] })).length, 0);

// FQA-22/23/28: missing references and closed empty ticket fail.
has(snapshot({ weighings: [{ ...w1, lotId: "unknown" }, w2] }), "missing_reference");
has(snapshot({ weighings: [] }), "closed_ticket_without_weighing");
has(snapshot({ weighings: [{ ...w1, lineage: "DERIVED" }, w2] }), "derived_without_source");
has(snapshot({ weighings: [{ ...w1, lineage: "ROOT", sourceWeighingId: "psd-2" }, w2] }), "root_with_source");
has(snapshot({ weighings: [{ ...w1, lineage: "DERIVED", sourceWeighingId: "psd-1" }, w2] }), "source_self_reference");
has(snapshot({ weighings: [
  { ...w1, lineage: "DERIVED", sourceWeighingId: "psd-2" },
  { ...w2, lineage: "DERIVED", sourceWeighingId: "psd-1" },
] }), "source_cycle");

// FQA-37: no static QA whitelist; routes must be supplied as active config.
has(snapshot({ routes: [{ ...base.routes[0]!, active: false }] }), "route_not_active");
has(snapshot({ movements: [{ ...base.movements[0]!, destinationId: "other" }] }), "route_mismatch");
has(snapshot({ weighings: [{ ...w1, destinationId: "other" }, w2] }), "weighing_location_mismatch");

// FQA-40: one capture cannot be associated with two weighings.
has(snapshot({ weighings: [w1, { ...w2, captureId: "capture-1" }] }), "duplicate_capture");
has(snapshot({ weighings: [w1, { ...w2, netWeightKg: Number.NaN }] }), "invalid_numeric_observation");
has(snapshot({ weighings: [w1, { ...w2, crates: -1 }] }), "invalid_numeric_observation");
has(snapshot({ tickets: [{ ...base.tickets[0]!, kind: "OTHER" }] }), "list_not_outbound");

// FB04: loose units exist in QA but are NOT approved by default for operations.
const units = snapshot({ weighings: [{ ...w1, weighingMode: "UNITS_NO_CRATE", crates: 0 }, w2] });
has(units, "units_without_crates_not_approved");
assert.deepEqual(codes(units, { allowUnitsWithoutCrates: true }), []);
has(snapshot({ weighings: [{ ...w1, crates: 0 }, w2] }), "invalid_crate_observation");

// FQA-31/33: void original without losing evidence, explicit replacement.
const w1Void: T2WeighingIdentity = {
  ...w1, status: "VOIDED",
  voidRecord: { actorId: "supervisor-1", reason: "valor kg incorrecto", at: "2026-11-24T11:00:00Z" },
};
const replacement: T2WeighingIdentity = {
  ...w1, id: "psd-replacement", captureId: "capture-new",
  evidenceRef: "evidence-new", replacesWeighingId: "psd-1",
  netWeightKg: 990, capturedAt: "2026-11-24T11:10:00Z",
};
assert.deepEqual(codes(snapshot({ weighings: [w1Void, w2, replacement] })), []);
assert.deepEqual(resolveT2EffectiveWeighing([w1Void, w2, replacement], "psd-1"),
  { ok: true, effectiveWeighingId: "psd-replacement" });
assert.equal(w1.netWeightKg, 1000);
has(snapshot({ weighings: [{ ...w1, status: "VOIDED" }, w2] }), "void_missing_audit");
has(snapshot({ weighings: [w1Void, w2, { ...replacement, id: "another", captureId: "another" }, replacement] }), "replacement_ambiguous");
has(snapshot({ weighings: [w1, w2, replacement] }), "replacement_source_not_voided");
assert.deepEqual(resolveT2EffectiveWeighing([w1Void, w2], "psd-1"),
  { ok: false, reason: "unreplaced_void" });

// FQA-32: reverse cascade preview, requires explicit supervisor approval.
const w3 = { ...w1, id: "psd-3", captureId: "capture-3", evidenceRef: "evidence-3", lineage: "DERIVED" as const, sourceWeighingId: "psd-1" };
const w4 = { ...w1, id: "psd-4", captureId: "capture-4", evidenceRef: "evidence-4", lineage: "DERIVED" as const, sourceWeighingId: "psd-3" };
const originalList = [w1, w3, w4];
const valuePlan = planT2Correction(originalList, "psd-1", "VALUE", false);
assert.equal(valuePlan.ok, true);
if (valuePlan.ok) {
  assert.deepEqual(valuePlan.proposedVoidOrder, ["psd-1"]);
  assert.deepEqual(valuePlan.affectedDescendantIds, ["psd-4", "psd-3"]);
  assert.equal(valuePlan.requiredApproval, "SUPERVISOR_LOGISTICS");
  assert.equal(valuePlan.executeAutomatically, false);
}
const identityPlan = planT2Correction(originalList, "psd-1", "IDENTITY", false);
assert.equal(identityPlan.ok, true);
if (identityPlan.ok) {
  assert.deepEqual(identityPlan.proposedVoidOrder, ["psd-4", "psd-3", "psd-1"]);
}
const closedDayPlan = planT2Correction(originalList, "psd-1", "IDENTITY", true);
assert.equal(closedDayPlan.ok, true);
if (closedDayPlan.ok) assert.equal(closedDayPlan.requiredApproval, "HIGHER_AUTHORITY_CLOSED_DAY");
const leafPlan = planT2Correction(originalList, "psd-4", "VALUE", false);
assert.equal(leafPlan.ok, true);
if (leafPlan.ok) assert.equal(leafPlan.requiredApproval, "EXPLICIT_VOID_PERMISSION");

// FQA-29/30/31: signed merma is a calculation, not a new inventory location.
assert.deepEqual(calculateT2SignedLoss(1000, 975), { ok: true, deltaKg: -25, percent: -2.5, kind: "LOSS" });
assert.deepEqual(calculateT2SignedLoss(1000, 1025), { ok: true, deltaKg: 25, percent: 2.5, kind: "ANOMALY" });
assert.deepEqual(calculateT2SignedLoss(1000, 1000), { ok: true, deltaKg: 0, percent: 0, kind: "UNCHANGED" });
assert.deepEqual(calculateT2SignedLoss(0, 0), { ok: true, deltaKg: 0, percent: null, kind: "UNCHANGED" });
assert.deepEqual(calculateT2SignedLoss(-1, 100), { ok: false, reason: "invalid_weight" });
assert.deepEqual(calculateT2SignedLoss(100, Number.POSITIVE_INFINITY), { ok: false, reason: "invalid_weight" });

// Source-system domains are distinct; no implied matching by label/title.
has(snapshot({ lots: [{ ...base.lots[0]!, source: { system: "SHAREPOINT_TBR_CLIENTES", externalId: "a", revisionRef: null } }, base.lots[1]!] }), "invalid_lot_source");
assert.equal(base.lists[0]!.customerId, "customer-1");
assert.equal(base.lots[0]!.source.system, "T1_PURCHASE");
console.log("INT02 RF21-31 pure domain contract: PASS (identities, lineage, correction previews, merma, isolation)");
