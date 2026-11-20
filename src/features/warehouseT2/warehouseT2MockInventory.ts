import type { DispatchEvidence } from "./warehouseT2DispatchProjection";
import type { MockDispatchAvailability } from "./warehouseT2SharedAvailabilityLedger";

export type MockInventoryProduct = Pick<MockDispatchAvailability, "supplierId" | "productId" | "variantId" | "unit">;

export interface MockInventoryPosition {
  readonly id: string;
  readonly location: { readonly kind: "temporary" | "stock"; readonly id: string };
  readonly product: MockInventoryProduct;
  readonly originRef: string;
  readonly lotRef?: string;
  readonly opening: { readonly quantity: number; readonly evidence: DispatchEvidence } | null;
}

interface PositionBalance extends MockInventoryPosition {
  readonly physical: number | null;
  readonly version: number;
}

interface EventTrace {
  readonly id: string;
  readonly operationRef: string;
  readonly occurredAt: string;
  readonly actor: { readonly id: string; readonly role: "system" | "warehouse_operator" | "dispatch_chief" };
  readonly evidence: DispatchEvidence;
}

interface PositionVersion {
  readonly positionId: string;
  readonly expectedVersion: number;
}

interface ExpectedLine {
  readonly lineRef: string;
  readonly product: MockInventoryProduct;
  readonly quantity: number;
}

export type MockInventoryEvent =
  | (EventTrace & { readonly kind: "purchase_planned" | "arrival_reported"; readonly origin: "mock_system";
      readonly purchaseRef: string; readonly lines: readonly ExpectedLine[] })
  | (EventTrace & { readonly kind: "receipt"; readonly origin: "mock_system"; readonly arrivalRef?: string;
      readonly lines: readonly (PositionVersion & { readonly receiptLineRef: string; readonly quantity: number })[] })
  | (EventTrace & { readonly kind: "transfer"; readonly origin: "mock_system";
      readonly lines: readonly { readonly from: PositionVersion; readonly to: PositionVersion; readonly quantity: number }[] })
  | (EventTrace & { readonly kind: "adjustment"; readonly origin: "mock_manual"; readonly reason: string;
      readonly approval: DispatchEvidence; readonly lines: readonly (PositionVersion & { readonly delta: number })[] })
  | MockInventoryDispatchExit | MockInventoryReturnReceipt;

export interface MockInventoryDispatchExit extends EventTrace {
  readonly kind: "dispatch_exit";
  readonly origin: "mock_system";
  readonly authorizationId: string;
  readonly reservationKeys: readonly string[];
  readonly lines: readonly (PositionVersion & { readonly quantity: number })[];
}

export interface MockInventoryReturnReceipt extends EventTrace {
  readonly kind: "return_receipt";
  readonly origin: "mock_system";
  readonly departureId: string;
  readonly returnId: string;
  readonly lines: readonly (PositionVersion & { readonly quantity: number; readonly returnedLineId: string })[];
}

export interface MockInventoryChange {
  readonly positionId: string;
  readonly product: MockInventoryProduct;
  readonly location: MockInventoryPosition["location"];
  readonly originRef: string;
  readonly lotRef?: string;
  readonly before: number;
  readonly after: number;
  readonly previousVersion: number;
  readonly version: number;
}

interface InventoryRecord {
  readonly event: MockInventoryEvent;
  readonly changes: readonly MockInventoryChange[];
  readonly fingerprint: string;
}

export interface MockT2Inventory {
  readonly scope: string;
  readonly positions: ReadonlyMap<string, PositionBalance>;
  readonly history: ReadonlyMap<string, InventoryRecord>;
  readonly receivedLines: ReadonlySet<string>;
}

export type MockInventoryIssue = "invalid_event" | "unauthorized_adjustment" | "idempotency_conflict"
  | "duplicate_receipt" | "unknown_position" | "unknown_balance" | "version_changed"
  | "incompatible_transfer" | "insufficient_physical" | "invalid_quantity";

export type MockInventoryEventResult =
  | { readonly status: "applied"; readonly inventory: MockT2Inventory; readonly record: InventoryRecord; readonly replayed: boolean }
  | { readonly status: "rejected"; readonly inventory: MockT2Inventory; readonly issue: MockInventoryIssue; readonly line?: number };

const present = (value: string) => typeof value === "string" && value.trim().length > 0;
const hasEvidence = (value: DispatchEvidence) => !!value && present(value.reference) && present(value.version);
const nonnegative = (value: number) => Number.isSafeInteger(value) && value >= 0;
const positive = (value: number) => nonnegative(value) && value > 0;
const validProduct = (product: MockInventoryProduct) => present(product.supplierId) && present(product.productId)
  && (product.variantId === null || present(product.variantId)) && ["UND", "JABAS", "KG"].includes(product.unit);

export const sameMockInventoryProduct = (a: MockInventoryProduct, b: MockInventoryProduct) =>
  a.supplierId === b.supplierId && a.productId === b.productId && a.variantId === b.variantId && a.unit === b.unit;

export function createMockT2Inventory(scope: string, opening: readonly MockInventoryPosition[]): MockT2Inventory {
  if (!present(scope)) throw new Error("Falta el ámbito del inventario MOCK.");
  const positions = new Map<string, PositionBalance>();
  for (const position of opening) {
    if (!present(position.id) || positions.has(position.id) || !present(position.location.id)
      || !["temporary", "stock"].includes(position.location.kind) || !validProduct(position.product)
      || !present(position.originRef) || (position.lotRef !== undefined && !present(position.lotRef))
      || (position.opening && (!nonnegative(position.opening.quantity) || !hasEvidence(position.opening.evidence)))) {
      throw new Error("Posición inicial de inventario MOCK inválida o duplicada.");
    }
    positions.set(position.id, { ...structuredClone(position), physical: position.opening?.quantity ?? null, version: 0 });
  }
  return { scope, positions, history: new Map(), receivedLines: new Set() };
}

function fingerprint(event: MockInventoryEvent) {
  return JSON.stringify(event, (_key, value) => value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
    : value);
}

/** Stages an entire event on copies, including receipt identity and per-position revisions. */
export function applyMockT2InventoryEvent(inventory: MockT2Inventory, event: MockInventoryEvent): MockInventoryEventResult {
  const reject = (issue: MockInventoryIssue, line?: number): MockInventoryEventResult => ({ status: "rejected", inventory, issue, line });
  if (!present(event.id)) return reject("invalid_event");
  const content = fingerprint(event);
  const previous = inventory.history.get(event.id);
  if (previous) return previous.fingerprint === content
    ? { status: "applied", inventory, record: previous, replayed: true }
    : reject("idempotency_conflict");

  if (!present(event.operationRef) || !present(event.actor.id) || !Number.isFinite(Date.parse(event.occurredAt))
    || !hasEvidence(event.evidence) || !event.lines.length) return reject("invalid_event");
  if (event.kind === "adjustment") {
    if (event.origin !== "mock_manual" || event.actor.role !== "dispatch_chief"
      || !present(event.reason) || !hasEvidence(event.approval)) return reject("unauthorized_adjustment");
  } else if (event.origin !== "mock_system" || !["system", "warehouse_operator", "dispatch_chief"].includes(event.actor.role)) {
    return reject("invalid_event");
  }
  const arrival = event.kind === "receipt" && event.arrivalRef !== undefined
    ? inventory.history.get(event.arrivalRef)?.event : undefined;
  if (event.kind === "receipt" && event.arrivalRef !== undefined && arrival?.kind !== "arrival_reported") {
    return reject("invalid_event");
  }

  const pending = new Map<string, number>();
  const receipts = new Set(inventory.receivedLines);
  function positionIssue(target: PositionVersion): MockInventoryIssue | null {
    const position = inventory.positions.get(target.positionId);
    if (!position) return "unknown_position";
    if (position.version !== target.expectedVersion) return "version_changed";
    return position.physical === null ? "unknown_balance" : null;
  }
  function stage(target: PositionVersion, delta: number): MockInventoryIssue | null {
    const issue = positionIssue(target);
    if (issue) return issue;
    const current = pending.get(target.positionId) ?? inventory.positions.get(target.positionId)!.physical!;
    const next = current + delta;
    if (next < 0) return "insufficient_physical";
    if (!nonnegative(next)) return "invalid_quantity";
    pending.set(target.positionId, next);
    return null;
  }

  switch (event.kind) {
    case "purchase_planned":
    case "arrival_reported":
      if (!present(event.purchaseRef) || event.lines.some(line =>
        !present(line.lineRef) || !validProduct(line.product) || !positive(line.quantity))) return reject("invalid_event");
      break;
    case "receipt":
      for (const [index, line] of event.lines.entries()) {
        if (!present(line.receiptLineRef) || !positive(line.quantity)) return reject("invalid_quantity", index);
        if (receipts.has(line.receiptLineRef)) return reject("duplicate_receipt", index);
        const issue = stage(line, line.quantity);
        if (issue) return reject(issue, index);
        const target = inventory.positions.get(line.positionId)!;
        if (arrival?.kind === "arrival_reported" && (arrival.purchaseRef !== target.originRef
          || !arrival.lines.some(expected => sameMockInventoryProduct(expected.product, target.product)))) {
          return reject("invalid_event", index);
        }
        receipts.add(line.receiptLineRef);
      }
      break;
    case "transfer":
      for (const [index, line] of event.lines.entries()) {
        if (!positive(line.quantity)) return reject("invalid_quantity", index);
        const issue = positionIssue(line.from) ?? positionIssue(line.to);
        if (issue) return reject(issue, index);
        const from = inventory.positions.get(line.from.positionId)!;
        const to = inventory.positions.get(line.to.positionId)!;
        if (from.id === to.id || (from.location.id === to.location.id && from.location.kind === to.location.kind)
          || !sameMockInventoryProduct(from.product, to.product) || from.originRef !== to.originRef || from.lotRef !== to.lotRef) {
          return reject("incompatible_transfer", index);
        }
        const staged = stage(line.from, -line.quantity) ?? stage(line.to, line.quantity);
        if (staged) return reject(staged, index);
      }
      break;
    case "adjustment":
      for (const [index, line] of event.lines.entries()) {
        if (!Number.isSafeInteger(line.delta) || line.delta === 0) return reject("invalid_quantity", index);
        const issue = stage(line, line.delta);
        if (issue) return reject(issue, index);
      }
      break;
    case "dispatch_exit":
    case "return_receipt": {
      const outbound = event.kind === "dispatch_exit";
      if (outbound ? !present(event.authorizationId) || !event.reservationKeys.length
        : !present(event.departureId) || !present(event.returnId)) return reject("invalid_event");
      if (event.kind === "return_receipt") {
        if (inventory.history.get(event.departureId)?.event.kind !== "dispatch_exit") return reject("invalid_event");
        if (event.lines.some(line => !present(line.returnedLineId))) return reject("invalid_event");
        if ([...inventory.history.values()].some(({ event: previous }) =>
          previous.kind === "return_receipt" && previous.returnId === event.returnId)) return reject("duplicate_receipt");
      }
      for (const [index, line] of event.lines.entries()) {
        if (!positive(line.quantity)) return reject("invalid_quantity", index);
        const issue = stage(line, outbound ? -line.quantity : line.quantity);
        if (issue) return reject(issue, index);
      }
      break;
    }
    default:
      return reject("invalid_event");
  }

  const positions = new Map(inventory.positions);
  const changes: MockInventoryChange[] = [];
  for (const [positionId, after] of pending) {
    const current = positions.get(positionId)!;
    const version = current.version + 1;
    positions.set(positionId, { ...current, physical: after, version });
    changes.push({ positionId, product: current.product, location: current.location,
      originRef: current.originRef, lotRef: current.lotRef, before: current.physical!, after,
      previousVersion: current.version, version });
  }
  const record = { event: structuredClone(event), changes, fingerprint: content };
  const history = new Map(inventory.history).set(event.id, record);
  return { status: "applied", inventory: { ...inventory, positions, history, receivedLines: receipts }, record, replayed: false };
}
