/**
 * INT-03 / Aveliza T2 — pure, deterministic inventory and reservations model.
 * No Supabase, network, persistence, authorizer or UI. NEVER call this as a
 * production command handler; INT-04 must enforce JWT/RLS/locks/idempotency SQL.
 *
 * Quantities are safe integers in one explicit NATIVE unit per bucket:
 * UND (birds), JABAS, KG_MILLI (1/1000 kg). Decimal kg precision is provisional
 * until confirmed; no automatic conversion between physical units is allowed.
 */
export type T2InventoryUnit = "UND" | "JABAS" | "KG_MILLI";
export type T2InventoryZone = "TEMPORAL" | "STOCK";

export interface T2InventoryIdentity {
  readonly productId: string;
  readonly variantId: string | null;
  readonly sizeId: string | null;
  readonly sex: string | null;
  readonly conditionId: string | null;
  readonly unit: T2InventoryUnit;
}

export interface T2InventoryBucket {
  readonly id: string;
  readonly scope: string;
  readonly locationId: string;
  readonly zone: T2InventoryZone;
  readonly lotId: string;
  readonly identity: T2InventoryIdentity;
  readonly physical: number;
  readonly version: number;
}

export interface T2DemandBalance {
  readonly id: string;
  readonly externalOrderId: string;
  readonly externalLineId: string;
  readonly identity: T2InventoryIdentity;
  readonly pending: number;
  readonly version: number;
}

export interface T2ReservationLine {
  readonly demandId: string;
  readonly bucketId: string;
  readonly quantity: number;
}

export interface T2Reservation {
  readonly id: string;
  readonly lines: readonly T2ReservationLine[];
  readonly status: "RESERVED" | "RELEASED" | "AUTHORIZED" | "DEPARTED";
  readonly version: number;
}

export interface T2ReturnRequest {
  readonly id: string;
  readonly reservationId: string;
  readonly demandId: string;
  readonly sourceBucketId: string;
  readonly destinationBucketId: string;
  readonly quantity: number;
  readonly status: "REQUESTED" | "ACCEPTED";
}

export interface T2InventoryEvent {
  readonly requestKey: string;
  readonly kind: T2InventoryCommand["kind"];
  readonly actorId: string;
  readonly recordedAt: string;
  readonly businessRef: string;
  readonly reason: string | null;
}

export interface T2InventoryState {
  readonly buckets: ReadonlyMap<string, T2InventoryBucket>;
  readonly demands: ReadonlyMap<string, T2DemandBalance>;
  readonly arrivals: ReadonlyMap<string, { readonly lotId: string; readonly bucketId: string }>;
  readonly receiptBusinessKeys: ReadonlySet<string>;
  readonly reservations: ReadonlyMap<string, T2Reservation>;
  readonly returns: ReadonlyMap<string, T2ReturnRequest>;
  readonly receipts: ReadonlyMap<string, { readonly fingerprint: string; readonly result: T2InventoryOutcome }>;
  readonly events: readonly T2InventoryEvent[];
}

interface T2CommandBase {
  readonly requestKey: string;
  readonly actorId: string;
  readonly recordedAt: string;
  readonly reason?: string;
}
interface T2VersionedBucket {
  readonly bucketId: string;
  readonly expectedVersion: number;
}
export type T2InventoryCommand =
  | (T2CommandBase & { readonly kind: "ARRIVAL"; readonly arrivalRef: string; readonly lotId: string; readonly bucketId: string })
  | (T2CommandBase & { readonly kind: "RECEIVE"; readonly arrivalRef: string; readonly receiptBusinessKey: string; readonly bucketId: string; readonly quantity: number; readonly expectedVersion: number })
  | (T2CommandBase & { readonly kind: "MOVE"; readonly from: T2VersionedBucket; readonly to: T2VersionedBucket; readonly quantity: number })
  | (T2CommandBase & { readonly kind: "RESERVE"; readonly reservationId: string; readonly lines: readonly (T2ReservationLine & { readonly expectedDemandVersion: number; readonly expectedBucketVersion: number })[] })
  | (T2CommandBase & { readonly kind: "UNDO"; readonly reservationId: string; readonly expectedVersion: number })
  | (T2CommandBase & { readonly kind: "AUTHORIZE"; readonly reservationId: string; readonly expectedVersion: number })
  | (T2CommandBase & { readonly kind: "DEPART"; readonly reservationId: string; readonly expectedVersion: number })
  | (T2CommandBase & { readonly kind: "RETURN_REQUEST"; readonly returnId: string; readonly reservationId: string; readonly demandId: string; readonly sourceBucketId: string; readonly destinationBucketId: string; readonly quantity: number })
  | (T2CommandBase & { readonly kind: "RETURN_ACCEPT"; readonly returnId: string; readonly expectedDestinationVersion: number });

export type T2InventoryFailureCode =
  | "INVALID_REQUEST" | "IDEMPOTENCY_CONFLICT" | "DUPLICATE_BUSINESS_RECEIPT"
  | "DUPLICATE_ID" | "NOT_FOUND" | "VERSION_CONFLICT" | "WRONG_ZONE"
  | "IDENTITY_MISMATCH" | "UNIT_MISMATCH" | "INSUFFICIENT_PHYSICAL"
  | "INSUFFICIENT_AVAILABLE" | "INSUFFICIENT_DEMAND" | "INVALID_STATE"
  | "TEMPORAL_NOT_RESERVABLE" | "RETURN_EXCEEDS_DEPARTED"
  | "RETURN_TO_STOCK_NOT_APPROVED";
export type T2InventoryOutcome =
  | { readonly ok: true; readonly kind: T2InventoryCommand["kind"]; readonly ref: string }
  | { readonly ok: false; readonly code: T2InventoryFailureCode };
export interface T2InventoryResult {
  readonly state: T2InventoryState;
  readonly outcome: T2InventoryOutcome;
  readonly replayed: boolean;
}

/** Explicit policy for a proposal, not real authorization or persisted config. */
export interface T2InventoryPolicy {
  readonly temporaryReservable: boolean;
  readonly acceptReturnsDirectlyToStock: boolean;
}
export const T2_INVENTORY_FAIL_CLOSED_POLICY: T2InventoryPolicy = Object.freeze({
  temporaryReservable: false, acceptReturnsDirectlyToStock: false,
});

const key = (s: string): boolean => typeof s === "string" && s.trim().length > 0;
const qty = (n: number): boolean => Number.isSafeInteger(n) && n > 0;
const safe = (n: number): boolean => Number.isSafeInteger(n) && n >= 0;
const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
function identical(a: T2InventoryIdentity, b: T2InventoryIdentity): boolean {
  return a.productId === b.productId && a.variantId === b.variantId &&
    a.sizeId === b.sizeId && a.sex === b.sex &&
    a.conditionId === b.conditionId && a.unit === b.unit;
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") {
    const fields = value as Record<string, unknown>;
    return "{" + Object.keys(fields).sort()
      .filter(k => fields[k] !== undefined).map(k => JSON.stringify(k) + ":" + canonical(fields[k])).join(",") + "}";
  }
  return JSON.stringify(value);
}
const rejected = (state: T2InventoryState, code: T2InventoryFailureCode): T2InventoryResult =>
  ({ state, outcome: { ok: false, code }, replayed: false });

export function createT2InventoryState(
  buckets: readonly T2InventoryBucket[],
  demands: readonly T2DemandBalance[],
): T2InventoryState {
  const bucketMap = new Map<string, T2InventoryBucket>();
  const demandMap = new Map<string, T2DemandBalance>();
  for (const b of buckets) {
    if (!key(b.id) || !key(b.scope) || !key(b.locationId) || !key(b.lotId) ||
      !key(b.identity.productId) || !safe(b.physical) || !safe(b.version) || bucketMap.has(b.id)) {
      throw Error("INT03_INVALID_BUCKET_FIXTURE");
    }
    bucketMap.set(b.id, { ...b, identity: { ...b.identity } });
  }
  for (const d of demands) {
    if (!key(d.id) || !key(d.externalOrderId) || !key(d.externalLineId) ||
      !key(d.identity.productId) || !safe(d.pending) || !safe(d.version) || demandMap.has(d.id)) {
      throw Error("INT03_INVALID_DEMAND_FIXTURE");
    }
    demandMap.set(d.id, { ...d, identity: { ...d.identity } });
  }
  return {
    buckets: bucketMap, demands: demandMap, arrivals: new Map(),
    receiptBusinessKeys: new Set(), reservations: new Map(),
    returns: new Map(), receipts: new Map(), events: [],
  };
}

export function readT2BucketAvailability(
  state: T2InventoryState, id: string,
  policy: T2InventoryPolicy = T2_INVENTORY_FAIL_CLOSED_POLICY,
): { readonly physical: number; readonly reserved: number; readonly available: number; readonly reservable: boolean; readonly version: number; readonly unit: T2InventoryUnit } | null {
  const bucket = state.buckets.get(id);
  if (!bucket) return null;
  const reserved = sum([...state.reservations.values()]
    .filter(r => r.status === "RESERVED" || r.status === "AUTHORIZED")
    .flatMap(r => r.lines.filter(l => l.bucketId === id).map(l => l.quantity)));
  const reservable = bucket.zone === "STOCK" || policy.temporaryReservable;
  return {
    physical: bucket.physical, reserved,
    available: reservable ? bucket.physical - reserved : 0,
    reservable, version: bucket.version, unit: bucket.identity.unit,
  };
}

/**
 * All-or-none synchronous proposal. Callers must serialize state updates;
 * optimistic versions here CANNOT replace row locks and SERIALIZABLE/transaction
 * checks in PostgreSQL.
 */
export function executeT2InventoryCommand(
  state: T2InventoryState,
  command: T2InventoryCommand,
  policy: T2InventoryPolicy = T2_INVENTORY_FAIL_CLOSED_POLICY,
): T2InventoryResult {
  if (!key(command.requestKey) || !key(command.actorId) ||
    !key(command.recordedAt) || Number.isNaN(Date.parse(command.recordedAt))) {
    return rejected(state, "INVALID_REQUEST");
  }
  const fingerprint = canonical(command);
  const prior = state.receipts.get(command.requestKey);
  if (prior) return prior.fingerprint === fingerprint
    ? { state, outcome: prior.result, replayed: true }
    : rejected(state, "IDEMPOTENCY_CONFLICT");

  const buckets = new Map(state.buckets);
  const demands = new Map(state.demands);
  const reservations = new Map(state.reservations);
  const returns = new Map(state.returns);
  const arrivals = new Map(state.arrivals);
  const receiptBusinessKeys = new Set(state.receiptBusinessKeys);
  let businessRef = "";
  let issue: T2InventoryFailureCode | null = null;
  const fail = (code: T2InventoryFailureCode): void => { if (!issue) issue = code; };

  switch (command.kind) {
    case "ARRIVAL": {
      businessRef = command.arrivalRef;
      if (![command.arrivalRef, command.lotId, command.bucketId].every(key)) { fail("INVALID_REQUEST"); break; }
      const bucket = buckets.get(command.bucketId);
      if (!bucket) { fail("NOT_FOUND"); break; }
      if (bucket.lotId !== command.lotId) { fail("IDENTITY_MISMATCH"); break; }
      if (arrivals.has(command.arrivalRef)) { fail("DUPLICATE_ID"); break; }
      arrivals.set(command.arrivalRef, { lotId: command.lotId, bucketId: command.bucketId });
      break;
    }
    case "RECEIVE": {
      businessRef = command.receiptBusinessKey;
      if (!key(command.arrivalRef) || !key(command.receiptBusinessKey) || !qty(command.quantity)) {
        fail("INVALID_REQUEST"); break;
      }
      if (receiptBusinessKeys.has(command.receiptBusinessKey)) { fail("DUPLICATE_BUSINESS_RECEIPT"); break; }
      const bucket = buckets.get(command.bucketId);
      const arrival = arrivals.get(command.arrivalRef);
      if (!bucket || !arrival) { fail("NOT_FOUND"); break; }
      if (arrival.bucketId !== bucket.id || arrival.lotId !== bucket.lotId) { fail("IDENTITY_MISMATCH"); break; }
      if (bucket.version !== command.expectedVersion) { fail("VERSION_CONFLICT"); break; }
      if (!safe(bucket.physical + command.quantity)) { fail("INVALID_REQUEST"); break; }
      buckets.set(bucket.id, { ...bucket, physical: bucket.physical + command.quantity, version: bucket.version + 1 });
      receiptBusinessKeys.add(command.receiptBusinessKey);
      break;
    }
    case "MOVE": {
      businessRef = command.from.bucketId + ":" + command.to.bucketId;
      if (!qty(command.quantity) || command.from.bucketId === command.to.bucketId) { fail("INVALID_REQUEST"); break; }
      const from = buckets.get(command.from.bucketId);
      const to = buckets.get(command.to.bucketId);
      if (!from || !to) { fail("NOT_FOUND"); break; }
      if (from.scope !== to.scope || from.lotId !== to.lotId || !identical(from.identity, to.identity)) {
        fail("IDENTITY_MISMATCH"); break;
      }
      if (from.version !== command.from.expectedVersion || to.version !== command.to.expectedVersion) {
        fail("VERSION_CONFLICT"); break;
      }
      const old = readT2BucketAvailability(state, from.id, { ...policy, temporaryReservable: true });
      if (!old || command.quantity > from.physical - old.reserved) { fail("INSUFFICIENT_AVAILABLE"); break; }
      if (!safe(to.physical + command.quantity)) { fail("INVALID_REQUEST"); break; }
      buckets.set(from.id, { ...from, physical: from.physical - command.quantity, version: from.version + 1 });
      buckets.set(to.id, { ...to, physical: to.physical + command.quantity, version: to.version + 1 });
      break;
    }
    case "RESERVE": {
      businessRef = command.reservationId;
      if (!key(command.reservationId) || command.lines.length === 0 || reservations.has(command.reservationId)) {
        fail("INVALID_REQUEST"); break;
      }
      const linePairs = new Set<string>();
      const demandTotals = new Map<string, number>();
      const totals = new Map<string, number>();
      for (const line of command.lines) {
        const pairKey = canonical([line.demandId, line.bucketId]);
        if (!qty(line.quantity) || !key(line.demandId) || !key(line.bucketId) || linePairs.has(pairKey)) {
          fail("INVALID_REQUEST"); break;
        }
        linePairs.add(pairKey);
        const demand = demands.get(line.demandId);
        const bucket = buckets.get(line.bucketId);
        if (!demand || !bucket) { fail("NOT_FOUND"); break; }
        if (!identical(demand.identity, bucket.identity)) { fail("IDENTITY_MISMATCH"); break; }
        if (bucket.version !== line.expectedBucketVersion || demand.version !== line.expectedDemandVersion) {
          fail("VERSION_CONFLICT"); break;
        }
        if (bucket.zone === "TEMPORAL" && !policy.temporaryReservable) { fail("TEMPORAL_NOT_RESERVABLE"); break; }
        const requestedDemand = (demandTotals.get(demand.id) ?? 0) + line.quantity;
        const requestedBucket = (totals.get(bucket.id) ?? 0) + line.quantity;
        if (!safe(requestedDemand) || !safe(requestedBucket)) { fail("INVALID_REQUEST"); break; }
        demandTotals.set(demand.id, requestedDemand);
        totals.set(bucket.id, requestedBucket);
      }
      if (issue) break;
      for (const [id, count] of demandTotals) {
        if (count > demands.get(id)!.pending) { fail("INSUFFICIENT_DEMAND"); break; }
      }
      if (issue) break;
      for (const [id, count] of totals) {
        const view = readT2BucketAvailability(state, id, policy);
        if (!view || count > view.available) { fail("INSUFFICIENT_AVAILABLE"); break; }
      }
      if (issue) break;
      for (const [id, count] of demandTotals) {
        const demand = demands.get(id)!;
        demands.set(id, { ...demand, pending: demand.pending - count, version: demand.version + 1 });
      }
      for (const id of totals.keys()) {
        const bucket = buckets.get(id)!;
        buckets.set(id, { ...bucket, version: bucket.version + 1 });
      }
      reservations.set(command.reservationId, {
        id: command.reservationId,
        lines: command.lines.map(l => ({ demandId: l.demandId, bucketId: l.bucketId, quantity: l.quantity })),
        status: "RESERVED", version: 1,
      });
      break;
    }
    case "UNDO": {
      businessRef = command.reservationId;
      if (!key(command.reason ?? "")) { fail("INVALID_REQUEST"); break; }
      const reservation = reservations.get(command.reservationId);
      if (!reservation) { fail("NOT_FOUND"); break; }
      if (reservation.status !== "RESERVED") { fail("INVALID_STATE"); break; }
      if (reservation.version !== command.expectedVersion) { fail("VERSION_CONFLICT"); break; }
      const undoDemands = new Map<string, number>();
      for (const line of reservation.lines) {
        undoDemands.set(line.demandId, (undoDemands.get(line.demandId) ?? 0) + line.quantity);
      }
      for (const [id, n] of undoDemands) {
        const d = demands.get(id);
        if (!d || !safe(n) || !safe(d.pending + n)) { fail("INVALID_REQUEST"); break; }
      }
      if (issue) break;
      for (const [id, n] of undoDemands) {
        const d = demands.get(id)!;
        demands.set(id, { ...d, pending: d.pending + n, version: d.version + 1 });
      }
      for (const id of new Set(reservation.lines.map(l => l.bucketId))) {
        const b = buckets.get(id)!;
        buckets.set(b.id, { ...b, version: b.version + 1 });
      }
      reservations.set(reservation.id, { ...reservation, status: "RELEASED", version: reservation.version + 1 });
      break;
    }
    case "AUTHORIZE": {
      businessRef = command.reservationId;
      const reservation = reservations.get(command.reservationId);
      if (!reservation) { fail("NOT_FOUND"); break; }
      if (reservation.status !== "RESERVED") { fail("INVALID_STATE"); break; }
      if (reservation.version !== command.expectedVersion) { fail("VERSION_CONFLICT"); break; }
      reservations.set(reservation.id, { ...reservation, status: "AUTHORIZED", version: reservation.version + 1 });
      break;
    }
    case "DEPART": {
      businessRef = command.reservationId;
      const reservation = reservations.get(command.reservationId);
      if (!reservation) { fail("NOT_FOUND"); break; }
      if (reservation.status !== "AUTHORIZED") { fail("INVALID_STATE"); break; }
      if (reservation.version !== command.expectedVersion) { fail("VERSION_CONFLICT"); break; }
      const totals = new Map<string, number>();
      for (const line of reservation.lines) {
        totals.set(line.bucketId, (totals.get(line.bucketId) ?? 0) + line.quantity);
      }
      for (const [id, n] of totals) {
        const b = buckets.get(id);
        if (!b || !safe(n) || b.physical < n) { fail("INSUFFICIENT_PHYSICAL"); break; }
      }
      if (issue) break;
      for (const [id, n] of totals) {
        const b = buckets.get(id)!;
        buckets.set(id, { ...b, physical: b.physical - n, version: b.version + 1 });
      }
      reservations.set(reservation.id, { ...reservation, status: "DEPARTED", version: reservation.version + 1 });
      break;
    }
    case "RETURN_REQUEST": {
      businessRef = command.returnId;
      if (!key(command.reason ?? "") ||
        ![command.returnId, command.sourceBucketId, command.destinationBucketId, command.demandId].every(key) ||
        !qty(command.quantity) || returns.has(command.returnId)) { fail("INVALID_REQUEST"); break; }
      const reservation = reservations.get(command.reservationId);
      const destination = buckets.get(command.destinationBucketId);
      if (!reservation || !destination) { fail("NOT_FOUND"); break; }
      if (reservation.status !== "DEPARTED") { fail("INVALID_STATE"); break; }
      const match = reservation.lines.find(l => l.demandId === command.demandId && l.bucketId === command.sourceBucketId);
      const demand = demands.get(command.demandId);
      const source = match && buckets.get(match.bucketId);
      if (!match || !source || !demand) { fail("NOT_FOUND"); break; }
      if (!identical(source.identity, destination.identity) || source.scope !== destination.scope ||
        source.lotId !== destination.lotId || !identical(demand.identity, destination.identity)) {
        fail("IDENTITY_MISMATCH"); break;
      }
      const total = sum([...returns.values()]
        .filter(r => r.reservationId === reservation.id && r.demandId === command.demandId && r.sourceBucketId === command.sourceBucketId)
        .map(r => r.quantity));
      if (total + command.quantity > match.quantity) { fail("RETURN_EXCEEDS_DEPARTED"); break; }
      returns.set(command.returnId, {
        id: command.returnId, reservationId: command.reservationId, demandId: command.demandId,
        sourceBucketId: command.sourceBucketId, destinationBucketId: command.destinationBucketId,
        quantity: command.quantity, status: "REQUESTED",
      });
      break;
    }
    case "RETURN_ACCEPT": {
      businessRef = command.returnId;
      const ret = returns.get(command.returnId);
      if (!ret) { fail("NOT_FOUND"); break; }
      if (ret.status !== "REQUESTED") { fail("INVALID_STATE"); break; }
      const b = buckets.get(ret.destinationBucketId);
      if (!b) { fail("NOT_FOUND"); break; }
      if (b.zone === "STOCK" && !policy.acceptReturnsDirectlyToStock) {
        fail("RETURN_TO_STOCK_NOT_APPROVED"); break;
      }
      if (b.version !== command.expectedDestinationVersion) { fail("VERSION_CONFLICT"); break; }
      if (!safe(b.physical + ret.quantity)) { fail("INVALID_REQUEST"); break; }
      buckets.set(b.id, { ...b, physical: b.physical + ret.quantity, version: b.version + 1 });
      returns.set(ret.id, { ...ret, status: "ACCEPTED" });
      break;
    }
  }
  if (issue) return rejected(state, issue);
  const outcome: T2InventoryOutcome = { ok: true, kind: command.kind, ref: businessRef };
  const receipts = new Map(state.receipts);
  receipts.set(command.requestKey, { fingerprint, result: outcome });
  const event: T2InventoryEvent = {
    requestKey: command.requestKey, kind: command.kind, actorId: command.actorId,
    recordedAt: command.recordedAt, businessRef, reason: command.reason?.trim() || null,
  };
  return {
    outcome, replayed: false,
    state: { buckets, demands, arrivals, receiptBusinessKeys,
      reservations, returns, receipts, events: [...state.events, event] },
  };
}

/** Densities are traceable snapshots, never an overwrite of native units. */
export interface T2DensityEvidence {
  readonly revisionId: string;
  readonly scopeId: string;
  readonly source: "PROGRAMMED" | "ACTUAL_LOAD" | "ACCREDITED_ADJUSTMENT";
  readonly birdsPerCrate: number;
  readonly evidenceRef: string;
}
export type T2CrateProjection =
  | { readonly ok: true; readonly crates: number; readonly densityRevisionId: string | null }
  | { readonly ok: false; readonly code: "MISSING_DENSITY" | "INVALID_DENSITY" | "INCOMPATIBLE_UNIT" };
export function projectT2CrateEquivalent(
  quantity: number, unit: T2InventoryUnit, density: T2DensityEvidence | null,
): T2CrateProjection {
  if (!safe(quantity)) return { ok: false, code: "INVALID_DENSITY" };
  if (unit === "JABAS") return { ok: true, crates: quantity, densityRevisionId: null };
  if (unit !== "UND") return { ok: false, code: "INCOMPATIBLE_UNIT" };
  if (!density) return { ok: false, code: "MISSING_DENSITY" };
  if (!key(density.revisionId) || !key(density.evidenceRef) ||
    !Number.isSafeInteger(density.birdsPerCrate) || density.birdsPerCrate < 1) {
    return { ok: false, code: "INVALID_DENSITY" };
  }
  return { ok: true, crates: Math.ceil(quantity / density.birdsPerCrate), densityRevisionId: density.revisionId };
}
