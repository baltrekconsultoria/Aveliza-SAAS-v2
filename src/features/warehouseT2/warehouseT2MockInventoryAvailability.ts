import type { DispatchProjection } from "./warehouseT2DispatchProjection";
import {
  confirmMockDispatchReservation, createMockDispatchAvailabilityLedger, reverseMockDispatchReservation,
  readActiveMockDispatchReservation, transitionMockDispatchReservations,
  type DispatchAvailabilityRef, type DispatchReservationRequest, type MockDispatchAvailability,
  type MockDispatchAvailabilityBinding, type MockDispatchAvailabilityLedger,
} from "./warehouseT2SharedAvailabilityLedger";
import {
  applyMockT2InventoryEvent, createMockT2Inventory, sameMockInventoryProduct,
  type MockInventoryDispatchExit, type MockInventoryEvent, type MockInventoryEventResult, type MockInventoryPosition, type MockT2Inventory,
} from "./warehouseT2MockInventory";

export interface MockInventoryAvailabilityPool {
  readonly id: string;
  readonly members: readonly {
    readonly positionId: string;
    /** Pending eligibility leaves the pool unaccredited. A stock-only pool can omit that position. */
    readonly eligibility: "eligible" | "excluded" | "pending";
  }[];
}

export interface MockT2InventorySession {
  readonly inventory: MockT2Inventory;
  readonly pools: ReadonlyMap<string, MockInventoryAvailabilityPool>;
  readonly ledger: MockDispatchAvailabilityLedger;
}

type PoolQuantities = { readonly physical: number | null; readonly eligible: number | null };
export interface MockT2AvailabilityView extends PoolQuantities {
  readonly reserved: number;
  readonly net: number | null;
  readonly version: number;
  readonly state: "unknown" | "zero" | "insufficient" | "positive";
}

type InventorySessionUpdate =
  | { readonly status: "applied"; readonly session: MockT2InventorySession;
      readonly record: Extract<MockInventoryEventResult, { status: "applied" }>["record"]; readonly replayed: boolean }
  | { readonly status: "rejected"; readonly session: MockT2InventorySession;
      readonly issue: Extract<MockInventoryEventResult, { status: "rejected" }>["issue"] |
        "unbacked_reservations" | "pool_overflow"; readonly line?: number; readonly poolId?: string };

function poolQuantities(inventory: MockT2Inventory, pool: MockInventoryAvailabilityPool): PoolQuantities | null {
  let physical = 0;
  let eligible = 0;
  let physicalKnown = true;
  let eligibleKnown = true;
  for (const member of pool.members) {
    const current = inventory.positions.get(member.positionId)!.physical;
    if (current === null) physicalKnown = false;
    else physical += current;
    if (member.eligibility === "pending" || (member.eligibility === "eligible" && current === null)) eligibleKnown = false;
    if (member.eligibility === "eligible" && current !== null) eligible += current;
  }
  if (!Number.isSafeInteger(physical) || !Number.isSafeInteger(eligible)) return null;
  return { physical: physicalKnown ? physical : null, eligible: eligibleKnown ? eligible : null };
}

/** B2 receipts are the sole source of active reservations. This is a derived view. */
function activeReservations(ledger: MockDispatchAvailabilityLedger) {
  const reserved = new Map<string, number>();
  for (const key of ledger.attempts.keys()) {
    const outcome = readActiveMockDispatchReservation(ledger, key);
    if (!outcome) continue;
    for (const line of outcome.lines) {
      const id = line.availability.id;
      reserved.set(id, (reserved.get(id) ?? 0) + line.quantity);
    }
  }
  return reserved;
}

export function createMockT2InventorySession(
  projection: DispatchProjection,
  scope: string,
  opening: readonly MockInventoryPosition[],
  definitions: readonly MockInventoryAvailabilityPool[],
  bindings: readonly MockDispatchAvailabilityBinding[],
): MockT2InventorySession {
  const inventory = createMockT2Inventory(scope, opening);
  const pools = new Map<string, MockInventoryAvailabilityPool>();
  const used = new Set<string>();
  const availability: MockDispatchAvailability[] = [];
  for (const pool of definitions) {
    const product = inventory.positions.get(pool.members[0]?.positionId)?.product;
    if (!pool.id.trim() || pools.has(pool.id) || !product) throw new Error("Grupo de disponibilidad MOCK inválido o duplicado.");
    for (const member of pool.members) {
      const position = inventory.positions.get(member.positionId);
      if (!position || used.has(member.positionId) || !sameMockInventoryProduct(product, position.product)
        || !["eligible", "excluded", "pending"].includes(member.eligibility)) {
        throw new Error("Posición duplicada, incompatible o sin política en la disponibilidad MOCK.");
      }
      used.add(member.positionId);
    }
    const totals = poolQuantities(inventory, pool);
    if (!totals) throw new Error("La cantidad inicial del grupo excede la precisión MOCK.");
    availability.push({ ...product, ref: { scope, id: pool.id }, quantity: totals.eligible });
    pools.set(pool.id, structuredClone(pool));
  }
  return { inventory, pools, ledger: createMockDispatchAvailabilityLedger(projection, availability, bindings) };
}

/** Applies physical changes and reprojects affected B2 balances as one immutable transition. */
export function applyMockT2InventorySessionEvent(session: MockT2InventorySession, event: MockInventoryEvent): InventorySessionUpdate {
  if (event.kind === "dispatch_exit") return { status: "rejected", session, issue: "invalid_event" };
  return projectInventoryEvent(session, event);
}

function projectInventoryEvent(session: MockT2InventorySession, event: MockInventoryEvent): InventorySessionUpdate {
  const result = applyMockT2InventoryEvent(session.inventory, event);
  if (result.status === "rejected") return { status: "rejected", session, issue: result.issue, line: result.line };
  const { inventory, record, replayed } = result;
  if (replayed) return { status: "applied", session, record, replayed };
  if (!record.changes.length) return { status: "applied", session: { ...session, inventory }, record, replayed };
  const touched = new Set(record.changes.map(change => change.positionId));
  const active = activeReservations(session.ledger);
  const balances = new Map(session.ledger.balances);
  for (const [key, balance] of session.ledger.balances) {
    const pool = session.pools.get(balance.ref.id)!;
    if (!pool.members.some(member => touched.has(member.positionId))) continue;
    const totals = poolQuantities(inventory, pool);
    if (!totals) return { status: "rejected", session, issue: "pool_overflow", poolId: pool.id };
    const reserved = active.get(pool.id) ?? 0;
    if (reserved > 0 && (totals.eligible === null || totals.eligible < reserved)) {
      return { status: "rejected", session, issue: "unbacked_reservations", poolId: pool.id };
    }
    balances.set(key, { ...balance, remaining: totals.eligible === null ? null : totals.eligible - reserved,
      version: balance.version + 1 });
  }
  return { status: "applied", session: { ...session, inventory, ledger: { ...session.ledger, balances } }, record, replayed };
}

type ExitPlacement = MockInventoryDispatchExit["lines"][number] & { readonly availability: DispatchAvailabilityRef };

/** Physical exit and consumption of the exact authorized B2 receipts commit together. */
export function dispatchMockT2InventoryReservations(
  session: MockT2InventorySession, event: Omit<MockInventoryDispatchExit, "lines"> & { readonly lines: readonly ExitPlacement[] },
): InventorySessionUpdate {
  const rejected = { status: "rejected", session, issue: "invalid_event" } as const;
  const remaining = new Map<string, number>();
  for (const key of event.reservationKeys) {
    const receipt = readActiveMockDispatchReservation(session.ledger, key);
    if (!receipt) return rejected;
    for (const line of receipt.lines) {
      if (line.availability.scope !== session.inventory.scope) return rejected;
      const id = line.availability.id;
      remaining.set(id, (remaining.get(id) ?? 0) + line.quantity);
    }
  }
  for (const { availability, positionId, quantity } of event.lines) {
    const pool = session.pools.get(availability.id);
    const left = remaining.get(availability.id);
    if (availability.scope !== session.inventory.scope || left === undefined
      || !pool?.members.some(member => member.positionId === positionId && member.eligibility === "eligible")
      || !Number.isSafeInteger(quantity) || quantity <= 0 || quantity > left) return rejected;
    remaining.set(availability.id, left - quantity);
  }
  if ([...remaining.values()].some(quantity => quantity !== 0)) return rejected;
  const ledger = transitionMockDispatchReservations(session.ledger, event.reservationKeys, event.authorizationId, "depart");
  if (!ledger) return rejected;
  const result = projectInventoryEvent({ ...session, ledger }, event);
  if (result.status === "rejected" || result.replayed) return { status: "rejected", session,
    issue: result.status === "rejected" ? result.issue : "idempotency_conflict" };
  return result;
}

export function readMockT2InventoryAvailability(
  session: MockT2InventorySession, ref: DispatchAvailabilityRef, requested?: number,
): MockT2AvailabilityView | null {
  if (requested !== undefined && (!Number.isSafeInteger(requested) || requested <= 0)) {
    throw new Error("La cantidad solicitada MOCK debe ser un entero positivo.");
  }
  if (ref.scope !== session.inventory.scope) return null;
  const pool = session.pools.get(ref.id);
  const balance = [...session.ledger.balances.values()].find(row => row.ref.id === ref.id);
  if (!pool || !balance) return null;
  const totals = poolQuantities(session.inventory, pool)!;
  const net = balance.remaining;
  const state = net === null ? "unknown" : net === 0 ? "zero"
    : requested !== undefined && requested > net ? "insufficient" : "positive";
  return { ...totals, reserved: activeReservations(session.ledger).get(ref.id) ?? 0, net, version: balance.version, state };
}

export function reserveMockT2Inventory(session: MockT2InventorySession, request: DispatchReservationRequest) {
  const { ledger, outcome, replayed } = confirmMockDispatchReservation(session.ledger, request);
  return { session: ledger === session.ledger ? session : { ...session, ledger }, outcome, replayed };
}

export function reverseMockT2InventoryReservation(session: MockT2InventorySession, key: string) {
  const { ledger, status } = reverseMockDispatchReservation(session.ledger, key);
  return { session: ledger === session.ledger ? session : { ...session, ledger }, status };
}
