/**
 * F2-FB04-01 · Characterization baseline (LEGACY behaviour of ee46ca5).
 *
 * Documents how the CURRENT pure models behave. Every "LEGACY" assertion records
 * today's behaviour; none is a definitive FB04 criterion. FB04-A/B may change them
 * only through an explicitly approved, separately tested increment.
 */
import { strict as assert } from "node:assert";
import type { WarehouseT2PreviewCapture } from "./types";
import { calculateNetWeight, calculateTheoreticalBirds, calculateTotalTare, summarizeWarehouseT2QaSession } from "./weighingCalculations";
import { findWarehouseT2QaCrateType } from "./warehouseT2QaCrateTypes";
import { validateWarehouseT2QaCapture, validateWarehouseT2QaCaptureSnapshot, type WarehouseT2QaCaptureEligibilityInput } from "./warehouseT2QaCaptureEligibility";
import { cloneWarehouseT2QaCaptureSnapshot } from "./warehouseT2QaCaptureSnapshot";
import { associateWarehouseT2QaCapture, calculateWarehouseT2QaTicketTotals, canCloseWarehouseT2QaTicket, closeWarehouseT2QaTicket, createWarehouseT2QaTicket, type WarehouseT2QaTicket } from "./warehouseT2QaTicketModel";
import { createWarehouseT2QaMovementDraft, detectWarehouseT2QaMovementDuplications, linkWarehouseT2QaMovementTicket, registerWarehouseT2QaMovement, type WarehouseT2QaMovement } from "./warehouseT2QaMovementModel";

const jaTare = findWarehouseT2QaCrateType("JA")!.tareKg; // catalog tare, 6.2 kg
const product = { code: "M", description: "Macho", source: "qa_shortcut" as const };

function makeCapture(id: string, overrides: Partial<WarehouseT2PreviewCapture> = {}): WarehouseT2PreviewCapture {
  const cantidadJabas = overrides.cantidadJabas ?? 4;
  const pesoBruto = overrides.pesoBruto ?? 100;
  const taraTotal = calculateTotalTare({ crateCount: cantidadJabas, tarePerCrateKg: jaTare });
  return {
    id, scaleId: "Balanza 1", pesoBruto, taraUnitaria: jaTare, cantidadJabas, taraTotal,
    pesoNeto: calculateNetWeight({ grossWeightKg: pesoBruto, totalTareKg: taraTotal }),
    avesPorJaba: 10, avesTeoricas: calculateTheoreticalBirds({ crateCount: cantidadJabas, birdsPerCrate: 10 }), avesReales: 39,
    capturedAt: "2026-11-10T10:00:00.000Z", source: "simulator",
    product: { ...product }, container: { mode: "catalog", code: "JA", tareKg: jaTare },
    ...overrides,
  };
}

function eligibilityInput(overrides: Partial<WarehouseT2QaCaptureEligibilityInput> = {}): WarehouseT2QaCaptureEligibilityInput {
  return {
    reading: { online: true, stable: true, weightKg: 100 }, crateCount: 4, tarePerCrateKg: jaTare, birdsPerCrate: 10, actualBirds: 39,
    product: { ...product }, container: { mode: "catalog", code: "JA", tareKg: jaTare }, numericEditPending: false, ...overrides,
  };
}

const reasonOf = (input: WarehouseT2QaCaptureEligibilityInput) => { const r = validateWarehouseT2QaCapture(input); return r.ok === false ? r.reason : "ok"; };
function must<T extends { ok: boolean }>(result: T, label: string): Extract<T, { ok: true }> { assert.equal(result.ok, true, `fixture ${label}`); return result as Extract<T, { ok: true }>; }

function ticketWith(captures: WarehouseT2PreviewCapture[], id = "t1", position = 1): readonly WarehouseT2QaTicket[] {
  let tickets = must(createWarehouseT2QaTicket([], { id, code: `QA-${id}`, position, createdAt: "2026-11-10T09:00:00.000Z" }), "ticket").tickets;
  for (const capture of captures) tickets = must(associateWarehouseT2QaCapture(tickets, { ticketId: id, capture, associatedAt: "2026-11-10T10:01:00.000Z" }), "associate").tickets;
  return tickets;
}

// ---------------------------------------------------------------- D1 traditional captures
{
  assert.equal(reasonOf(eligibilityInput()), "ok", "D1-01 valid crated capture is eligible");
  const capture = makeCapture("d1");
  assert.ok(Math.abs(capture.taraTotal - 24.8) < 1e-9, "D1-02 total tare = crates x catalog tare");
  assert.equal(capture.taraUnitaria, 6.2, "D1-03 catalog tare for JA");
  assert.ok(capture.pesoNeto > 0 && capture.pesoNeto < capture.pesoBruto, "D1-04 net weight positive and below gross");
  assert.ok(Math.abs(capture.pesoNeto - 75.2) < 1e-9, "D1-05 net = gross - total tare (75.2)");
  assert.equal(capture.avesTeoricas, 40, "D1-06 theoretical birds = crates x birds/crate");
  assert.equal(capture.avesReales, 39, "D1-07 real birds are an independent operator figure");
  assert.equal(validateWarehouseT2QaCaptureSnapshot(capture).ok, true, "D1-08 snapshot re-validation accepts a valid capture");
  assert.equal(reasonOf(eligibilityInput({ reading: { online: true, stable: true, weightKg: Number.NaN } })), "gross_not_above_tare", "D1-09 NaN weight rejected");
  assert.equal(reasonOf(eligibilityInput({ reading: { online: true, stable: true, weightKg: Number.POSITIVE_INFINITY } })), "gross_not_above_tare", "D1-10 Infinity weight rejected");
  assert.equal(reasonOf(eligibilityInput({ crateCount: Number.NaN })), "crate_count_invalid", "D1-11 NaN crates rejected");
  assert.equal(reasonOf(eligibilityInput({ birdsPerCrate: Number.NaN })), "density_invalid", "D1-12 NaN density rejected");
  assert.equal(reasonOf(eligibilityInput({ actualBirds: Number.POSITIVE_INFINITY })), "actual_birds_invalid", "D1-13 Infinity birds rejected");
  assert.equal(reasonOf(eligibilityInput({ tarePerCrateKg: Number.NaN })), "tare_incoherent", "D1-14 NaN tare rejected");
  assert.equal(reasonOf(eligibilityInput({ product: null })), "product_missing", "D1-15 missing product rejected");
  assert.equal(reasonOf(eligibilityInput({ product: { code: " ", description: "Macho", source: "qa_shortcut" } })), "product_missing", "D1-16 blank product code rejected");
  assert.equal(reasonOf(eligibilityInput({ reading: { online: true, stable: false, weightKg: 100 } })), "scale_unstable", "D1-17 unstable scale rejected");
  assert.equal(reasonOf(eligibilityInput({ reading: { online: false, stable: true, weightKg: 100 } })), "scale_offline", "D1-18 offline scale rejected");
  assert.equal(reasonOf(eligibilityInput({ reading: { online: true, stable: true, weightKg: 24.8 } })), "gross_not_above_tare", "D1-19 gross must exceed total tare");
  assert.equal(reasonOf(eligibilityInput({ tarePerCrateKg: 5 })), "tare_incoherent", "D1-20 tare must equal the catalog tare");
  const session = summarizeWarehouseT2QaSession([makeCapture("a"), makeCapture("b")]);
  assert.equal(session.captureCount, 2); assert.equal(session.crateCount, 8, "D1-21 session crate total"); assert.ok(Math.abs(session.netWeightKg - 150.4) < 1e-9, "D1-22 session net total");
}

// ---------------------------------------------------------------- D2 zero crates: LEGACY behaviour
{
  // LEGACY: zero crates are rejected at capture. Not a final FB04 criterion (feedback proposes extending RF-20).
  assert.equal(reasonOf(eligibilityInput({ crateCount: 0 })), "crate_count_invalid", "D2-01 LEGACY zero crates rejected");
  assert.equal(reasonOf(eligibilityInput({ crateCount: 11 })), "crate_count_invalid", "D2-02 LEGACY provisional max 10 crates");
  assert.equal(reasonOf(eligibilityInput({ crateCount: 1.5 })), "crate_count_invalid", "D2-03 LEGACY fractional crates rejected");
  assert.equal(reasonOf(eligibilityInput({ container: null })), "container_missing", "D2-04 LEGACY a catalog container is mandatory");
  assert.equal(reasonOf(eligibilityInput({ container: { mode: "without_catalog", code: null, tareKg: 0, origin: "manual" } })), "container_missing", "D2-05 LEGACY without_catalog container rejected");
  assert.equal(reasonOf(eligibilityInput({ crateCount: 0, tarePerCrateKg: 0, container: { mode: "without_catalog", code: null, tareKg: 0, origin: "manual" } })), "crate_count_invalid", "D2-06 LEGACY no-crate attempt is refused first by crate count");
  assert.equal(reasonOf(eligibilityInput({ actualBirds: 0 })), "actual_birds_invalid", "D2-07 LEGACY zero birds rejected");

  const zero = makeCapture("zero", { cantidadJabas: 0, avesTeoricas: 0, avesReales: 5 });
  assert.equal(zero.taraTotal, 0);
  assert.equal(validateWarehouseT2QaCaptureSnapshot(zero).ok, false, "D2-08 LEGACY a zero-crate snapshot does not re-validate");

  // LEGACY: the ticket model does NOT validate eligibility on association...
  const onlyZero = ticketWith([zero]);
  assert.equal(onlyZero[0].weighings.length, 1, "D2-09 LEGACY association does not run capture eligibility");
  // ...but closing requires at least one weighing with crates>0, birds>0, net>0.
  assert.equal(canCloseWarehouseT2QaTicket(onlyZero[0]), false, "D2-10 LEGACY ticket with only a zero-crate weighing is not closable");
  const closeZero = closeWarehouseT2QaTicket(onlyZero, { ticketId: "t1", closedAt: "x" });
  assert.equal(closeZero.ok, false); if (!closeZero.ok) assert.equal(closeZero.reason, "ticket_not_closable", "D2-11 LEGACY close rejects it");

  // FB04-02 COMPATIBILITY CHANGE (was: closing needed only ONE valid weighing, so this mixed ticket used to close).
  // Now every weighing must be valid, so the ticket no longer closes. Only tightened; nothing new is accepted.
  const mixed = ticketWith([makeCapture("ok1"), zero]);
  const closeMixed = closeWarehouseT2QaTicket(mixed, { ticketId: "t1", closedAt: "2026-11-10T11:00:00.000Z" });
  assert.equal(closeMixed.ok, false); if (!closeMixed.ok) assert.equal(closeMixed.reason, "ticket_not_closable", "D2-12 FB04-02 mixed ticket with an invalid weighing no longer closes");
  // Movement registration still re-validates EVERY snapshot, even for a forged CLOSED ticket.
  const closedMixed = { tickets: [{ ...mixed[0], status: "CLOSED" as const, closedAt: "2026-11-10T11:00:00.000Z" }] };
  const draft = must(createWarehouseT2QaMovementDraft([], { id: "m1", code: "MOV-1", movementType: "RECEPTION", originId: "TRANSITO_T1", destinationId: "TEMPORAL_M1", createdAt: "x" }), "draft");
  const linked = must(linkWarehouseT2QaMovementTicket(draft.movements, closedMixed.tickets, { movementId: "m1", ticketId: "t1" }), "link");
  const registerMixed = registerWarehouseT2QaMovement(linked.movements, closedMixed.tickets, { movementId: "m1", registeredAt: "x" });
  assert.equal(registerMixed.ok, false); if (!registerMixed.ok) assert.equal(registerMixed.reason, "invalid_weighing", "D2-13 LEGACY movement registration re-validates each snapshot");
}

// ---------------------------------------------------------------- D3 snapshots
{
  const original = makeCapture("s1");
  const before = JSON.stringify(original);
  const tickets = ticketWith([original]);
  assert.equal(JSON.stringify(original), before, "D3-01 association does not alter the source capture");
  const stored = tickets[0].weighings[0].capturedSnapshot;
  assert.notEqual(stored, original, "D3-02 ticket stores an independent copy");
  assert.deepEqual({ ...stored }, { ...original }, "D3-03 copy preserves every value");
  assert.ok(Object.isFrozen(stored) && Object.isFrozen(stored.product) && Object.isFrozen(stored.container), "D3-04 historical snapshot is frozen");
  original.pesoNeto = 1; original.cantidadJabas = 9;
  assert.equal(tickets[0].weighings[0].capturedSnapshot.pesoNeto, 75.2, "D3-05 later mutation of the live capture does not reach the snapshot");
  assert.ok(Object.isFrozen(cloneWarehouseT2QaCaptureSnapshot(makeCapture("s2"))), "D3-06 clone helper freezes");

  const totals = calculateWarehouseT2QaTicketTotals(ticketWith([makeCapture("a"), makeCapture("b", { pesoBruto: 90 })])[0]);
  assert.equal(totals.weighingCount, 2); assert.equal(totals.crateCount, 8); assert.equal(totals.actualBirds, 78);
  assert.ok(Math.abs(totals.grossWeightKg - 190) < 1e-9 && Math.abs(totals.totalTareKg - 49.6) < 1e-9 && Math.abs(totals.netWeightKg - 140.4) < 1e-9, "D3-07 totals are consistent with the snapshots");
  assert.ok(Math.abs(totals.grossWeightKg - totals.totalTareKg - totals.netWeightKg) < 1e-9, "D3-08 gross - tare = net");

  // A capture cannot be associated twice or to several tickets.
  const two = must(createWarehouseT2QaTicket(tickets, { id: "t2", code: "QA-t2", position: 2, createdAt: "x" }), "second ticket").tickets;
  const sameTicket = associateWarehouseT2QaCapture(two, { ticketId: "t1", capture: makeCapture("s1"), associatedAt: "x" });
  assert.equal(sameTicket.ok, false); if (!sameTicket.ok) assert.equal(sameTicket.reason, "duplicate_capture", "D3-09 same ticket twice rejected");
  const otherTicket = associateWarehouseT2QaCapture(two, { ticketId: "t2", capture: makeCapture("s1"), associatedAt: "x" });
  assert.equal(otherTicket.ok, false); if (!otherTicket.ok) assert.equal(otherTicket.reason, "capture_already_associated", "D3-10 second ticket rejected");
  assert.equal(two[1].weighings.length, 0, "D3-11 the rejected attempt leaves the second ticket empty");
}

// ---------------------------------------------------------------- D4 movements
{
  const tickets = must(closeWarehouseT2QaTicket(ticketWith([makeCapture("m-a"), makeCapture("m-b")]), { ticketId: "t1", closedAt: "2026-11-10T11:00:00.000Z" }), "close").tickets;
  const draft = must(createWarehouseT2QaMovementDraft([], { id: "mv1", code: "MOV-1", movementType: "RECEPTION", originId: "TRANSITO_T1", destinationId: "FIJO_M1", createdAt: "x" }), "draft");
  assert.equal(draft.movement.originId, "TRANSITO_T1"); assert.equal(draft.movement.destinationId, "FIJO_M1", "D4-01 origin/destination live on the QA movement");
  assert.equal(draft.movement.linkedTicketId, null, "D4-02 a draft has no ticket yet");
  const linked = must(linkWarehouseT2QaMovementTicket(draft.movements, tickets, { movementId: "mv1", ticketId: "t1" }), "link");
  const registered = must(registerWarehouseT2QaMovement(linked.movements, tickets, { movementId: "mv1", registeredAt: "2026-11-10T12:00:00.000Z" }), "register");
  const snapshot = registered.movement.ticketSnapshot!;
  assert.equal(snapshot.weighings.length, 2); assert.equal(snapshot.totals.crateCount, 8, "D4-03 registered movement freezes the ticket snapshot and totals");
  assert.ok(Object.isFrozen(snapshot) && Object.isFrozen(snapshot.weighings[0].capturedSnapshot), "D4-04 movement snapshot is frozen");

  // The ticket and its weighings carry no logistic relation of their own (LEGACY; FB04-A adds context only after approval).
  const ticketKeys = Object.keys(tickets[0]).sort();
  assert.deepEqual(ticketKeys, ["closedAt", "code", "createdAt", "id", "position", "qa_simulation", "status", "weighings"], "D4-05 ticket has no origin/destination/customer fields");
  assert.deepEqual(Object.keys(tickets[0].weighings[0]).sort(), ["associatedAt", "captureId", "capturedSnapshot"], "D4-06 ticket weighing has no logistic context");
  assert.deepEqual(Object.keys(makeCapture("k")).sort(), ["avesPorJaba", "avesReales", "avesTeoricas", "capturedAt", "cantidadJabas", "container", "id", "pesoBruto", "pesoNeto", "product", "scaleId", "source", "taraTotal", "taraUnitaria"].sort(), "D4-07 capture snapshot has no origin/destination/context fields");
  assert.equal("originId" in snapshot.weighings[0].capturedSnapshot, false, "D4-08 weighing snapshot does not carry the movement origin");

  // Duplicate protections (must remain untouched).
  const again = registerWarehouseT2QaMovement(registered.movements, tickets, { movementId: "mv1", registeredAt: "x" });
  assert.equal(again.ok, false); if (!again.ok) assert.equal(again.reason, "movement_not_draft", "D4-09 a registered movement cannot be re-registered");
  const second = must(createWarehouseT2QaMovementDraft(registered.movements, { id: "mv2", code: "MOV-2", movementType: "RECEPTION", originId: "TRANSITO_T1", destinationId: "TEMPORAL_M1", createdAt: "x" }), "draft2");
  const secondLinked = must(linkWarehouseT2QaMovementTicket(second.movements, tickets, { movementId: "mv2", ticketId: "t1" }), "link2");
  const sameTicketAgain = registerWarehouseT2QaMovement(secondLinked.movements, tickets, { movementId: "mv2", registeredAt: "x" });
  assert.equal(sameTicketAgain.ok, false); if (!sameTicketAgain.ok) assert.equal(sameTicketAgain.reason, "ticket_already_registered", "D4-10 same ticket cannot back two registered movements");

  // Forged second ticket reusing the same captureIds: captureId reuse is still rejected.
  const forged: WarehouseT2QaTicket = { ...tickets[0], id: "t-forged", code: "QA-forged", position: 3 };
  const withForged = [...tickets, forged];
  const forgedLinked = must(linkWarehouseT2QaMovementTicket(secondLinked.movements.map((m: WarehouseT2QaMovement) => m), withForged, { movementId: "mv2", ticketId: "t-forged" }), "link forged");
  const reuse = registerWarehouseT2QaMovement(forgedLinked.movements, withForged, { movementId: "mv2", registeredAt: "x" });
  assert.equal(reuse.ok, false); if (!reuse.ok) assert.equal(reuse.reason, "capture_already_registered", "D4-11 captureId reuse across registered movements is rejected");
  assert.deepEqual(detectWarehouseT2QaMovementDuplications(registered.movements), { ticketIds: [], captureIds: [] }, "D4-12 no duplicates in a valid history");

  const wrongFlow = createWarehouseT2QaMovementDraft([], { id: "x", code: "x", movementType: "RECEPTION", originId: "TEMPORAL_M1", destinationId: "FIJO_M1", createdAt: "x" });
  assert.equal(wrongFlow.ok, false); if (!wrongFlow.ok) assert.equal(wrongFlow.reason, "flow_not_allowed", "D4-13 LEGACY hardcoded flow grammar");
  const noRefs = createWarehouseT2QaMovementDraft([], { id: "x", code: "x", movementType: "DISPATCH", originId: "FIJO_M1", destinationId: "MOVIL_QA", createdAt: "x" });
  assert.equal(noRefs.ok, false); if (!noRefs.ok) assert.equal(noRefs.reason, "dispatch_references_required", "D4-14 LEGACY dispatch needs synthetic order/load references");
}

// ---------------------------------------------------------------- D5 compatibility
{
  // A single known legacy capture produces identical results on every contract touched by FB04.
  const legacy = makeCapture("legacy");
  assert.equal(validateWarehouseT2QaCaptureSnapshot(legacy).ok, true, "D5-01 legacy capture still valid");
  const tickets = must(closeWarehouseT2QaTicket(ticketWith([legacy]), { ticketId: "t1", closedAt: "x" }), "close legacy").tickets;
  assert.equal(canCloseWarehouseT2QaTicket(ticketWith([legacy])[0]), true, "D5-02 legacy ticket closable");
  assert.equal(tickets[0].status, "CLOSED", "D5-03 legacy ticket closes");
  assert.equal(calculateWarehouseT2QaTicketTotals(tickets[0]).crateCount, 4, "D5-04 legacy totals unchanged");
  assert.equal(findWarehouseT2QaCrateType("JA")?.tareKg, 6.2, "D5-05 catalog tare unchanged");
}

console.log("Warehouse T2 FB04 baseline characterization passed.");
