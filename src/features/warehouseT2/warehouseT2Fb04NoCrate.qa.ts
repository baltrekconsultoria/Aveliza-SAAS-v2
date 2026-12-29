/**
 * F2-FB04-02 · Weighing by units without crates (master container SE, "Sin envase", tare 0 kg).
 * Pure models only. QA simulation: no persistence, inventory, lot or mortality effects are modelled.
 */
import { strict as assert } from "node:assert";
import type { WarehouseT2PreviewCapture } from "./types";
import { summarizeWarehouseT2QaSession } from "./weighingCalculations";
import { findWarehouseT2QaCrateType, validateWarehouseT2QaCrateTypes, warehouseT2QaCrateTypes } from "./warehouseT2QaCrateTypes";
import { validateWarehouseT2QaCapture, validateWarehouseT2QaCaptureSnapshot, warehouseT2QaCaptureReasonMessage, type WarehouseT2QaCaptureEligibilityInput } from "./warehouseT2QaCaptureEligibility";
import { cloneWarehouseT2QaCaptureSnapshot } from "./warehouseT2QaCaptureSnapshot";
import { associateWarehouseT2QaCapture, calculateWarehouseT2QaTicketTotals, canCloseWarehouseT2QaTicket, closeWarehouseT2QaTicket, createWarehouseT2QaTicket, type WarehouseT2QaTicket } from "./warehouseT2QaTicketModel";
import { calculateWarehouseT2QaMovementHistorySummary, createWarehouseT2QaMovementDraft, detectWarehouseT2QaMovementDuplications, linkWarehouseT2QaMovementTicket, registerWarehouseT2QaMovement } from "./warehouseT2QaMovementModel";
import { getWarehouseT2QaWeighingMode, isWarehouseT2QaUnitsWeighing } from "./warehouseT2QaWeighingMode";
import { applyWarehouseT2QaShortcut, initialWarehouseT2QaShortcuts } from "./warehouseT2QaShortcuts";

const product = { code: "R", description: "Gallina Roja", source: "qa_shortcut" as const };
const seContainer = { mode: "catalog" as const, code: "SE", tareKg: 0 };

function unitsCapture(id: string, over: Partial<WarehouseT2PreviewCapture> = {}): WarehouseT2PreviewCapture {
  return { id, scaleId: "Balanza 1", pesoBruto: 18.4, taraUnitaria: 0, cantidadJabas: 0, taraTotal: 0, pesoNeto: 18.4, avesPorJaba: null, avesTeoricas: null, avesReales: 7, capturedAt: "2026-11-10T10:00:00.000Z", source: "simulator", product: { ...product }, container: { ...seContainer }, weighingMode: "UNITS_NO_CRATE", ...over };
}
function cratedCapture(id: string, over: Partial<WarehouseT2PreviewCapture> = {}): WarehouseT2PreviewCapture {
  return { id, scaleId: "Balanza 1", pesoBruto: 100, taraUnitaria: 6.2, cantidadJabas: 4, taraTotal: 24.8, pesoNeto: 75.2, avesPorJaba: 10, avesTeoricas: 40, avesReales: 39, capturedAt: "2026-11-10T10:00:00.000Z", source: "simulator", product: { code: "M", description: "Macho", source: "qa_shortcut" }, container: { mode: "catalog", code: "JA", tareKg: 6.2 }, ...over };
}
const input = (over: Partial<WarehouseT2QaCaptureEligibilityInput> = {}): WarehouseT2QaCaptureEligibilityInput => ({ reading: { online: true, stable: true, weightKg: 18.4 }, crateCount: 0, tarePerCrateKg: 0, birdsPerCrate: null, actualBirds: 7, product: { ...product }, container: { ...seContainer }, numericEditPending: false, weighingMode: "UNITS_NO_CRATE", ...over });
const crated = (over: Partial<WarehouseT2QaCaptureEligibilityInput> = {}): WarehouseT2QaCaptureEligibilityInput => ({ reading: { online: true, stable: true, weightKg: 100 }, crateCount: 4, tarePerCrateKg: 6.2, birdsPerCrate: 10, actualBirds: 39, product: { code: "M", description: "Macho", source: "qa_shortcut" }, container: { mode: "catalog", code: "JA", tareKg: 6.2 }, numericEditPending: false, ...over });
const reasonOf = (value: WarehouseT2QaCaptureEligibilityInput) => { const r = validateWarehouseT2QaCapture(value); return r.ok === false ? r.reason : "ok"; };
const snapReason = (value: WarehouseT2PreviewCapture) => { const r = validateWarehouseT2QaCaptureSnapshot(value); return r.ok === false ? r.reason : "ok"; };
function must<T extends { ok: boolean }>(result: T, label: string): Extract<T, { ok: true }> { assert.equal(result.ok, true, `fixture ${label}`); return result as Extract<T, { ok: true }>; }
function ticketWith(captures: WarehouseT2PreviewCapture[], id = "t1", position = 1): readonly WarehouseT2QaTicket[] {
  let tickets = must(createWarehouseT2QaTicket([], { id, code: `QA-${id}`, position, createdAt: "2026-11-10T09:00:00.000Z" }), "ticket").tickets;
  for (const capture of captures) tickets = must(associateWarehouseT2QaCapture(tickets, { ticketId: id, capture, associatedAt: "2026-11-10T10:01:00.000Z" }), "associate").tickets;
  return tickets;
}

// 01 Catalog: SE exists with tare 0 and the 12 original codes are untouched.
assert.equal(findWarehouseT2QaCrateType("SE")?.tareKg, 0, "01a SE tare 0");
assert.equal(findWarehouseT2QaCrateType("SE")?.description, "Sin envase", "01b SE description");
assert.equal(validateWarehouseT2QaCrateTypes().length, 0, "01c catalog still valid");
const tares = Object.fromEntries(warehouseT2QaCrateTypes.filter((c) => c.code !== "SE").map((c) => [c.code, c.tareKg]));
assert.deepEqual(tares, { JA: 6.2, M: 7, CU: 5.1, BM: 3, BMA: 2.2, BA: 3, BT: 2.5, SL: 6.8, BJ: 4.5, BP: 7.1, JM: 6.7, JC: 6.9, C: 7.05, JS: 6.8 }, "01d original tares unchanged; C and JS confirmed on 2026-12-16");
assert.deepEqual(warehouseT2QaCrateTypes.filter((c) => c.historic).map((c) => c.code), ["SL"], "01e SL is only kept to read earlier records");

// 02 Valid SE capture: zero crates, positive birds, no density.
assert.equal(reasonOf(input()), "ok", "02a valid units capture");
assert.equal(reasonOf(input({ birdsPerCrate: 8 })), "ok", "02b density is ignored, never required");
assert.equal(reasonOf(input({ reading: { online: true, stable: true, weightKg: 0.1 } })), "ok", "02c no invented minimum weight or bird maximum");
assert.equal(reasonOf(input({ actualBirds: 5000 })), "ok", "02d no invented maximum of birds");

// 03 Rejections.
assert.equal(reasonOf(input({ crateCount: 0, container: { mode: "catalog", code: "JA", tareKg: 6.2 }, tarePerCrateKg: 6.2 })), "weighing_mode_incoherent", "03a units mode requires SE");
assert.equal(reasonOf(crated({ crateCount: 0 })), "crate_count_invalid", "03b zero crates with a traditional container stays rejected");
assert.equal(reasonOf(crated({ crateCount: 0, container: { ...seContainer }, tarePerCrateKg: 0 })), "crate_count_invalid", "03c crated mode with 0 crates is rejected even with SE");
assert.equal(reasonOf(crated({ crateCount: 2, container: { ...seContainer }, tarePerCrateKg: 0 })), "weighing_mode_incoherent", "03d SE cannot be used with crates");
assert.equal(reasonOf(input({ crateCount: 1 })), "crate_count_invalid", "03e SE requires exactly zero crates");
assert.equal(reasonOf(input({ crateCount: -1 })), "crate_count_invalid", "03f negative crates");
assert.equal(reasonOf(input({ actualBirds: 0 })), "actual_birds_invalid", "03g zero birds");
assert.equal(reasonOf(input({ actualBirds: -3 })), "actual_birds_invalid", "03h negative birds");
assert.equal(reasonOf(input({ actualBirds: 2.5 })), "actual_birds_invalid", "03i fractional birds");
assert.equal(reasonOf(input({ actualBirds: Number.NaN })), "actual_birds_invalid", "03j NaN birds");
assert.equal(reasonOf(input({ actualBirds: Number.POSITIVE_INFINITY })), "actual_birds_invalid", "03k Infinity birds");
assert.equal(reasonOf(input({ reading: { online: true, stable: true, weightKg: 0 } })), "gross_not_above_tare", "03l zero weight");
assert.equal(reasonOf(input({ reading: { online: true, stable: true, weightKg: -2 } })), "gross_not_above_tare", "03m negative weight");
assert.equal(reasonOf(input({ reading: { online: true, stable: true, weightKg: Number.NaN } })), "gross_not_above_tare", "03n NaN weight");
assert.equal(reasonOf(input({ reading: { online: true, stable: true, weightKg: Number.POSITIVE_INFINITY } })), "gross_not_above_tare", "03o Infinity weight");
assert.equal(reasonOf(input({ tarePerCrateKg: 0.5 })), "tare_incoherent", "03p SE tare must be zero");
assert.equal(reasonOf(input({ container: { mode: "catalog", code: "SE", tareKg: 0.5 } })), "tare_incoherent", "03q container tare must be zero");
assert.equal(reasonOf(input({ container: null })), "weighing_mode_incoherent", "03r units mode without a container");
assert.equal(reasonOf(input({ container: { mode: "without_catalog", code: null, tareKg: 0, origin: "manual" } })), "weighing_mode_incoherent", "03s non-catalog container");
assert.equal(reasonOf(input({ product: null })), "product_missing", "03t product still required");
assert.equal(reasonOf(input({ reading: { online: false, stable: true, weightKg: 18.4 } })), "scale_offline", "03u offline scale");
assert.equal(reasonOf(input({ reading: { online: true, stable: false, weightKg: 18.4 } })), "scale_unstable", "03v unstable scale");
assert.equal(reasonOf(input({ numericEditPending: true })), "numeric_edit_pending", "03w pending numeric edit");
assert.ok(warehouseT2QaCaptureReasonMessage("weighing_mode_incoherent").includes("SE"), "03x message for the new reason");

// 04 Traditional capture without regressions.
assert.equal(reasonOf(crated()), "ok", "04a traditional valid");
assert.equal(reasonOf(crated({ crateCount: 11 })), "crate_count_invalid", "04b max 10 crates kept");
assert.equal(reasonOf(crated({ birdsPerCrate: null })), "density_invalid", "04c density still required with crates");
assert.equal(reasonOf(crated({ birdsPerCrate: 0 })), "density_invalid", "04d zero density rejected");
assert.equal(reasonOf(crated({ tarePerCrateKg: 5 })), "tare_incoherent", "04e catalog tare enforced");
assert.equal(reasonOf(crated({ weighingMode: "CRATED" })), "ok", "04f explicit CRATED = default");
assert.equal(reasonOf(crated({ reading: { online: true, stable: true, weightKg: 20 } })), "gross_not_above_tare", "04g gross above total tare");

// 05 Mode discriminant and historical compatibility.
const legacy = cratedCapture("legacy");
assert.equal("weighingMode" in legacy, false, "05a historical capture has no discriminant");
assert.equal(getWarehouseT2QaWeighingMode(legacy), "CRATED", "05b absent discriminant = traditional");
assert.equal(isWarehouseT2QaUnitsWeighing(legacy), false);
assert.equal(snapReason(legacy), "ok", "05c historical snapshot still valid");
assert.equal(getWarehouseT2QaWeighingMode(unitsCapture("u")), "UNITS_NO_CRATE");
assert.equal(snapReason(unitsCapture("u")), "ok", "05d SE snapshot valid");
assert.equal(snapReason(unitsCapture("u", { avesPorJaba: 0, avesTeoricas: 0 })), "weighing_mode_incoherent", "05e density must be null, never 0");
assert.equal(snapReason(unitsCapture("u", { taraTotal: 1, pesoNeto: 17.4 })), "tare_incoherent", "05f total tare must be zero");
assert.equal(snapReason(unitsCapture("u", { pesoNeto: 10 })), "gross_not_above_tare", "05g net must equal gross");
assert.equal(snapReason(cratedCapture("c", { weighingMode: "UNITS_NO_CRATE" })), "weighing_mode_incoherent", "05h units mode with crates and density is incoherent");
assert.equal(snapReason(cratedCapture("c", { cantidadJabas: 0, taraTotal: 0, container: { ...seContainer }, taraUnitaria: 0, pesoNeto: 100 })), "crate_count_invalid", "05i traditional + SE + 0 crates is incoherent");
assert.equal(snapReason(cratedCapture("rounding", { pesoBruto: 100.1, taraTotal: 24.800000000000004, pesoNeto: 75.3 })), "ok", "05j binary floating-point residue does not invalidate a coherent snapshot");

// 06 Shortcuts: legacy helper would compute density; the units flow must not use its birds-per-crate proposal.
const shortcut = initialWarehouseT2QaShortcuts.find((item) => item.code === "M7")!;
assert.equal(applyWarehouseT2QaShortcut(shortcut, 0).actualBirds, 0, "06a with 0 crates a shortcut proposes 0 birds, so it can never fill SE birds");
assert.equal(reasonOf(input({ actualBirds: applyWarehouseT2QaShortcut(shortcut, 0).actualBirds })), "actual_birds_invalid", "06b a shortcut-derived 0 is rejected: birds must be typed manually");

// 07 Immutable snapshot.
const original = unitsCapture("snap");
const before = JSON.stringify(original);
const withTicket = ticketWith([original]);
assert.equal(JSON.stringify(original), before, "07a association does not alter the capture");
const frozen = withTicket[0].weighings[0].capturedSnapshot;
assert.ok(Object.isFrozen(frozen) && Object.isFrozen(frozen.container), "07b frozen");
assert.equal(frozen.weighingMode, "UNITS_NO_CRATE", "07c mode preserved in the snapshot");
assert.equal(frozen.avesPorJaba, null, "07d density stays null");
original.avesReales = 99;
assert.equal(frozen.avesReales, 7, "07e later mutation does not reach the snapshot");
assert.ok(Object.isFrozen(cloneWarehouseT2QaCaptureSnapshot(unitsCapture("x"))), "07f clone freezes");

// 08 Totals.
const units = [unitsCapture("a", { pesoBruto: 18.4, pesoNeto: 18.4, avesReales: 7 }), unitsCapture("b", { pesoBruto: 10.6, pesoNeto: 10.6, avesReales: 5 })];
const unitsTicket = ticketWith(units)[0];
const totals = calculateWarehouseT2QaTicketTotals(unitsTicket);
assert.equal(totals.actualBirds, 12, "08a birds total");
assert.ok(Math.abs(totals.netWeightKg - 29) < 1e-9 && Math.abs(totals.grossWeightKg - 29) < 1e-9, "08b kg totals");
assert.equal(totals.totalTareKg, 0, "08c tare total zero");
assert.equal(totals.crateCount, 0, "08d crates stay zero: birds are never counted as crates");
assert.equal(totals.weighingCount, 2);
const session = summarizeWarehouseT2QaSession(units);
assert.equal(session.crateCount, 0, "08e session crates zero");
const mixedTotals = calculateWarehouseT2QaTicketTotals(ticketWith([cratedCapture("m1"), unitsCapture("m2")])[0]);
assert.equal(mixedTotals.crateCount, 4, "08f mixed ticket: only the crated weighing counts crates");
assert.equal(mixedTotals.actualBirds, 46, "08g mixed ticket: birds add up (39 + 7)");

// 09 Tickets.
assert.equal(canCloseWarehouseT2QaTicket(unitsTicket), true, "09a SE-only ticket closes");
const closedUnits = must(closeWarehouseT2QaTicket([unitsTicket], { ticketId: "t1", closedAt: "2026-11-10T11:00:00.000Z" }), "close units");
assert.equal(closedUnits.ticket.status, "CLOSED");
assert.equal(canCloseWarehouseT2QaTicket(ticketWith([cratedCapture("t")])[0]), true, "09b traditional ticket still closes");
const dup = associateWarehouseT2QaCapture(ticketWith([unitsCapture("dup")]), { ticketId: "t1", capture: unitsCapture("dup"), associatedAt: "x" });
assert.equal(dup.ok, false); if (!dup.ok) assert.equal(dup.reason, "duplicate_capture", "09c same SE capture twice rejected");
const twoTickets = must(createWarehouseT2QaTicket(ticketWith([unitsCapture("once")]), { id: "t2", code: "QA-t2", position: 2, createdAt: "x" }), "t2").tickets;
const other = associateWarehouseT2QaCapture(twoTickets, { ticketId: "t2", capture: unitsCapture("once"), associatedAt: "x" });
assert.equal(other.ok, false); if (!other.ok) assert.equal(other.reason, "capture_already_associated", "09d SE capture cannot join a second ticket");
// Compatibility change: an invalid weighing blocks closing (before, one valid weighing was enough).
const badUnits = unitsCapture("bad", { avesReales: 0 });
assert.equal(canCloseWarehouseT2QaTicket(ticketWith([badUnits])[0]), false, "09e SE with zero birds does not close");
assert.equal(canCloseWarehouseT2QaTicket(ticketWith([unitsCapture("ok"), badUnits], "tm")[0]), false, "09f one valid + one invalid weighing no longer closes");
assert.equal(canCloseWarehouseT2QaTicket(ticketWith([unitsCapture("frac", { avesReales: 2.5 })])[0]), false, "09g fractional birds do not close");
assert.equal(canCloseWarehouseT2QaTicket(ticketWith([unitsCapture("wc", { cantidadJabas: 3 })])[0]), false, "09h SE with crates does not close");
assert.equal(canCloseWarehouseT2QaTicket(ticketWith([unitsCapture("nc", { container: { mode: "catalog", code: "JA", tareKg: 6.2 } })])[0]), false, "09i units mode with another container does not close");
assert.equal(canCloseWarehouseT2QaTicket(ticketWith([cratedCapture("z", { cantidadJabas: 0 })])[0]), false, "09j traditional with zero crates still does not close");
assert.equal(canCloseWarehouseT2QaTicket(ticketWith([cratedCapture("mx"), unitsCapture("mu")], "tmix")[0]), true, "09k mixed valid ticket closes (functional decision on mixing still pending)");

// 10 QA movements: SE weighings revalidate; protections stay.
const closedTickets = closedUnits.tickets;
const draft = must(createWarehouseT2QaMovementDraft([], { id: "m1", code: "MOV-1", movementType: "RECEPTION", originId: "TRANSITO_T1", destinationId: "TEMPORAL_M1", createdAt: "x" }), "draft");
const linked = must(linkWarehouseT2QaMovementTicket(draft.movements, closedTickets, { movementId: "m1", ticketId: "t1" }), "link");
const registered = must(registerWarehouseT2QaMovement(linked.movements, closedTickets, { movementId: "m1", registeredAt: "2026-11-10T12:00:00.000Z" }), "register");
assert.equal(registered.movement.status, "REGISTERED_QA", "10a SE ticket registers in a QA movement");
assert.equal(registered.movement.ticketSnapshot!.totals.crateCount, 0, "10b movement snapshot keeps zero crates");
assert.equal(registered.movement.ticketSnapshot!.totals.actualBirds, 12, "10c movement snapshot keeps birds");
assert.equal(registered.movement.ticketSnapshot!.weighings[0].capturedSnapshot.weighingMode, "UNITS_NO_CRATE", "10d mode kept in the movement snapshot");
assert.deepEqual(detectWarehouseT2QaMovementDuplications(registered.movements), { ticketIds: [], captureIds: [] }, "10e no duplicates");
const again = createWarehouseT2QaMovementDraft(registered.movements, { id: "m2", code: "MOV-2", movementType: "RECEPTION", originId: "TRANSITO_T1", destinationId: "FIJO_M1", createdAt: "x" });
const againLinked = must(linkWarehouseT2QaMovementTicket(must(again, "draft2").movements, closedTickets, { movementId: "m2", ticketId: "t1" }), "link2");
const reuse = registerWarehouseT2QaMovement(againLinked.movements, closedTickets, { movementId: "m2", registeredAt: "x" });
assert.equal(reuse.ok, false); if (!reuse.ok) assert.equal(reuse.reason, "ticket_already_registered", "10f same ticket cannot register twice");
const forged: WarehouseT2QaTicket = { ...closedTickets[0], id: "forged", code: "QA-forged", position: 4 };
const withForged = [...closedTickets, forged];
const forgedLinked = must(linkWarehouseT2QaMovementTicket(againLinked.movements, withForged, { movementId: "m2", ticketId: "forged" }), "link forged");
const reused = registerWarehouseT2QaMovement(forgedLinked.movements, withForged, { movementId: "m2", registeredAt: "x" });
assert.equal(reused.ok, false); if (!reused.ok) assert.equal(reused.reason, "capture_already_registered", "10g captureId reuse is still rejected");
// Invalid SE snapshots are still refused at registration (forged closed tickets).
const forgeClosed = (capture: WarehouseT2PreviewCapture) => { const [ticket] = ticketWith([capture], "fc"); return [{ ...ticket, status: "CLOSED" as const, closedAt: "x" }]; };
const registerForged = (capture: WarehouseT2PreviewCapture) => { const tickets = forgeClosed(capture); const d = must(createWarehouseT2QaMovementDraft([], { id: "mf", code: "MOV-F", movementType: "RECEPTION", originId: "TRANSITO_T1", destinationId: "TEMPORAL_M1", createdAt: "x" }), "d"); const l = must(linkWarehouseT2QaMovementTicket(d.movements, tickets, { movementId: "mf", ticketId: "fc" }), "l"); const r = registerWarehouseT2QaMovement(l.movements, tickets, { movementId: "mf", registeredAt: "x" }); return r.ok === false ? r.reason : "ok"; };
assert.equal(registerForged(unitsCapture("f1")), "ok", "10h control: a valid forged SE ticket registers");
assert.equal(registerForged(unitsCapture("f2", { avesReales: 0 })), "invalid_weighing", "10i zero birds refused");
assert.equal(registerForged(unitsCapture("f3", { pesoNeto: Number.NaN })), "invalid_weighing", "10j non-finite net refused");
assert.equal(registerForged(unitsCapture("f4", { taraUnitaria: 1, taraTotal: 1, pesoNeto: 17.4 })), "invalid_weighing", "10k non-zero SE tare refused");
assert.equal(registerForged(unitsCapture("f5", { cantidadJabas: 2 })), "invalid_weighing", "10l SE with crates refused");
assert.equal(registerForged(unitsCapture("f6", { avesPorJaba: 10, avesTeoricas: 20 })), "invalid_weighing", "10m SE with density refused");
assert.equal(registerForged(cratedCapture("f7")), "ok", "10n traditional ticket still registers");
assert.equal(registerForged(cratedCapture("f8", { cantidadJabas: 0, taraTotal: 0, pesoNeto: 100 })), "invalid_weighing", "10o traditional with zero crates still refused");

// 11 Ticket-closing audit (FB04-02-QA). Close = every weighing valid; the legacy shape (no weighingMode) must keep working end to end.
{
  const closeThenRegister = (captures: WarehouseT2PreviewCapture[]) => {
    const closed = closeWarehouseT2QaTicket(ticketWith(captures, "ct"), { ticketId: "ct", closedAt: "2026-11-10T11:00:00.000Z" });
    if (closed.ok === false) return { closed: false as const, registered: "not_closed" as string, tickets: [] as readonly WarehouseT2QaTicket[] };
    const d = must(createWarehouseT2QaMovementDraft([], { id: "mc", code: "MOV-C", movementType: "RECEPTION", originId: "TRANSITO_T1", destinationId: "TEMPORAL_M1", createdAt: "x" }), "d");
    const l = must(linkWarehouseT2QaMovementTicket(d.movements, closed.tickets, { movementId: "mc", ticketId: "ct" }), "l");
    const r = registerWarehouseT2QaMovement(l.movements, closed.tickets, { movementId: "mc", registeredAt: "x" });
    return { closed: true as const, registered: r.ok === false ? r.reason : "REGISTERED", tickets: closed.tickets };
  };
  assert.deepEqual(closeThenRegister([cratedCapture("c1"), cratedCapture("c2")]).registered, "REGISTERED", "11a traditional ticket: closes and registers");
  assert.deepEqual(closeThenRegister([unitsCapture("c3")]).registered, "REGISTERED", "11b SE ticket: closes and registers");
  assert.equal(closeThenRegister([cratedCapture("c4"), unitsCapture("c5", { avesReales: 0 })]).closed, false, "11c one valid + one invalid weighing: does not close");
  const oldShape = cratedCapture("old"); assert.equal("weighingMode" in oldShape, false);
  assert.deepEqual(closeThenRegister([oldShape]).registered, "REGISTERED", "11d old capture without weighingMode closes and registers");
  // Snapshots are never modified by closing or registering.
  const keep = cratedCapture("keep"); const keepJson = JSON.stringify(keep);
  const kept = closeThenRegister([keep]);
  assert.equal(JSON.stringify(keep), keepJson, "11e source capture untouched");
  assert.equal(JSON.stringify(kept.tickets[0].weighings[0].capturedSnapshot), keepJson, "11f stored snapshot equals the original after closing (no weighingMode injected)");
  // Closing must not generate stock, merma or inventory: the QA history summary has no such fields.
  const summaryKeys = Object.keys(calculateWarehouseT2QaMovementHistorySummary(registered.movements));
  assert.ok(summaryKeys.length >= 7, "11g0 the summary is the real one");
  assert.ok(!summaryKeys.some((key) => /stock|merma|inventar|balance|saldo/i.test(key)), "11g no stock/merma/inventory field in the QA summary");
  assert.ok(!Object.keys(registered.movement).some((key) => /stock|merma|inventar|balance|saldo|lot|lote/i.test(key)), "11h movement carries no stock/merma/inventory/lot field");
  assert.equal(closeThenRegister([cratedCapture("x1"), unitsCapture("x2")]).registered, "REGISTERED", "11i mixed valid ticket closes and registers");
  const malformed = cratedCapture("mal", { product: null });
  assert.equal(closeThenRegister([malformed]).closed, false, "11j missing product blocks closure");
  for (const [label, malformedCapture] of [
    ["unknown container", cratedCapture("bad-container", { container: { mode: "catalog", code: "UNKNOWN", tareKg: 6.2 } })],
    ["incoherent tare", cratedCapture("bad-tare", { taraUnitaria: 5, taraTotal: 20, pesoNeto: 80 })],
    ["invalid density", cratedCapture("bad-density", { avesPorJaba: 0, avesTeoricas: 0 })],
    ["non-finite weight", cratedCapture("bad-weight", { pesoNeto: Number.NaN })],
  ] as const) assert.equal(closeThenRegister([malformedCapture]).closed, false, `11k ${label} blocks closure`);
}

console.log("Warehouse T2 FB04 no-crate (SE) QA passed.");
