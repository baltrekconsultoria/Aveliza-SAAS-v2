import type { DispatchLineRef, DispatchProjection, DispatchQuantityField, DispatchSnapshotRef, DispatchUnit } from "./warehouseT2DispatchProjection";

type ConfirmedField = Extract<DispatchQuantityField, "quantity" | "femaleQuantity" | "maleQuantity">;

export interface DispatchDemandRef extends DispatchLineRef {
  readonly namespace: string;
  readonly field: ConfirmedField;
}

export interface DispatchAvailabilityRef {
  readonly scope: string;
  readonly id: string;
}

interface ProductIdentity {
  readonly supplierId: string;
  readonly productId: string;
  readonly variantId: string | null;
  readonly unit: DispatchUnit;
}

export interface MockDispatchAvailability extends ProductIdentity {
  readonly ref: DispatchAvailabilityRef;
  /** Opening reservable quantity for this MOCK session. Null means unknown. */
  readonly quantity: number | null;
}

export interface MockDispatchAvailabilityBinding {
  readonly demand: DispatchDemandRef;
  readonly availability: DispatchAvailabilityRef;
}

interface DemandBalance extends ProductIdentity {
  readonly remaining: number;
  readonly version: number;
  readonly availability: DispatchAvailabilityRef | null;
}

interface AvailabilityBalance extends ProductIdentity {
  readonly ref: DispatchAvailabilityRef;
  readonly remaining: number | null;
  readonly version: number;
}

export type DispatchAvailabilityView =
  | { readonly state: "unmatched"; readonly remaining: null }
  | { readonly state: "unknown"; readonly ref: DispatchAvailabilityRef; readonly remaining: null; readonly version: number }
  | { readonly state: "zero" | "positive"; readonly ref: DispatchAvailabilityRef; readonly remaining: number; readonly version: number };

export interface DispatchReservationRequest {
  readonly key: string;
  readonly snapshot: DispatchSnapshotRef;
  readonly lines: readonly {
    readonly demand: DispatchDemandRef;
    readonly availability: DispatchAvailabilityRef;
    readonly unit: DispatchUnit;
    readonly quantity: number;
    readonly expectedDemandVersion: number;
    readonly expectedAvailabilityVersion: number;
  }[];
}

export type DispatchReservationIssue =
  | { readonly code: "invalid_key" | "empty_batch" | "snapshot_changed" | "idempotency_conflict" }
  | { readonly code: "invalid_quantity" | "duplicate_demand" | "demand_unmatched" | "unit_mismatch"
        | "availability_unmatched" | "availability_unknown" | "demand_changed" | "availability_changed";
      readonly demand: DispatchDemandRef }
  | { readonly code: "insufficient_demand"; readonly demand: DispatchDemandRef; readonly requested: number; readonly remaining: number }
  | { readonly code: "insufficient_availability"; readonly availability: DispatchAvailabilityRef; readonly requested: number; readonly remaining: number };

interface ReservedLine {
  readonly demand: DispatchDemandRef;
  readonly availability: DispatchAvailabilityRef;
  readonly unit: DispatchUnit;
  readonly quantity: number;
}

type ReservationRejection = { readonly status: "rejected"; readonly issues: readonly DispatchReservationIssue[] };
export type DispatchReservationOutcome = ReservationRejection
  | { readonly status: "confirmed"; readonly key: string; readonly lines: readonly ReservedLine[] };

export interface MockDispatchAvailabilityLedger {
  readonly snapshot: DispatchSnapshotRef;
  readonly demands: ReadonlyMap<string, DemandBalance>;
  readonly balances: ReadonlyMap<string, AvailabilityBalance>;
  readonly attempts: ReadonlyMap<string, { readonly content: string; readonly outcome: DispatchReservationOutcome }>;
  readonly reversals: ReadonlySet<string>;
  readonly departures?: ReadonlyMap<string, { readonly authorizationId: string; readonly departed: boolean }>;
}

const present = (value: string) => value.trim().length > 0;
const mockQuantity = (value: number) => Number.isSafeInteger(value) && value >= 0;
const confirmedField = (field: DispatchQuantityField): field is ConfirmedField =>
  field === "quantity" || field === "femaleQuantity" || field === "maleQuantity";
const demandKey = (ref: DispatchDemandRef) => JSON.stringify([ref.namespace, ref.externalOrderId, ref.externalLineId, ref.field]);
const availabilityKey = (ref: DispatchAvailabilityRef) => JSON.stringify([ref.scope, ref.id]);
const sameProduct = (a: ProductIdentity, b: ProductIdentity) => a.supplierId === b.supplierId
  && a.productId === b.productId && a.variantId === b.variantId && a.unit === b.unit;

export function createMockDispatchAvailabilityLedger(
  projection: DispatchProjection,
  availability: readonly MockDispatchAvailability[],
  bindings: readonly MockDispatchAvailabilityBinding[],
): MockDispatchAvailabilityLedger {
  if (projection.snapshot.origin !== "mock") throw new Error("El ledger B2 admite únicamente proyecciones MOCK.");
  const balances = new Map<string, AvailabilityBalance>();
  for (const row of availability) {
    const key = availabilityKey(row.ref);
    if (![row.ref.scope, row.ref.id, row.productId, row.supplierId].every(present)
      || (row.variantId !== null && !present(row.variantId))
      || (row.quantity !== null && !mockQuantity(row.quantity)) || balances.has(key)) {
      throw new Error("El saldo inicial MOCK tiene una identidad o cantidad inválida, o está duplicado.");
    }
    const { quantity, ...identity } = row;
    balances.set(key, { ...identity, ref: { ...row.ref }, remaining: quantity, version: 0 });
  }
  const links = new Map<string, DispatchAvailabilityRef>();
  for (const binding of bindings) {
    const key = demandKey(binding.demand);
    if (links.has(key)) throw new Error("El componente tiene más de una correspondencia de disponibilidad MOCK.");
    links.set(key, { ...binding.availability });
  }

  const demands = new Map<string, DemandBalance>();
  for (const order of projection.orders) {
    if (order.associationStatus !== "matched" || order.status?.classification !== "eligible_by_status") continue;
    for (const line of order.lines) {
      if (line.identity !== "accredited" || line.supplier.state !== "accredited" || line.product.state !== "accredited"
        || line.variant.state !== "accredited" || line.demand.confirmed.basis.state !== "accredited") continue;
      for (const component of line.demand.confirmed.components) {
        // Exact integer arithmetic for MOCK. Fractional quantities remain available in B1 for future precision rules.
        if (!confirmedField(component.field) || !mockQuantity(component.quantity)) continue;
        const key = demandKey({ ...line.ref, namespace: projection.snapshot.namespace, field: component.field });
        if (demands.has(key)) throw new Error("El componente de demanda MOCK está duplicado.");
        demands.set(key, {
          supplierId: line.supplier.value, productId: line.product.value, variantId: line.variant.value,
          unit: component.unit, remaining: component.quantity, version: 0, availability: links.get(key) ?? null,
        });
      }
    }
  }
  return { snapshot: { ...projection.snapshot }, demands, balances, attempts: new Map(), reversals: new Set() };
}

export function readMockDispatchBalances(ledger: MockDispatchAvailabilityLedger, ref: DispatchDemandRef): {
  readonly pending: { readonly remaining: number; readonly version: number; readonly unit: DispatchUnit };
  readonly availability: DispatchAvailabilityView;
} | null {
  const demand = ledger.demands.get(demandKey(ref));
  if (!demand) return null;
  const { remaining, version, unit } = demand;
  const stock = demand.availability && ledger.balances.get(availabilityKey(demand.availability));
  const pending = { remaining, version, unit };
  if (!stock || !sameProduct(demand, stock)) return { pending, availability: { state: "unmatched", remaining: null } };
  const access = { ref: { ...stock.ref }, version: stock.version };
  if (stock.remaining === null) return { pending, availability: { ...access, state: "unknown", remaining: null } };
  return { pending, availability: { ...access, state: stock.remaining === 0 ? "zero" : "positive", remaining: stock.remaining } };
}

function availabilityTotals(lines: readonly ReservedLine[]) {
  const totals = new Map<string, { ref: DispatchAvailabilityRef; quantity: number }>();
  for (const line of lines) {
    const key = availabilityKey(line.availability);
    totals.set(key, { ref: line.availability, quantity: (totals.get(key)?.quantity ?? 0) + line.quantity });
  }
  return totals;
}

/** Read-only validation. The returned quantities are the requested quantities. */
export function previewMockDispatchReservation(ledger: MockDispatchAvailabilityLedger, request: DispatchReservationRequest):
  ReservationRejection | { readonly status: "ready"; readonly lines: readonly ReservedLine[] } {
  if (!present(request.key)) return { status: "rejected", issues: [{ code: "invalid_key" }] };
  if (request.snapshot.origin !== ledger.snapshot.origin || request.snapshot.namespace !== ledger.snapshot.namespace
    || request.snapshot.revision !== ledger.snapshot.revision) return { status: "rejected", issues: [{ code: "snapshot_changed" }] };
  if (!request.lines.length) return { status: "rejected", issues: [{ code: "empty_batch" }] };
  const issues: DispatchReservationIssue[] = [];
  const seen = new Set<string>();
  const lines: ReservedLine[] = [];
  for (const line of request.lines) {
    const demand = { ...line.demand };
    const key = demandKey(demand);
    if (seen.has(key)) { issues.push({ code: "duplicate_demand", demand }); continue; }
    seen.add(key);
    if (!mockQuantity(line.quantity) || line.quantity === 0) { issues.push({ code: "invalid_quantity", demand }); continue; }
    const view = readMockDispatchBalances(ledger, demand);
    if (!view) { issues.push({ code: "demand_unmatched", demand }); continue; }
    if (line.unit !== view.pending.unit) { issues.push({ code: "unit_mismatch", demand }); continue; }
    if (line.expectedDemandVersion !== view.pending.version) issues.push({ code: "demand_changed", demand });
    if (line.quantity > view.pending.remaining) {
      issues.push({ code: "insufficient_demand", demand, requested: line.quantity, remaining: view.pending.remaining });
    }
    const current = view.availability;
    if (current.state === "unmatched") { issues.push({ code: "availability_unmatched", demand }); continue; }
    if (availabilityKey(current.ref) !== availabilityKey(line.availability) || line.expectedAvailabilityVersion !== current.version) {
      issues.push({ code: "availability_changed", demand });
    }
    if (current.state === "unknown") { issues.push({ code: "availability_unknown", demand }); continue; }
    lines.push({ demand, availability: current.ref, quantity: line.quantity, unit: line.unit });
  }
  for (const [key, total] of availabilityTotals(lines)) {
    const remaining = ledger.balances.get(key)?.remaining;
    if (remaining != null && total.quantity > remaining) {
      issues.push({ code: "insufficient_availability", availability: total.ref, requested: total.quantity, remaining });
    }
  }
  return issues.length ? { status: "rejected", issues } : { status: "ready", lines };
}

function applyReservation(ledger: MockDispatchAvailabilityLedger, lines: readonly ReservedLine[], direction: -1 | 1) {
  const demands = new Map(ledger.demands);
  for (const line of lines) {
    const key = demandKey(line.demand);
    const current = demands.get(key)!;
    demands.set(key, { ...current, remaining: current.remaining + direction * line.quantity, version: current.version + 1 });
  }
  const balances = new Map(ledger.balances);
  for (const [key, { quantity }] of availabilityTotals(lines)) {
    const current = balances.get(key)!;
    balances.set(key, { ...current, remaining: current.remaining! + direction * quantity, version: current.version + 1 });
  }
  return { ...ledger, demands, balances };
}

function requestContent(request: DispatchReservationRequest) {
  const lines = request.lines.map(line => JSON.stringify([
    demandKey(line.demand), availabilityKey(line.availability), line.unit, String(line.quantity),
    String(line.expectedDemandVersion), String(line.expectedAvailabilityVersion),
  ])).sort();
  return JSON.stringify([request.snapshot.origin, request.snapshot.namespace, request.snapshot.revision, lines]);
}

export function confirmMockDispatchReservation(ledger: MockDispatchAvailabilityLedger, request: DispatchReservationRequest): {
  readonly ledger: MockDispatchAvailabilityLedger;
  readonly outcome: DispatchReservationOutcome;
  readonly replayed: boolean;
} {
  if (!present(request.key)) return { ledger, outcome: { status: "rejected", issues: [{ code: "invalid_key" }] }, replayed: false };
  const content = requestContent(request);
  const previous = ledger.attempts.get(request.key);
  if (previous) return previous.content === content
    ? { ledger, outcome: previous.outcome, replayed: true }
    : { ledger, outcome: { status: "rejected", issues: [{ code: "idempotency_conflict" }] }, replayed: false };

  const proposal = previewMockDispatchReservation(ledger, request);
  const outcome: DispatchReservationOutcome = proposal.status === "rejected" ? proposal
    : { status: "confirmed", key: request.key, lines: proposal.lines };
  const next = outcome.status === "confirmed" ? applyReservation(ledger, outcome.lines, -1) : ledger;
  const attempts = new Map(next.attempts);
  attempts.set(request.key, { content, outcome });
  return { ledger: { ...next, attempts }, outcome, replayed: false };
}

export function reverseMockDispatchReservation(ledger: MockDispatchAvailabilityLedger, key: string): {
  readonly ledger: MockDispatchAvailabilityLedger;
  readonly status: "reversed" | "already_reversed" | "not_found" | "departure_locked";
} {
  const outcome = ledger.attempts.get(key)?.outcome;
  if (outcome?.status !== "confirmed") return { ledger, status: "not_found" };
  if (ledger.reversals.has(key)) return { ledger, status: "already_reversed" };
  if (ledger.departures?.has(key)) return { ledger, status: "departure_locked" };
  const next = applyReservation(ledger, outcome.lines, 1);
  return { ledger: { ...next, reversals: new Set(next.reversals).add(key) }, status: "reversed" };
}

export function readActiveMockDispatchReservation(ledger: MockDispatchAvailabilityLedger, key: string) {
  const receipt = ledger.attempts.get(key)?.outcome;
  return receipt?.status === "confirmed" && !ledger.reversals.has(key) && !ledger.departures?.get(key)?.departed
    ? receipt : null;
}

/** Closing authorization locks reversal. Physical departure consumes the reservation without reopening demand. */
export function transitionMockDispatchReservations(
  ledger: MockDispatchAvailabilityLedger, keys: readonly string[], authorizationId: string, phase: "authorize" | "depart",
): MockDispatchAvailabilityLedger | null {
  if (!present(authorizationId) || !keys.length || new Set(keys).size !== keys.length) return null;
  const departures = new Map(ledger.departures);
  const authorizedKeys = [...departures].filter(([, lock]) => lock.authorizationId === authorizationId);
  if (phase === "authorize" ? authorizedKeys.length > 0 : authorizedKeys.length !== keys.length) return null;
  for (const key of keys) {
    if (!readActiveMockDispatchReservation(ledger, key)) return null;
    const current = departures.get(key);
    if (phase === "authorize" ? !!current : current?.authorizationId !== authorizationId) return null;
    departures.set(key, { authorizationId, departed: phase === "depart" });
  }
  return { ...ledger, departures };
}
