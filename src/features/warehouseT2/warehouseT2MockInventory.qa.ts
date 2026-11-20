import assert from "node:assert/strict";
import { test } from "node:test";
import { projectWarehouseT2Dispatch } from "./warehouseT2DispatchProjection";
import { projectWarehouseT2SalesOrdersForQa } from "./warehouseT2SalesOrderQaProjection";
import { readMockDispatchBalances, type DispatchReservationRequest } from "./warehouseT2SharedAvailabilityLedger";
import type { MockInventoryEvent, MockInventoryPosition, MockInventoryProduct } from "./warehouseT2MockInventory";
import {
  applyMockT2InventorySessionEvent, createMockT2InventorySession, readMockT2InventoryAvailability,
  reserveMockT2Inventory, reverseMockT2InventoryReservation,
  type MockInventoryAvailabilityPool, type MockT2InventorySession,
} from "./warehouseT2MockInventoryAvailability";

const snapshot = { origin: "mock", namespace: "MOCK-T2-CUT2", revision: "MOCK-R1" } as const;
const scope = "MOCK-T2";
const evidence = { reference: "MOCK-DOCUMENTO", version: "MOCK-V1" };
const gallina: MockInventoryProduct = { supplierId: "MOCK-PROV-A", productId: "MOCK-GALLINA", variantId: "MOCK-ROJA", unit: "UND" };
const otherProvider = { ...gallina, supplierId: "MOCK-PROV-B" };
const otherProduct = { ...gallina, productId: "MOCK-POLLO", variantId: "MOCK-HEMBRA" };
const otherVariant = { ...gallina, variantId: "MOCK-DOBLE" };
const crates = { ...gallina, unit: "JABAS" } as const;
const commercialRows = [
  ["1", gallina], ["2", gallina], ["3", otherProvider], ["4", otherProduct], ["5", otherVariant], ["6", crates],
] as const;
const commercial = projectWarehouseT2SalesOrdersForQa(
  commercialRows.map(([id]) => ({ id: `MOCK-ORDER-${id}`,
    fields: { Title: `MOCK-ORDER-${id}`, cliente: "CLIENTE MOCK", Estado_venta: "Confirmado" } })),
  commercialRows.map(([id, product]) => ({ id: `MOCK-LINE-${id}`, fields: {
    Title: `MOCK-ORDER-${id}`, cliente: "CLIENTE MOCK", Proveedor: product.supplierId,
    Producto0: "Etiqueta MOCK compartida", Ave: "H", unidades: product.unit, cantidad: 50,
  } })),
);
const projection = projectWarehouseT2Dispatch(commercial, snapshot, {
  snapshot,
  suppliers: [gallina, otherProvider].map(({ supplierId }) => ({ literal: supplierId, supplierId, evidence })),
  lines: commercial.orders.flatMap(order => order.lines.map(line => {
    const product = commercialRows.find(([id]) => line.externalLineId === `MOCK-LINE-${id}`)[1];
    return { externalOrderId: order.technicalIdentity.externalId, externalLineId: line.externalLineId,
      labels: line, evidence, ...product, sex: "female" as const, units: { quantity: product.unit }, basis: { confirmed: "total" as const } };
  })),
});

const ref = (id = "POOL-A") => ({ scope, id });
const refDemand = (id: string) => ({ namespace: snapshot.namespace, externalOrderId: `MOCK-ORDER-${id}`,
  externalLineId: `MOCK-LINE-${id}`, field: "quantity" as const });
const position = (id: string, quantity: number | null, kind: MockInventoryPosition["location"]["kind"] = "stock",
  product = gallina): MockInventoryPosition => ({
  id, location: { kind, id: `MOCK-${kind}` }, product, originRef: "MOCK-PURCHASE", lotRef: "MOCK-LOT",
  opening: quantity === null ? null : { quantity, evidence },
});
const stockPool: MockInventoryAvailabilityPool = { id: ref().id, members: [{ positionId: "STOCK", eligibility: "eligible" }] };
const bindings = ["1", "2"].map(id => ({ demand: refDemand(id), availability: ref() }));
const fixture = (stock = 0, temporal = 0) =>
  createMockT2InventorySession(projection, scope, [position("STOCK", stock), position("TEMP", temporal, "temporary")], [stockPool], bindings);

const trace = (id: string) => ({ id, operationRef: `MOCK-OP-${id}`, occurredAt: "2026-11-20T00:00:00Z",
  actor: { id: "MOCK-ACTOR", role: "system" as const }, evidence, origin: "mock_system" as const });
const expectedLine = { lineRef: "MOCK-LINE-EXPECTED", product: gallina, quantity: 10 };
const positionAt = (positionId: string, expectedVersion = 0) => ({ positionId, expectedVersion });
const receipt = (id: string, quantity: number, positionId = "STOCK", expectedVersion = 0): Extract<MockInventoryEvent, { kind: "receipt" }> => ({
  ...trace(id), kind: "receipt", lines: [{ ...positionAt(positionId, expectedVersion), receiptLineRef: "MOCK-RECEIPT-LINE-01", quantity }],
});
const adjustment = (id: string, delta: number, expectedVersion = 0): Extract<MockInventoryEvent, { kind: "adjustment" }> => ({
  ...trace(id), kind: "adjustment", origin: "mock_manual", actor: { id: "MOCK-CHIEF", role: "dispatch_chief" },
  reason: "Conteo MOCK acreditado", approval: { reference: "MOCK-APPROVAL", version: "MOCK-R1" },
  lines: [{ ...positionAt("STOCK", expectedVersion), delta }],
});
function move(session: MockT2InventorySession, event: MockInventoryEvent) {
  const result = applyMockT2InventorySessionEvent(session, event);
  assert.equal(result.status, "applied");
  return result;
}
function offer(session: MockT2InventorySession, quantity?: number, pool = ref()) {
  return readMockT2InventoryAvailability(session, pool, quantity);
}
function request(session: MockT2InventorySession, id: string, key: string, quantity: number): DispatchReservationRequest {
  const demand = refDemand(id);
  const view = readMockDispatchBalances(session.ledger, demand);
  assert.ok(view && "version" in view.availability);
  return { key, snapshot, lines: [{ demand, availability: view.availability.ref, unit: view.pending.unit, quantity,
    expectedDemandVersion: view.pending.version, expectedAvailabilityVersion: view.availability.version }] };
}

test("compra programada y llegada mantienen stock y disponibilidad en cero", () => {
  const start = fixture();
  const purchase = move(start, { ...trace("MOCK-PURCHASE-1"), kind: "purchase_planned", purchaseRef: "MOCK-PURCHASE", lines: [expectedLine] });
  const arrival = move(purchase.session, { ...trace("MOCK-ARRIVAL-1"), kind: "arrival_reported", purchaseRef: "MOCK-PURCHASE", lines: [expectedLine] });
  assert.equal(purchase.record.changes.length, 0);
  assert.equal(arrival.record.changes.length, 0);
  assert.equal(arrival.session.inventory.history.size, 2);
  assert.equal(arrival.session.ledger, start.ledger);
  assert.deepEqual(offer(arrival.session), { physical: 0, eligible: 0, reserved: 0, net: 0, version: 0, state: "zero" });
});

test("recepción con evidencia aumenta existencia una sola vez y conserva la traza y las versiones", () => {
  const arrival = move(fixture(), { ...trace("MOCK-ARRIVED"), kind: "arrival_reported", purchaseRef: "MOCK-PURCHASE", lines: [expectedLine] });
  const event = { ...receipt("MOCK-RECEIVED", 10), arrivalRef: "MOCK-ARRIVED" };
  const received = move(arrival.session, event);
  assert.equal(offer(received.session).physical, 10);
  assert.equal(offer(received.session).net, 10);
  assert.equal(received.record.event.operationRef, event.operationRef);
  assert.deepEqual(received.record.changes, [{ positionId: "STOCK", product: gallina, location: { kind: "stock", id: "MOCK-stock" },
    originRef: "MOCK-PURCHASE", lotRef: "MOCK-LOT", before: 0, after: 10, previousVersion: 0, version: 1 }]);
  const replay = move(received.session, { ...event, id: event.id });
  assert.equal(replay.session, received.session);
  assert.equal(replay.replayed, true);
  assert.equal(replay.record, received.record);
  const duplicate = applyMockT2InventorySessionEvent(received.session, receipt("MOCK-NEW-EVENT", 10, "STOCK", 1));
  assert.equal(duplicate.status, "rejected");
  assert.equal(duplicate.issue, "duplicate_receipt");
  assert.equal(duplicate.session, received.session);
  const conflict = applyMockT2InventorySessionEvent(received.session, receipt(event.id, 11));
  assert.equal(conflict.status, "rejected");
  assert.equal(conflict.issue, "idempotency_conflict");
});

test("rechaza una recepción que referencia otra compra o una identidad incompatible con la llegada", () => {
  const start = fixture();
  const arrivals = [
    { purchaseRef: "MOCK-OTHER-PURCHASE", lines: [expectedLine] },
    { purchaseRef: "MOCK-PURCHASE", lines: [{ ...expectedLine, product: crates }] },
  ];
  for (const entry of arrivals) {
    const arrival = move(start, { ...trace("MOCK-ARRIVAL"), kind: "arrival_reported", ...entry }).session;
    const result = applyMockT2InventorySessionEvent(arrival, { ...receipt("MOCK-RECEIPT", 10), arrivalRef: "MOCK-ARRIVAL" });
    assert.equal(result.status, "rejected");
    assert.equal(result.issue, "invalid_event");
    assert.equal(result.session, arrival);
    assert.equal(result.session.inventory.receivedLines.size, 0);
  }
});

test("traslada 10 UND de temporal a stock y preserva el total y el origen", () => {
  const start = fixture(4, 10);
  const result = move(start, { ...trace("MOCK-MOVE"), kind: "transfer",
    lines: [{ from: positionAt("TEMP"), to: positionAt("STOCK"), quantity: 10 }] });
  const total = (session: MockT2InventorySession) => [...session.inventory.positions.values()].reduce((sum, row) => sum + row.physical, 0);
  assert.equal(total(start), 14);
  assert.equal(total(result.session), 14);
  assert.equal(result.session.inventory.positions.get("TEMP").physical, 0);
  assert.equal(offer(result.session).net, 14);
  assert.deepEqual(result.record.changes.map(row => [row.location.kind, row.before, row.after, row.originRef]),
    [["temporary", 10, 0, "MOCK-PURCHASE"], ["stock", 4, 14, "MOCK-PURCHASE"]]);
});

test("el ajuste autorizado conserva actor, motivo, evidencia y saldos", () => {
  const event = adjustment("MOCK-ADJ", -3);
  const applied = move(fixture(8), event);
  assert.equal(offer(applied.session).net, 5);
  assert.deepEqual(applied.record.event, event);
  assert.equal(applied.record.changes[0].before, 8);
  assert.equal(applied.record.changes[0].after, 5);
  assert.equal(move(applied.session, event).session, applied.session);
});

test("rechaza el ajuste con rol, motivo o evidencia insuficientes", () => {
  const start = fixture(8);
  const event = adjustment("MOCK-ADJ", 2);
  for (const candidate of [{ ...event, actor: trace("a").actor }, { ...event, reason: " " },
    { ...event, approval: { ...evidence, version: "" } }]) {
    const rejected = applyMockT2InventorySessionEvent(start, candidate);
    assert.equal(rejected.status, "rejected");
    assert.equal(rejected.issue, "unauthorized_adjustment");
    assert.equal(rejected.session, start);
  }
});

test("dos pedidos compiten por saldo; reproyección y reversión descuentan o restituyen una sola vez", () => {
  const start = fixture(7);
  const first = request(start, "1", "MOCK-RES-A", 4);
  const reserved = reserveMockT2Inventory(start, first);
  assert.equal(reserved.outcome.status, "confirmed");
  assert.equal(reserved.session.inventory, start.inventory);
  assert.deepEqual(offer(reserved.session, 4), { physical: 7, eligible: 7, reserved: 4, net: 3, version: 1, state: "insufficient" });
  const rejected = reserveMockT2Inventory(reserved.session, request(reserved.session, "2", "MOCK-RES-B", 4));
  assert.equal(rejected.outcome.status, "rejected");
  assert.ok(rejected.outcome.issues.some(issue => issue.code === "insufficient_availability" && issue.requested === 4));
  const received = move(rejected.session, receipt("MOCK-RECEIVED-WITH-RESERVE", 2)).session;
  assert.deepEqual(offer(received), { physical: 9, eligible: 9, reserved: 4, net: 5, version: 2, state: "positive" });
  assert.equal(readMockDispatchBalances(received.ledger, refDemand("1")).pending.remaining, 46);
  assert.equal(reserveMockT2Inventory(received, first).session, received);
  const reversed = reverseMockT2InventoryReservation(received, first.key);
  assert.equal(reversed.status, "reversed");
  assert.equal(reversed.session.inventory, received.inventory);
  assert.equal(readMockDispatchBalances(reversed.session.ledger, refDemand("1")).pending.remaining, 50);
  assert.deepEqual(offer(reversed.session), { physical: 9, eligible: 9, reserved: 0, net: 9, version: 3, state: "positive" });
  assert.equal(reverseMockT2InventoryReservation(reversed.session, first.key).session, reversed.session);
  assert.equal(reserveMockT2Inventory(reversed.session, first).session, reversed.session);
});

test("mantiene explícita la elegibilidad temporal y diferencia existencia desconocida de cero acreditado", () => {
  const locations = [position("STOCK", 0), position("TEMP", 10, "temporary"), position("UNKNOWN", null)];
  const withTemporal = (eligibility: "pending" | "excluded" | "eligible") =>
    createMockT2InventorySession(projection, scope, locations, [
      { ...stockPool, members: [...stockPool.members, { positionId: "TEMP", eligibility }] },
      { id: "POOL-UNKNOWN", members: [{ positionId: "UNKNOWN", eligibility: "eligible" }] },
    ], bindings);
  assert.deepEqual(offer(withTemporal("pending")), { physical: 10, eligible: null, reserved: 0, net: null, version: 0, state: "unknown" });
  assert.deepEqual(offer(withTemporal("excluded")), { physical: 10, eligible: 0, reserved: 0, net: 0, version: 0, state: "zero" });
  assert.equal(offer(withTemporal("eligible")).net, 10);
  const unknown = withTemporal("pending");
  assert.deepEqual(offer(unknown, undefined, ref("POOL-UNKNOWN")),
    { physical: null, eligible: null, reserved: 0, net: null, version: 0, state: "unknown" });
  assert.equal(readMockDispatchBalances(unknown.ledger, refDemand("1")).availability.state, "unknown");
  const invalidReceipt = applyMockT2InventorySessionEvent(unknown, receipt("MOCK-UNKNOWN-RECEIPT", 3, "UNKNOWN"));
  assert.equal(invalidReceipt.status, "rejected");
  assert.equal(invalidReceipt.issue, "unknown_balance");
});

test("separa proveedor, producto, variante y unidad aunque coincidan etiquetas comerciales", () => {
  const products = [gallina, otherProvider, otherProduct, otherVariant, crates];
  const pools = products.map((_, index) => ({ id: `POOL-${index}`, members: [{ positionId: `POS-${index}`, eligibility: "eligible" as const }] }));
  const ids = ["1", "3", "4", "5", "6"];
  const start = createMockT2InventorySession(projection, scope,
    products.map((product, index) => position(`POS-${index}`, index + 5, "stock", product)), pools,
    ids.map((id, index) => ({ demand: refDemand(id), availability: ref(`POOL-${index}`) })));
  const reserved = reserveMockT2Inventory(start, request(start, "1", "MOCK-RES-A", 3));
  assert.equal(reserved.outcome.status, "confirmed");
  assert.deepEqual(pools.map(pool => offer(reserved.session, undefined, ref(pool.id)).net), [2, 6, 7, 8, 9]);
});

test("rechaza mezclar UND con JABAS y reutilizar posiciones en grupos de disponibilidad", () => {
  const positions = [position("STOCK", 5), position("TEMP", 5, "temporary", crates)];
  const start = createMockT2InventorySession(projection, scope, positions, [stockPool], bindings);
  const result = applyMockT2InventorySessionEvent(start, { ...trace("MOCK-MOVE"), kind: "transfer",
    lines: [{ from: positionAt("TEMP"), to: positionAt("STOCK"), quantity: 1 }] });
  assert.equal(result.status, "rejected");
  assert.equal(result.issue, "incompatible_transfer");
  assert.equal(result.session, start);
  assert.throws(() => createMockT2InventorySession(projection, scope, positions, [
    { ...stockPool, members: [...stockPool.members, { positionId: "TEMP", eligibility: "eligible" }] },
  ], bindings), /incompatible/);
  assert.throws(() => createMockT2InventorySession(projection, scope, positions, [stockPool, { ...stockPool, id: "POOL-DUP" }], bindings), /duplicada/);
});

test("un movimiento inválido deja todo el lote intacto, incluido el índice de recepción", () => {
  const start = fixture(4, 10);
  const received = receipt("MOCK-BATCH", 3);
  const partial = applyMockT2InventorySessionEvent(start, {
    ...received, lines: [...received.lines, { ...positionAt("TEMP", 1), receiptLineRef: "MOCK-RECEIPT-LINE-02", quantity: 3 }],
  });
  assert.equal(partial.status, "rejected");
  assert.equal(partial.issue, "version_changed");
  assert.equal(partial.line, 1);
  assert.equal(partial.session, start);
  assert.equal(partial.session.inventory.receivedLines.size, 0);
  assert.equal(move(start, received).session.inventory.positions.get("STOCK").physical, 7);
  const transfer = applyMockT2InventorySessionEvent(start, { ...trace("MOCK-TRANSFER-BATCH"), kind: "transfer", lines: [
    { from: positionAt("TEMP"), to: positionAt("STOCK"), quantity: 3 },
    { from: positionAt("TEMP"), to: positionAt("STOCK"), quantity: 9 },
  ] });
  assert.equal(transfer.status, "rejected");
  assert.equal(transfer.issue, "insufficient_physical");
  assert.equal(transfer.session, start);
});

test("un ajuste que deja una reserva sin respaldo no cambia el historial ni el resto del lote", () => {
  const start = fixture(8, 3);
  const reserved = reserveMockT2Inventory(start, request(start, "1", "MOCK-RES", 7)).session;
  const event = adjustment("MOCK-ADJ", -2);
  const result = applyMockT2InventorySessionEvent(reserved, { ...event, lines: [
    { ...positionAt("TEMP"), delta: 4 }, ...event.lines,
  ] });
  assert.equal(result.status, "rejected");
  assert.equal(result.issue, "unbacked_reservations");
  assert.equal(result.session, reserved);
  assert.equal(result.session.inventory.history.size, 0);
  assert.equal(offer(result.session).net, 1);
});

test("versiones desactualizadas no aplican efectos; el reintento de B2 conserva su resultado", () => {
  const start = fixture(10);
  const proposal = request(start, "1", "MOCK-RES", 3);
  const updated = move(start, adjustment("MOCK-ADJ", -1)).session;
  const staleMovement = applyMockT2InventorySessionEvent(updated, adjustment("MOCK-OTHER-ADJ", 1));
  assert.equal(staleMovement.status, "rejected");
  assert.equal(staleMovement.issue, "version_changed");
  assert.equal(staleMovement.session, updated);
  const staleReserve = reserveMockT2Inventory(updated, proposal);
  assert.equal(staleReserve.outcome.status, "rejected");
  assert.ok(staleReserve.outcome.issues.some(issue => issue.code === "availability_changed"));
  const replay = reserveMockT2Inventory(staleReserve.session, proposal);
  assert.equal(replay.replayed, true);
  assert.equal(replay.session, staleReserve.session);
  assert.equal(offer(replay.session).net, 9);
});
