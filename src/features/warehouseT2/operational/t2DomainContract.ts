/**
 * INT-02: pure operational domain proposal based on functional rules RF-21..RF-31.
 *
 * Not an API, SQL schema, authorization system, stock ledger, or persisted model.
 * The historic QA movement/ticket reducers remain untouched and MUST NOT be
 * used as operational write contracts. No imports from Supabase or the UI.
 */
export type T2Id = string;

/**
 * Existing DB02-M `t2.loads` read-only projection. It is a logistical and
 * authorization aggregate, not an implicit FK to tickets, weighing or stock.
 * C-001 -> C-002 uniqueness and grant inheritance live in PostgreSQL.
 */
export interface T2LoadIdentity {
  readonly id: T2Id;
  readonly previousLoadId: T2Id | null;
  readonly fleetUnitId: T2Id | null;
  readonly assignedDriverProfileId: T2Id | null;
}

export interface T2ExternalSourceRef {
  readonly system: "T1_PURCHASE" | "T1_FARM_GUIDE" | "SHAREPOINT_TBR_CLIENTES" | "SHAREPOINT_TBR_CLIENTES_DETALLE";
  readonly externalId: string;
  readonly revisionRef: string | null;
}

/** RF-21: lot is a T1 purchase/farm-guide intake; never a customer list. */
export interface T2LotIdentity {
  readonly id: T2Id;
  readonly source: T2ExternalSourceRef;
  readonly supplierId: T2Id;
  readonly productId: T2Id;
  readonly vehiclePlate: string;
  readonly intakeDate: string;
}

export interface T2MovementRoute {
  readonly id: T2Id;
  readonly originId: T2Id;
  readonly destinationId: T2Id;
  readonly movementType: string;
  readonly active: boolean;
}

/** RF-03/04: a single weighing covers both effects of the SAME transfer. */
export type T2MovementEvidenceMode =
  | "NORMAL"
  | "INTERNAL_SINGLE_WEIGHING"
  | "DIRECT_T1_MOBILE_SINGLE_WEIGHING";

export interface T2MovementIdentity {
  readonly id: T2Id;
  readonly routeId: T2Id;
  readonly movementType: string;
  readonly originId: T2Id;
  readonly destinationId: T2Id;
  readonly documentRef: string;
  readonly evidenceMode: T2MovementEvidenceMode;
}

/** RF-23: one movement and document; may contain weighings from many lots. */
export interface T2TicketIdentity {
  readonly id: T2Id;
  readonly movementId: T2Id;
  readonly documentRef: string;
  readonly kind: "CUSTOMER_OUTBOUND" | "OTHER";
  readonly status: "OPEN" | "CLOSED";
}

/** RF-24: one customer, one outbound ticket. Several lists per customer allowed. */
export interface T2CustomerListIdentity {
  readonly id: T2Id;
  readonly customerId: T2Id;
  readonly ticketId: T2Id;
  readonly status: "OPEN" | "CLOSED";
}

export interface T2VoidRecord {
  readonly actorId: T2Id;
  readonly reason: string;
  readonly at: string;
}

/**
 * RF-22/26: one weighing belongs to exactly one lot and ticket.
 * A new weighing has its own evidence and capture, even when its origin
 * is an earlier weighing. No equality of amounts is assumed across stages.
 */
export interface T2WeighingIdentity {
  readonly id: T2Id;
  readonly lotId: T2Id;
  readonly ticketId: T2Id;
  readonly lineage: "ROOT" | "DERIVED";
  readonly sourceWeighingId: T2Id | null;
  readonly replacesWeighingId: T2Id | null;
  readonly captureId: string;
  readonly evidenceRef: string;
  readonly originId: T2Id;
  readonly destinationId: T2Id;
  readonly productId: T2Id;
  readonly netWeightKg: number;
  readonly actualBirds: number;
  readonly crates: number;
  readonly containerId: T2Id;
  readonly capturedAt: string;
  readonly recordedBy: T2Id;
  readonly weighingMode: "CRATED" | "UNITS_NO_CRATE";
  readonly status: "VALID" | "VOIDED";
  readonly voidRecord: T2VoidRecord | null;
}

/** Snapshot for contract checks only. Absolutely no balances or stock here. */
export interface T2DomainSnapshot {
  readonly lots: readonly T2LotIdentity[];
  readonly routes: readonly T2MovementRoute[];
  readonly movements: readonly T2MovementIdentity[];
  readonly tickets: readonly T2TicketIdentity[];
  readonly lists: readonly T2CustomerListIdentity[];
  readonly weighings: readonly T2WeighingIdentity[];
}

export type T2DomainIssueCode =
  | "missing_identity" | "duplicate_identity" | "duplicate_capture"
  | "invalid_lot_source" | "missing_reference" | "ticket_document_mismatch"
  | "closed_ticket_without_weighing" | "list_ticket_reused" | "list_not_outbound"
  | "closed_list_open_ticket" | "route_not_active" | "route_mismatch"
  | "weighing_location_mismatch" | "invalid_numeric_observation"
  | "units_without_crates_not_approved" | "invalid_crate_observation"
  | "root_with_source" | "derived_without_source" | "source_self_reference"
  | "source_cycle" | "replacement_self_reference" | "replacement_source_not_voided"
  | "replacement_ambiguous" | "replacement_cycle"
  | "void_missing_audit" | "active_weighing_with_void_audit";

export interface T2DomainIssue {
  readonly code: T2DomainIssueCode;
  readonly id: string;
}

export interface T2DomainValidationOptions {
  /**
   * QA-only exception. Must remain false for operational use until the
   * FB04 contract for loose birds, mixed tickets and tare is approved.
   */
  readonly allowUnitsWithoutCrates?: boolean;
}

const filled = (v: string | null | undefined): boolean => typeof v === "string" && v.trim().length > 0;
const natural = (v: number): boolean => Number.isSafeInteger(v) && v >= 0;
const validKg = (v: number): boolean => Number.isFinite(v) && v >= 0;

function addUnique<T extends { readonly id: string }>(
  rows: readonly T[],
  issues: T2DomainIssue[],
): Map<string, T> {
  const values = new Map<string, T>();
  for (const row of rows) {
    if (!filled(row.id)) issues.push({ code: "missing_identity", id: row.id });
    else if (values.has(row.id)) issues.push({ code: "duplicate_identity", id: row.id });
    else values.set(row.id, row);
  }
  return values;
}

export function validateT2DomainSnapshot(
  data: T2DomainSnapshot,
  options: T2DomainValidationOptions = {},
): readonly T2DomainIssue[] {
  const issues: T2DomainIssue[] = [];
  const lots = addUnique(data.lots, issues);
  const routes = addUnique(data.routes, issues);
  const movements = addUnique(data.movements, issues);
  const tickets = addUnique(data.tickets, issues);
  addUnique(data.lists, issues);
  const weighings = addUnique(data.weighings, issues);
  const captures = new Set<string>();
  const usedListTickets = new Set<string>();
  const replacements = new Map<string, string>();

  for (const lot of data.lots) {
    if ((lot.source.system !== "T1_PURCHASE" && lot.source.system !== "T1_FARM_GUIDE") ||
      !filled(lot.source.externalId) || !filled(lot.supplierId) || !filled(lot.productId) ||
      !filled(lot.vehiclePlate) || !filled(lot.intakeDate)) {
      issues.push({ code: "invalid_lot_source", id: lot.id });
    }
  }
  for (const ticket of data.tickets) {
    const movement = movements.get(ticket.movementId);
    if (!movement) issues.push({ code: "missing_reference", id: ticket.id });
    else if (movement.documentRef !== ticket.documentRef) {
      issues.push({ code: "ticket_document_mismatch", id: ticket.id });
    }
    if (ticket.status === "CLOSED" && !data.weighings.some(w => w.ticketId === ticket.id)) {
      issues.push({ code: "closed_ticket_without_weighing", id: ticket.id });
    }
  }
  for (const movement of data.movements) {
    const route = routes.get(movement.routeId);
    if (!route) issues.push({ code: "missing_reference", id: movement.id });
    else if (!route.active) issues.push({ code: "route_not_active", id: movement.id });
    else if (route.originId !== movement.originId ||
      route.destinationId !== movement.destinationId ||
      route.movementType !== movement.movementType) {
      issues.push({ code: "route_mismatch", id: movement.id });
    }
  }
  for (const list of data.lists) {
    if (!filled(list.customerId) || !filled(list.ticketId)) {
      issues.push({ code: "missing_reference", id: list.id });
    }
    if (usedListTickets.has(list.ticketId)) issues.push({ code: "list_ticket_reused", id: list.id });
    usedListTickets.add(list.ticketId);
    const ticket = tickets.get(list.ticketId);
    if (!ticket) issues.push({ code: "missing_reference", id: list.id });
    else {
      if (ticket.kind !== "CUSTOMER_OUTBOUND") issues.push({ code: "list_not_outbound", id: list.id });
      if (list.status === "CLOSED" && ticket.status !== "CLOSED") {
        issues.push({ code: "closed_list_open_ticket", id: list.id });
      }
    }
  }
  for (const weighing of data.weighings) {
    const ticket = tickets.get(weighing.ticketId);
    const movement = ticket ? movements.get(ticket.movementId) : null;
    if (!ticket || !lots.has(weighing.lotId)) {
      issues.push({ code: "missing_reference", id: weighing.id });
    }
    if (movement && (movement.originId !== weighing.originId ||
      movement.destinationId !== weighing.destinationId)) {
      issues.push({ code: "weighing_location_mismatch", id: weighing.id });
    }
    if (!filled(weighing.captureId)) issues.push({ code: "missing_identity", id: weighing.id });
    else if (captures.has(weighing.captureId)) issues.push({ code: "duplicate_capture", id: weighing.id });
    else captures.add(weighing.captureId);
    if (!filled(weighing.evidenceRef) || !filled(weighing.recordedBy) ||
      !filled(weighing.capturedAt) || !filled(weighing.productId) ||
      !filled(weighing.originId) || !filled(weighing.destinationId) ||
      !filled(weighing.containerId)) {
      issues.push({ code: "missing_reference", id: weighing.id });
    }
    if (!validKg(weighing.netWeightKg) || !natural(weighing.actualBirds) ||
      !natural(weighing.crates)) {
      issues.push({ code: "invalid_numeric_observation", id: weighing.id });
    }
    if (weighing.weighingMode === "UNITS_NO_CRATE") {
      if (!options.allowUnitsWithoutCrates) issues.push({
        code: "units_without_crates_not_approved", id: weighing.id,
      });
      if (weighing.crates !== 0) issues.push({ code: "invalid_crate_observation", id: weighing.id });
    } else if (weighing.crates < 1) {
      issues.push({ code: "invalid_crate_observation", id: weighing.id });
    }
    if (weighing.lineage === "ROOT" && weighing.sourceWeighingId !== null) {
      issues.push({ code: "root_with_source", id: weighing.id });
    }
    if (weighing.lineage === "DERIVED" && weighing.sourceWeighingId === null) {
      issues.push({ code: "derived_without_source", id: weighing.id });
    }
    if (weighing.sourceWeighingId === weighing.id) {
      issues.push({ code: "source_self_reference", id: weighing.id });
    } else if (weighing.sourceWeighingId && !weighings.has(weighing.sourceWeighingId)) {
      issues.push({ code: "missing_reference", id: weighing.id });
    }
    if (weighing.replacesWeighingId) {
      if (weighing.replacesWeighingId === weighing.id) {
        issues.push({ code: "replacement_self_reference", id: weighing.id });
      } else {
        const replaced = weighings.get(weighing.replacesWeighingId);
        if (!replaced) issues.push({ code: "missing_reference", id: weighing.id });
        else if (replaced.status !== "VOIDED") {
          issues.push({ code: "replacement_source_not_voided", id: weighing.id });
        }
        if (replacements.has(weighing.replacesWeighingId)) {
          issues.push({ code: "replacement_ambiguous", id: weighing.id });
        }
        replacements.set(weighing.replacesWeighingId, weighing.id);
      }
    }
    if (weighing.status === "VOIDED" &&
      (!weighing.voidRecord || !filled(weighing.voidRecord.actorId) ||
        !filled(weighing.voidRecord.reason) || !filled(weighing.voidRecord.at))) {
      issues.push({ code: "void_missing_audit", id: weighing.id });
    }
    if (weighing.status === "VALID" && weighing.voidRecord !== null) {
      issues.push({ code: "active_weighing_with_void_audit", id: weighing.id });
    }
  }
  for (const weighing of data.weighings) {
    const path = new Set<string>();
    let current: T2WeighingIdentity | undefined = weighing;
    while (current) {
      if (path.has(current.id)) {
        issues.push({ code: "source_cycle", id: weighing.id });
        break;
      }
      path.add(current.id);
      current = current.sourceWeighingId ? weighings.get(current.sourceWeighingId) : undefined;
    }
  }
  for (const weighing of data.weighings) {
    const path = new Set<string>();
    let id: string | undefined = weighing.id;
    while (id) {
      if (path.has(id)) {
        issues.push({ code: "replacement_cycle", id: weighing.id });
        break;
      }
      path.add(id);
      id = replacements.get(id);
    }
  }
  return issues;
}

export type T2CorrectionKind = "VALUE" | "IDENTITY";
export type T2VoidApproval =
  | "EXPLICIT_VOID_PERMISSION"
  | "SUPERVISOR_LOGISTICS"
  | "HIGHER_AUTHORITY_CLOSED_DAY";

export type T2CorrectionPreview =
  | {
      readonly ok: true;
      readonly kind: T2CorrectionKind;
      readonly targetWeighingId: T2Id;
      readonly affectedDescendantIds: readonly T2Id[];
      readonly proposedVoidOrder: readonly T2Id[];
      readonly requiredApproval: T2VoidApproval;
      readonly executeAutomatically: false;
    }
  | { readonly ok: false; readonly reason: "target_not_found" | "invalid_lineage_cycle" };

/**
 * RF-28/29: planning only. The result is NOT an authorization, and the
 * function NEVER executes a void, persists data, or modifies the snapshot.
 * Identity correction returns descendants deepest-first, then the target.
 */
export function planT2Correction(
  weighings: readonly T2WeighingIdentity[],
  targetId: string,
  kind: T2CorrectionKind,
  dayClosed: boolean,
): T2CorrectionPreview {
  if (!weighings.some(w => w.id === targetId)) return { ok: false, reason: "target_not_found" };
  const depths = new Map<string, number>();
  depths.set(targetId, 0);
  const pending: string[] = [targetId];
  while (pending.length > 0) {
    const parent = pending.shift();
    if (parent === undefined) break;
    for (const child of weighings.filter(w => w.sourceWeighingId === parent)) {
      if (depths.has(child.id)) return { ok: false, reason: "invalid_lineage_cycle" };
      depths.set(child.id, (depths.get(parent) ?? 0) + 1);
      pending.push(child.id);
    }
  }
  const descendants = [...depths.entries()]
    .filter(([id]) => id !== targetId)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([id]) => id);
  const requiredApproval: T2VoidApproval = dayClosed ? "HIGHER_AUTHORITY_CLOSED_DAY"
    : descendants.length ? "SUPERVISOR_LOGISTICS" : "EXPLICIT_VOID_PERMISSION";
  return {
    ok: true, kind, targetWeighingId: targetId,
    affectedDescendantIds: descendants,
    proposedVoidOrder: kind === "IDENTITY" ? [...descendants, targetId] : [targetId],
    requiredApproval, executeAutomatically: false,
  };
}

export type T2ReplacementResolution =
  | { readonly ok: true; readonly effectiveWeighingId: string }
  | { readonly ok: false; readonly reason: "not_found" | "ambiguous_replacement" | "cycle" | "unreplaced_void" };

/** RF-28: preserve old pointers but resolve value corrections for projections. */
export function resolveT2EffectiveWeighing(
  weighings: readonly T2WeighingIdentity[], id: string,
): T2ReplacementResolution {
  const byId = new Map(weighings.map(w => [w.id, w]));
  if (!byId.has(id)) return { ok: false, reason: "not_found" };
  const seen = new Set<string>();
  let currentId = id;
  while (true) {
    if (seen.has(currentId)) return { ok: false, reason: "cycle" };
    seen.add(currentId);
    const current = byId.get(currentId);
    if (!current) return { ok: false, reason: "not_found" };
    const replacements = weighings.filter(w => w.replacesWeighingId === currentId);
    if (replacements.length > 1) return { ok: false, reason: "ambiguous_replacement" };
    if (replacements.length === 0) {
      return current.status === "VOIDED"
        ? { ok: false, reason: "unreplaced_void" }
        : { ok: true, effectiveWeighingId: currentId };
    }
    if (current.status !== "VOIDED") return { ok: false, reason: "ambiguous_replacement" };
    currentId = replacements[0]!.id;
  }
}

export type T2SignedLoss =
  | { readonly ok: true; readonly deltaKg: number; readonly percent: number | null; readonly kind: "LOSS" | "ANOMALY" | "UNCHANGED" }
  | { readonly ok: false; readonly reason: "invalid_weight" };

/** RF-31: final - initial, signed, no rounding or inventory transaction. */
export function calculateT2SignedLoss(initialKg: number, finalKg: number): T2SignedLoss {
  if (!validKg(initialKg) || !validKg(finalKg)) return { ok: false, reason: "invalid_weight" };
  const delta = finalKg - initialKg;
  return {
    ok: true,
    deltaKg: delta,
    percent: initialKg === 0 ? null : (delta / initialKg) * 100,
    kind: delta > 0 ? "ANOMALY" : delta < 0 ? "LOSS" : "UNCHANGED",
  };
}
