import type { DispatchEvidence } from "./warehouseT2DispatchProjection";
import {
  readActiveMockDispatchReservation, reverseMockDispatchReservation, transitionMockDispatchReservations,
  type MockDispatchAvailabilityLedger,
} from "./warehouseT2SharedAvailabilityLedger";
import { mockT2WindowsOverlap, sameMockT2FleetScope } from "./warehouseT2MockFleet";
import type { MockT2FixedLoad } from "./warehouseT2MockFleetLoad";
import {
  applyMockT2InventorySessionEvent, dispatchMockT2InventoryReservations, type MockT2InventorySession,
} from "./warehouseT2MockInventoryAvailability";
import { sameMockInventoryProduct } from "./warehouseT2MockInventory";

interface OperationTrace {
  readonly key: string;
  readonly loadId: string;
  readonly expectedVersion: number;
  readonly actorId: string;
  readonly occurredAt: string;
  readonly evidence: DispatchEvidence;
}

interface Placement {
  readonly lineId: string;
  readonly positionId: string;
  readonly expectedVersion: number;
}

type ReviewedManifest = readonly Pick<DispatchLine, "lineId" | "quantity" | "unit">[];
type AuthorizationCommand = OperationTrace & { readonly kind: "authorize"; readonly authorizationRef: string;
  readonly reviewed: ReviewedManifest };

export type MockDispatchCycleCommand =
  | (OperationTrace & { readonly kind: "prepare"; readonly fleet: MockT2FixedLoad })
  | (OperationTrace & { readonly kind: "close" })
  | (OperationTrace & { readonly kind: "reverse"; readonly reservationKeys: readonly string[]; readonly reason: string })
  | (OperationTrace & { readonly kind: "cancel"; readonly reason: string })
  | AuthorizationCommand
  | (OperationTrace & { readonly kind: "depart"; readonly placements: readonly Placement[] })
  | (OperationTrace & { readonly kind: "register_return"; readonly returnId: string; readonly departureId: string;
      readonly reason: string; readonly lines: readonly { readonly lineId: string; readonly quantity: number }[] })
  | (OperationTrace & { readonly kind: "receive_return"; readonly returnId: string; readonly receiptRef: string;
      readonly condition: string; readonly placements: readonly Placement[] });

export interface MockDispatchCyclePermissions {
  /** A MOCK policy supplied by the caller. No production role is implied. */
  readonly canAuthorize: (command: AuthorizationCommand, fleet: MockT2FixedLoad) => boolean;
}

type ReservationLine = NonNullable<ReturnType<typeof readActiveMockDispatchReservation>>["lines"][number];
type DispatchLine = ReservationLine & { readonly lineId: string; readonly reservationKey: string };

interface Authorization {
  readonly id: string;
  readonly reference: string;
  readonly actorId: string;
  readonly occurredAt: string;
  readonly evidence: DispatchEvidence;
  readonly loadVersion: number;
  readonly lines: readonly DispatchLine[];
}

interface ReturnRecord {
  readonly id: string;
  readonly departureId: string;
  readonly lines: readonly DispatchLine[];
  readonly registration: Extract<MockDispatchCycleCommand, { kind: "register_return" }>;
  readonly status: "registered" | "received";
  readonly receipt: Extract<MockDispatchCycleCommand, { kind: "receive_return" }> | null;
}

export interface MockDispatchCycleLoad {
  readonly fleet: MockT2FixedLoad;
  readonly phase: "preparing" | "closed" | "authorized" | "departed" | "cancelled";
  readonly version: number;
  readonly lastOccurredAt: string;
  readonly reservationKeys: readonly string[];
  readonly authorization: Authorization | null;
  readonly departureId: string | null;
  /** A return is registered until a physical receipt is recorded. A departed load remains historical. */
  readonly returns: ReadonlyMap<string, ReturnRecord>;
}

interface OperationRecord {
  readonly command: MockDispatchCycleCommand;
  readonly fingerprint: string;
  readonly loadVersion: number;
}

export interface MockDispatchCycle {
  readonly inventorySession: MockT2InventorySession;
  readonly loads: ReadonlyMap<string, MockDispatchCycleLoad>;
  readonly history: ReadonlyMap<string, OperationRecord>;
}

type CycleIssue = "invalid_command" | "load_missing" | "load_conflict" | "version_changed" | "invalid_phase"
  | "reservation_conflict" | "authorization_denied" | "idempotency_conflict" | "return_conflict"
  | "return_exceeds_departed" | "inventory_rejected";

type CycleResult =
  | { readonly status: "applied"; readonly cycle: MockDispatchCycle; readonly record: OperationRecord; readonly replayed: boolean }
  | { readonly status: "rejected"; readonly cycle: MockDispatchCycle; readonly issue: CycleIssue; readonly detail?: string };

const present = (value: string) => typeof value === "string" && value.trim().length > 0;
const unique = (ids: readonly string[]) => ids.every(present) && ids.length === new Set(ids).size;
const positive = (value: number) => Number.isSafeInteger(value) && value > 0;

export function createMockDispatchCycle(inventorySession: MockT2InventorySession): MockDispatchCycle {
  return { inventorySession, loads: new Map(), history: new Map() };
}

function manifest(ledger: MockDispatchAvailabilityLedger, keys: readonly string[]): DispatchLine[] | null {
  if (!keys.length || !unique(keys)) return null;
  const lines: DispatchLine[] = [];
  for (const key of keys) {
    const receipt = readActiveMockDispatchReservation(ledger, key);
    if (!receipt || ledger.departures?.has(key)) return null;
    receipt.lines.forEach((line, index) => lines.push({ ...line, reservationKey: key, lineId: JSON.stringify([key, index]) }));
  }
  return lines.length ? lines : null;
}

export function readMockDispatchAuthorizationManifest(cycle: MockDispatchCycle, loadId: string): ReviewedManifest | null {
  const load = cycle.loads.get(loadId);
  if (load?.phase !== "closed") return null;
  return manifest(cycle.inventorySession.ledger, load.reservationKeys)
    ?.map(({ lineId, quantity, unit }) => ({ lineId, quantity, unit })) ?? null;
}

function place(lines: readonly DispatchLine[], placements: readonly Placement[]) {
  if (lines.length !== placements.length || !unique(placements.map(item => item.lineId))) return null;
  const byId = new Map(placements.map(item => [item.lineId, item]));
  const result = lines.map(line => ({ line, placement: byId.get(line.lineId) }));
  if (result.some(item => !item.placement)) return null;
  return result;
}

function inventoryTrace(command: OperationTrace, reference: string) {
  return { id: JSON.stringify(["dispatch_cycle", command.key]), operationRef: reference, occurredAt: command.occurredAt,
    actor: { id: command.actorId, role: "warehouse_operator" as const }, evidence: command.evidence, origin: "mock_system" as const };
}

export function applyMockDispatchCycleCommand(
  cycle: MockDispatchCycle, command: MockDispatchCycleCommand, permissions: MockDispatchCyclePermissions,
): CycleResult {
  const reject = (issue: CycleIssue, detail?: string): CycleResult => ({ status: "rejected", cycle, issue, detail });
  if (!present(command.key) || !present(command.loadId) || !present(command.actorId)
    || !Number.isFinite(Date.parse(command.occurredAt))
    || !present(command.evidence?.reference) || !present(command.evidence?.version)) return reject("invalid_command");
  const fingerprint = JSON.stringify(command, (_key, value) => value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value);
  const previous = cycle.history.get(command.key);
  if (previous) return previous.fingerprint === fingerprint
    ? { status: "applied", cycle, record: previous, replayed: true } : reject("idempotency_conflict");

  const existing = cycle.loads.get(command.loadId);
  let session = cycle.inventorySession;
  function commit(load: MockDispatchCycleLoad): CycleResult {
    const record = { command: structuredClone(command), fingerprint, loadVersion: load.version };
    return { status: "applied", replayed: false, record, cycle: { inventorySession: session,
      loads: new Map(cycle.loads).set(command.loadId, load), history: new Map(cycle.history).set(command.key, record) } };
  }

  if (command.kind === "prepare") {
    if (existing) return reject("load_conflict");
    if (command.expectedVersion !== 0) return reject("version_changed");
    const { fleet } = command;
    const snapshot = session.ledger.snapshot;
    if (!fleet || fleet.id !== command.loadId || !sameMockT2FleetScope(fleet.scope, fleet.scope)
      || !present(fleet.scope.namespace) || !present(fleet.catalogRevision) || !present(fleet.code)
      || !fleet.resources.unit.active || !fleet.resources.driver.active || !(fleet.window.from < fleet.window.until)
      || (fleet.warnings.length > 0 && !fleet.overloadAcceptance)
      || snapshot.origin !== "mock" || fleet.demandSnapshot.origin !== "mock"
      || fleet.demandSnapshot.namespace !== snapshot.namespace || fleet.demandSnapshot.revision !== snapshot.revision) {
      return reject("invalid_command");
    }
    if (!manifest(session.ledger, fleet.reservationKeys)) return reject("reservation_conflict");
    for (const other of cycle.loads.values()) {
      if (fleet.reservationKeys.some(key => other.reservationKeys.includes(key))) return reject("reservation_conflict");
      const assigned = other.fleet.resources;
      const picked = fleet.resources;
      if (other.phase !== "cancelled" && sameMockT2FleetScope(fleet.scope, other.fleet.scope)
        && mockT2WindowsOverlap(fleet.window, other.fleet.window) && (
          assigned.unit.id === picked.unit.id || assigned.driver.id === picked.driver.id
          || (picked.trailer !== null && assigned.trailer?.id === picked.trailer.id))) return reject("load_conflict");
    }
    return commit({ fleet: structuredClone(fleet), phase: "preparing", version: 1, lastOccurredAt: command.occurredAt,
      reservationKeys: [...fleet.reservationKeys], authorization: null, departureId: null, returns: new Map() });
  }
  if (!existing) return reject("load_missing");
  if (existing.version !== command.expectedVersion) return reject("version_changed");
  if (Date.parse(command.occurredAt) < Date.parse(existing.lastOccurredAt)) return reject("invalid_command");
  const next = { ...existing, version: existing.version + 1, lastOccurredAt: command.occurredAt };

  switch (command.kind) {
    case "close":
      if (existing.phase !== "preparing") return reject("invalid_phase");
      if (!manifest(session.ledger, existing.reservationKeys)) return reject("reservation_conflict");
      return commit({ ...next, phase: "closed" });
    case "reverse":
    case "cancel": {
      if (existing.phase !== "preparing" && existing.phase !== "closed") return reject("invalid_phase");
      const keys = command.kind === "cancel" ? existing.reservationKeys : command.reservationKeys;
      if (!present(command.reason) || (command.kind === "reverse" && !keys.length) || !unique(keys)
        || keys.some(key => !existing.reservationKeys.includes(key))) return reject("reservation_conflict");
      let ledger = session.ledger;
      for (const key of keys) {
        const reversed = reverseMockDispatchReservation(ledger, key);
        if (reversed.status !== "reversed") return reject("reservation_conflict");
        ledger = reversed.ledger;
      }
      session = { ...session, ledger };
      return commit({ ...next, phase: command.kind === "cancel" ? "cancelled" : "preparing",
        reservationKeys: existing.reservationKeys.filter(key => !keys.includes(key)) });
    }
    case "authorize": {
      if (existing.phase !== "closed") return reject("invalid_phase");
      if (!present(command.authorizationRef)) return reject("invalid_command");
      const lines = manifest(session.ledger, existing.reservationKeys);
      if (!lines) return reject("reservation_conflict");
      const reviewed = new Map(command.reviewed.map(line => [line.lineId, line]));
      if (command.reviewed.length !== lines.length || reviewed.size !== lines.length || lines.some(line => {
        const approved = reviewed.get(line.lineId);
        return !approved || approved.quantity !== line.quantity || approved.unit !== line.unit;
      })) return reject("reservation_conflict");
      if (!permissions.canAuthorize(command, existing.fleet)) return reject("authorization_denied");
      const ledger = transitionMockDispatchReservations(session.ledger, existing.reservationKeys, command.key, "authorize");
      if (!ledger) return reject("reservation_conflict");
      session = { ...session, ledger };
      const authorization = structuredClone({ id: command.key, reference: command.authorizationRef,
        actorId: command.actorId, occurredAt: command.occurredAt, evidence: command.evidence, loadVersion: next.version, lines });
      return commit({ ...next, phase: "authorized", authorization });
    }
    case "depart": {
      const authorization = existing.authorization;
      if (existing.phase !== "authorized" || !authorization) return reject("invalid_phase");
      const placements = place(authorization.lines, command.placements);
      if (!placements) return reject("invalid_command");
      const event = {
        ...inventoryTrace(command, authorization.reference), kind: "dispatch_exit" as const, authorizationId: authorization.id,
        reservationKeys: existing.reservationKeys,
        lines: placements.map(({ line, placement }) => ({ positionId: placement.positionId, expectedVersion: placement.expectedVersion,
          quantity: line.quantity, availability: line.availability })),
      };
      const applied = dispatchMockT2InventoryReservations(session, event);
      if (applied.status === "rejected") return reject("inventory_rejected", applied.issue);
      session = applied.session;
      return commit({ ...next, phase: "departed", departureId: event.id });
    }
    case "register_return": {
      if (existing.phase !== "departed" || command.departureId !== existing.departureId || !existing.authorization) {
        return reject("invalid_phase");
      }
      if (!present(command.returnId) || !present(command.reason) || !command.lines.length
        || !unique(command.lines.map(line => line.lineId))) return reject("invalid_command");
      if ([...cycle.loads.values()].some(load => load.returns.has(command.returnId))) return reject("return_conflict");
      const authorized = new Map(existing.authorization.lines.map(line => [line.lineId, line]));
      const recognized = new Map<string, number>();
      for (const record of existing.returns.values()) {
        for (const line of record.lines) recognized.set(line.lineId, (recognized.get(line.lineId) ?? 0) + line.quantity);
      }
      const returned: DispatchLine[] = [];
      for (const line of command.lines) {
        const original = authorized.get(line.lineId);
        if (!original || !positive(line.quantity) || line.quantity > original.quantity - (recognized.get(line.lineId) ?? 0)) {
          return reject("return_exceeds_departed");
        }
        returned.push({ ...original, quantity: line.quantity });
      }
      const record: ReturnRecord = { id: command.returnId, departureId: command.departureId, lines: returned,
        registration: structuredClone(command), status: "registered", receipt: null };
      return commit({ ...next, returns: new Map(existing.returns).set(record.id, record) });
    }
    case "receive_return": {
      if (existing.phase !== "departed") return reject("invalid_phase");
      const record = existing.returns.get(command.returnId);
      if (!record || record.receipt) return reject("return_conflict");
      const placements = place(record.lines, command.placements);
      if (!placements || !present(command.receiptRef) || !present(command.condition)) return reject("invalid_command");
      if ([...cycle.loads.values()].some(load => [...load.returns.values()].some(item => item.receipt?.receiptRef === command.receiptRef))) {
        return reject("return_conflict");
      }
      for (const { line, placement } of placements) {
        const position = session.inventory.positions.get(placement.positionId);
        const product = [...session.ledger.balances.values()].find(balance =>
          balance.ref.id === line.availability.id && balance.ref.scope === line.availability.scope);
        if (!position || !product || !sameMockInventoryProduct(product, position.product)) {
          return reject("inventory_rejected", "incompatible_return_position");
        }
      }
      const applied = applyMockT2InventorySessionEvent(session, {
        ...inventoryTrace(command, command.receiptRef), kind: "return_receipt", departureId: record.departureId, returnId: record.id,
        lines: placements.map(({ line, placement }) => ({ positionId: placement.positionId, expectedVersion: placement.expectedVersion,
          quantity: line.quantity, returnedLineId: line.lineId })),
      });
      if (applied.status === "rejected") return reject("inventory_rejected", applied.issue);
      session = applied.session;
      return commit({ ...next, returns: new Map(existing.returns).set(record.id,
        { ...record, status: "received", receipt: structuredClone(command) }) });
    }
  }
}
