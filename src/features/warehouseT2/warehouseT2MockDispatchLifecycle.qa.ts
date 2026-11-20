import assert from "node:assert/strict";
import { test } from "node:test";
import { projectWarehouseT2Dispatch } from "./warehouseT2DispatchProjection";
import { projectWarehouseT2SalesOrdersForQa } from "./warehouseT2SalesOrderQaProjection";
import { createMockT2FleetCatalog } from "./warehouseT2MockFleet";
import { fixMockT2Load } from "./warehouseT2MockFleetLoad";
import { readMockDispatchBalances } from "./warehouseT2SharedAvailabilityLedger";
import { createMockT2InventorySession, dispatchMockT2InventoryReservations, readMockT2InventoryAvailability, reserveMockT2Inventory,
  reverseMockT2InventoryReservation } from "./warehouseT2MockInventoryAvailability";
import { applyMockDispatchCycleCommand, createMockDispatchCycle, readMockDispatchAuthorizationManifest,
  type MockDispatchCycleCommand, type MockDispatchCycle, type MockDispatchCyclePermissions } from "./warehouseT2MockDispatchLifecycle";

const evidence = { reference: "MOCK-DOCUMENTO", version: "MOCK-R1" };
const snapshot = { origin: "mock", namespace: "MOCK-CICLO-T2", revision: "MOCK-R1" } as const;
const product = { supplierId: "MOCK-PROVEEDOR", productId: "MOCK-PRODUCTO", variantId: "MOCK-ROJA", unit: "UND" } as const;
const stock = { id: "MOCK-STOCK", location: { kind: "stock" as const, id: "ALMACEN-MOCK" },
  product, originRef: "MOCK-RECEPCION", opening: { quantity: 20, evidence } };
const temporary = { ...stock, id: "MOCK-TEMPORAL", location: { kind: "temporary" as const, id: "TEMPORAL-MOCK" },
  opening: { quantity: 0, evidence } };
const availability = { scope: "MOCK-T2", id: "MOCK-GRUPO" };
const orders = ["A", "B"];
const demand = (id: string) => ({ namespace: snapshot.namespace, externalOrderId: "MOCK-O-" + id,
  externalLineId: "MOCK-L-" + id, field: "quantity" as const });
const raw = projectWarehouseT2SalesOrdersForQa(
  orders.map(id => ({ id: demand(id).externalOrderId, fields: { Title: id, cliente: "MOCK", Estado_venta: "Confirmado" } })),
  orders.map(id => ({ id: demand(id).externalLineId, fields: { Title: id, cliente: "MOCK", Producto0: "MOCK-GALLINA",
    Proveedor: product.supplierId, Ave: "H", unidades: "UND", cantidad: 10 } })),
);
const projection = projectWarehouseT2Dispatch(raw, snapshot, {
  snapshot, suppliers: [{ literal: product.supplierId, supplierId: product.supplierId, evidence }],
  lines: raw.orders.flatMap(order => order.lines.map(line => ({
    externalOrderId: order.technicalIdentity.externalId, externalLineId: line.externalLineId, labels: line, evidence,
    ...product, sex: "female", units: { quantity: "UND" }, basis: { confirmed: "total" },
  }))),
});
const scope = { origin: "mock", program: "T2", namespace: "FLOTA-MOCK" } as const;
const truck = { id: "MOCK-CAMION", kind: "truck", code: "MOCK-T2-U1", label: "Camión MOCK", active: true, revision: "MOCK-R1",
  nominal: { crates: { value: 8, evidence }, kilograms: null } } as const;
const fleet = createMockT2FleetCatalog({
  scope, revision: "MOCK-R1", units: [truck], trailers: [], drivers: [
    { id: "MOCK-CHOFER", code: "MOCK-T2-C1", label: "Chofer MOCK", active: true, revision: "MOCK-R1" },
  ], assignments: [{ id: "MOCK-ENLACE", revision: "MOCK-R1", unitId: truck.id, driverId: "MOCK-CHOFER", trailerId: null,
    assignedBy: "MOCK-PROGRAMADOR", validity: { from: 0, until: null, evidence } }], compatibility: [],
});
function fixture() {
  let session = createMockT2InventorySession(projection, availability.scope, [stock, temporary], [{
    id: availability.id, members: [{ positionId: stock.id, eligibility: "eligible" }, { positionId: temporary.id, eligibility: "excluded" }],
  }], orders.map(id => ({ demand: demand(id), availability })));
  for (const [id, quantity, expectedAvailabilityVersion] of [["A", 6, 0], ["B", 4, 1]] as const) {
    const reserved = reserveMockT2Inventory(session, { key: id, snapshot, lines: [{
      demand: demand(id), availability, quantity, unit: "UND", expectedDemandVersion: 0, expectedAvailabilityVersion,
    }] });
    assert.equal(reserved.outcome.status, "confirmed");
    session = reserved.session;
  }
  return createMockDispatchCycle(session);
}
function fleetLoad(id: string, reservationKeys: string[], from = 100) {
  const fixed = fixMockT2Load(fleet, [], { id, code: "MOCK-CARGA-" + id, unit: { ...scope, id: truck.id },
    window: { from, until: from + 100, evidence }, demandSnapshot: snapshot, reservationKeys, groups: [], loadWeight: null });
  assert.equal(fixed.status, "fixed");
  return fixed.load;
}
const trace = (key: string, expectedVersion: number, loadId = "ONE") => ({
  key, expectedVersion, loadId, actorId: "MOCK-ACTOR", occurredAt: "2026-11-20T00:00:00Z", evidence,
});
const permission: MockDispatchCyclePermissions = { canAuthorize: command => command.authorizationRef.startsWith("MOCK-PERMISO-") };
function apply(cycle: MockDispatchCycle, command: MockDispatchCycleCommand) {
  const result = applyMockDispatchCycleCommand(cycle, command, permission);
  assert.equal(result.status, "applied");
  return result;
}
function reject(cycle: MockDispatchCycle, command: MockDispatchCycleCommand, issue: string) {
  const result = applyMockDispatchCycleCommand(cycle, command, permission);
  assert.equal(result.status, "rejected");
  assert.equal(result.issue, issue);
  assert.equal(result.cycle, cycle);
  return result;
}
const prepare = (cycle: MockDispatchCycle, keys = orders, id = "ONE", from = 100) => apply(cycle, {
  ...trace("PREP-" + id, 0, id), kind: "prepare", fleet: fleetLoad(id, keys, from),
}).cycle;
const close = (cycle: MockDispatchCycle) => apply(cycle, { ...trace("CLOSE", 1), kind: "close" }).cycle;
function authorize(cycle: MockDispatchCycle, key = "AUTH"): Extract<MockDispatchCycleCommand, { kind: "authorize" }> {
  return { ...trace(key, 2), kind: "authorize", authorizationRef: "MOCK-PERMISO-AUTH",
    reviewed: readMockDispatchAuthorizationManifest(cycle, "ONE") };
}
const place = (key: string, expectedVersion = 0, positionId = stock.id) => ({
  lineId: JSON.stringify([key, 0]), expectedVersion, positionId,
});
function leave(cycle = close(prepare(fixture())), keys = orders) {
  const authorized = apply(cycle, authorize(cycle)).cycle;
  return apply(authorized, { ...trace("DEPART", 3), kind: "depart", placements: keys.map(id => place(id)) }).cycle;
}
const offer = (cycle: MockDispatchCycle) => readMockT2InventoryAvailability(cycle.inventorySession, availability);
const pending = (cycle: MockDispatchCycle, id: string) => readMockDispatchBalances(cycle.inventorySession.ledger, demand(id)).pending.remaining;
function register(cycle: MockDispatchCycle, id: string, expectedVersion: number, lines: readonly [string, number][]) {
  return { ...trace("REGISTER-" + id, expectedVersion), kind: "register_return" as const, returnId: id,
    departureId: cycle.loads.get("ONE").departureId, reason: "MOCK-CANCELACION",
    lines: lines.map(([key, quantity]) => ({ lineId: place(key).lineId, quantity })) };
}
const receive = (id: string, expectedVersion: number, placements: readonly ReturnType<typeof place>[]) =>
  ({ ...trace("RECEIVE-" + id, expectedVersion), kind: "receive_return" as const, returnId: id,
    receiptRef: "MOCK-RECIBO-" + id, condition: "Recepción física MOCK acreditada", placements });

test("asigna recibos B2 a una carga y cierra sin autorizar ni alterar saldos", () => {
  const base = fixture();
  const preparing = prepare(base);
  const closed = close(preparing);
  assert.equal(preparing.loads.get("ONE").phase, "preparing");
  assert.equal(closed.loads.get("ONE").phase, "closed");
  assert.equal(closed.loads.get("ONE").authorization, null);
  assert.equal(closed.inventorySession, base.inventorySession);
  assert.deepEqual(readMockDispatchAuthorizationManifest(closed, "ONE").map(line => [line.quantity, line.unit]), [[6, "UND"], [4, "UND"]]);
  reject(closed, { ...trace("CLOSE-MISSING", 1, "MISSING"), kind: "close" }, "load_missing");
  reject(preparing, { ...trace("PREP-OTHER", 0, "OTHER"), kind: "prepare", fleet: fleetLoad("OTHER", ["A"], 200) }, "reservation_conflict");
});

test("deshacer antes de autorizar es idempotente y no altera otra carga del mismo camión", () => {
  const first = prepare(fixture(), ["A"]);
  const sequential = prepare(first, ["B"], "TWO", 200);
  const command = { ...trace("UNDO-A", 1), kind: "reverse" as const, reservationKeys: ["A"], reason: "MOCK-REVERSION" };
  const reversed = apply(sequential, command).cycle;
  assert.equal(reversed.loads.get("TWO"), sequential.loads.get("TWO"));
  assert.equal(reversed.loads.get("ONE").fleet, sequential.loads.get("ONE").fleet);
  assert.equal(pending(reversed, "A"), 10);
  assert.equal(pending(reversed, "B"), 6);
  assert.equal(offer(reversed).net, 16);
  assert.equal(offer(reversed).physical, 20);
  assert.equal(apply(reversed, command).cycle, reversed);
  reject(reversed, { ...command, key: "UNDO-AGAIN", expectedVersion: 2 }, "reservation_conflict");
});

test("una carga cerrada se puede revertir y conserva el cierre histórico", () => {
  const closed = close(prepare(fixture()));
  const reversed = apply(closed, { ...trace("UNDO-B", 2), kind: "reverse", reservationKeys: ["B"], reason: "MOCK" }).cycle;
  assert.equal(reversed.loads.get("ONE").phase, "preparing");
  assert.equal(reversed.history.get("CLOSE").command.kind, "close");
  assert.equal(pending(reversed, "B"), 10);
  assert.equal(offer(reversed).reserved, 6);
  reject(reversed, authorize(closed), "version_changed");
  const cancelled = apply(reversed, { ...trace("CANCEL", 3), kind: "cancel", reason: "MOCK" }).cycle;
  assert.equal(cancelled.loads.get("ONE").phase, "cancelled");
  assert.equal(pending(cancelled, "A"), 10);
  assert.equal(offer(cancelled).net, 20);
});

test("autorizar exige permiso, revisión exacta del manifiesto y versión vigente", () => {
  const closed = close(prepare(fixture()));
  const command = authorize(closed);
  reject(closed, { ...command, expectedVersion: 1 }, "version_changed");
  reject(closed, { ...command, authorizationRef: "DENIED" }, "authorization_denied");
  reject(closed, { ...command, reviewed: [{ ...command.reviewed[0], quantity: 7 }, command.reviewed[1]] }, "reservation_conflict");
  const allowed = apply(closed, command).cycle;
  const load = allowed.loads.get("ONE");
  assert.equal(load.phase, "authorized");
  assert.equal(load.authorization.actorId, command.actorId);
  assert.equal(load.authorization.reference, command.authorizationRef);
  assert.equal(load.authorization.loadVersion, 3);
  assert.equal(load.fleet, closed.loads.get("ONE").fleet);
  assert.deepEqual(offer(allowed), offer(closed));
});

test("la autorización y su clave son únicas; el bloqueo se aplica también a B2", () => {
  const closed = close(prepare(fixture()));
  const command = authorize(closed);
  const allowed = apply(closed, command).cycle;
  assert.equal(apply(allowed, command).replayed, true);
  reject(allowed, { ...command, authorizationRef: "MOCK-PERMISO-OTRO" }, "idempotency_conflict");
  reject(allowed, { ...command, key: "AUTH-NEW", expectedVersion: 3 }, "invalid_phase");
  reject(allowed, { ...trace("UNDO", 3), kind: "reverse", reservationKeys: ["A"], reason: "MOCK" }, "invalid_phase");
  reject(allowed, { ...trace("CANCEL", 3), kind: "cancel", reason: "MOCK" }, "invalid_phase");
  const direct = reverseMockT2InventoryReservation(allowed.inventorySession, "A");
  assert.equal(direct.status, "departure_locked");
  assert.equal(direct.session, allowed.inventorySession);
  reject(allowed, register(allowed, "EARLY", 3, [["A", 1]]), "invalid_phase");
});

test("salir descarga existencia y consume reservas sin descontar disponible dos veces ni reabrir demanda", () => {
  const closed = close(prepare(fixture(), ["A"]));
  const departed = leave(closed, ["A"]);
  assert.equal(departed.loads.get("ONE").phase, "departed");
  assert.equal(offer(departed).physical, 14);
  assert.equal(offer(departed).reserved, 4);
  assert.equal(offer(departed).net, 10);
  assert.equal(pending(departed, "A"), 4);
  assert.equal(pending(departed, "B"), 6);
  assert.equal(departed.inventorySession.inventory.history.get(departed.loads.get("ONE").departureId).event.kind, "dispatch_exit");
  const replay = apply(departed, { ...trace("DEPART", 3), kind: "depart", placements: [place("A")] });
  assert.equal(replay.cycle, departed);
  assert.equal(replay.replayed, true);
  reject(departed, { ...trace("OTHER-EXIT", 4), kind: "depart", placements: [place("A", 1)] }, "invalid_phase");
});

test("una devolución parcial registrada conserva cantidades nativas y no aumenta el stock", () => {
  const departed = leave();
  const registered = apply(departed, register(departed, "RT-1", 4, [["A", 2]])).cycle;
  const returned = registered.loads.get("ONE").returns.get("RT-1");
  assert.equal(returned.status, "registered");
  assert.equal(returned.departureId, departed.loads.get("ONE").departureId);
  assert.deepEqual(returned.lines.map(line => [line.demand, line.quantity, line.unit]), [[demand("A"), 2, "UND"]]);
  assert.equal(returned.registration.reason, "MOCK-CANCELACION");
  assert.equal(returned.receipt, null);
  assert.equal(registered.inventorySession, departed.inventorySession);
  assert.equal(registered.loads.get("ONE").phase, "departed");
  assert.equal(registered.loads.get("ONE").authorization, departed.loads.get("ONE").authorization);
});

test("recepción acreditada suma stock una vez y conserva la salida y el pendiente", () => {
  const departed = leave();
  const registered = apply(departed, register(departed, "RT-1", 4, [["A", 2]])).cycle;
  const command = receive("RT-1", 5, [place("A", 1)]);
  const received = apply(registered, command).cycle;
  assert.equal(offer(received).physical, 12);
  assert.equal(offer(received).net, 12);
  assert.equal(pending(received, "A"), 4);
  const load = received.loads.get("ONE");
  assert.equal(load.returns.get("RT-1").status, "received");
  assert.equal(load.returns.get("RT-1").receipt.receiptRef, command.receiptRef);
  assert.equal(load.departureId, departed.loads.get("ONE").departureId);
  assert.equal(received.inventorySession.inventory.history.get(load.departureId),
    departed.inventorySession.inventory.history.get(load.departureId));
  assert.equal(apply(received, command).cycle, received);
  reject(received, { ...command, key: "RECEIVE-AGAIN", expectedVersion: 6 }, "return_conflict");
});

test("devolución completa restituye físicamente todo sin reabrir los pedidos", () => {
  const departed = leave();
  const record = register(departed, "COMPLETE", 4, [["A", 6], ["B", 4]]);
  const registered = apply(departed, record).cycle;
  const received = apply(registered, receive("COMPLETE", 5, [place("A", 1), place("B", 1)])).cycle;
  assert.deepEqual([offer(received).physical, offer(received).reserved, offer(received).net], [20, 0, 20]);
  assert.deepEqual([pending(received, "A"), pending(received, "B")], [4, 6]);
  assert.equal(apply(received, record).cycle, received);
  reject(received, register(received, "EXCESS", 6, [["A", 1]]), "return_exceeds_departed");
});

test("devoluciones reconocidas pendientes y recibidas limitan el total, y la identidad no se reutiliza", () => {
  const departed = leave();
  const partial = register(departed, "PART", 4, [["A", 3]]);
  const registered = apply(departed, partial).cycle;
  reject(registered, { ...partial, lines: [{ lineId: place("A").lineId, quantity: 2 }] }, "idempotency_conflict");
  reject(registered, { ...partial, key: "NEW-KEY", expectedVersion: 5 }, "return_conflict");
  reject(registered, register(registered, "EXCESS", 5, [["A", 4]]), "return_exceeds_departed");
  const received = apply(registered, receive("PART", 5, [place("A", 1)])).cycle;
  reject(received, register(received, "EXCESS-AFTER-RECEIPT", 6, [["A", 4]]), "return_exceeds_departed");
  assert.equal(offer(received).physical, 13);
});

test("recepción física en temporal excluido aumenta existencia sin volverla automáticamente reservable", () => {
  const departed = leave();
  const registered = apply(departed, register(departed, "TEMP", 4, [["B", 4]])).cycle;
  const received = apply(registered, receive("TEMP", 5, [place("B", 0, temporary.id)])).cycle;
  assert.deepEqual([offer(received).physical, offer(received).eligible, offer(received).net], [14, 10, 10]);
  assert.equal(received.inventorySession.inventory.positions.get(temporary.id).physical, 4);
});

test("versiones o lotes inválidos rechazan todo el cambio en reversión, salida y recepción", () => {
  const preparing = prepare(fixture());
  reject(preparing, { ...trace("UNDO-BATCH", 1), kind: "reverse", reservationKeys: ["A", "MISSING"], reason: "MOCK" },
    "reservation_conflict");
  assert.equal(pending(preparing, "A"), 4);
  const closed = close(preparing);
  const authorized = apply(closed, authorize(closed)).cycle;
  const exit = { ...trace("DEPART", 3), kind: "depart" as const, placements: [place("A"), place("B", 1)] };
  assert.equal(reject(authorized, exit, "inventory_rejected").detail, "version_changed");
  assert.equal(offer(authorized).reserved, 10);
  assert.equal(authorized.inventorySession.inventory.history.size, 0);
  const departed = apply(authorized, { ...exit, placements: [place("A"), place("B")] }).cycle;
  const registered = apply(departed, register(departed, "BATCH", 4, [["A", 1], ["B", 1]])).cycle;
  reject(registered, receive("BATCH", 4, [place("A", 1), place("B", 1)]), "version_changed");
  assert.equal(reject(registered, receive("BATCH", 5, [place("A", 1), place("B", 0)]), "inventory_rejected").detail, "version_changed");
  assert.equal(registered.loads.get("ONE").returns.get("BATCH").status, "registered");
  assert.equal(offer(registered).physical, 10);
  assert.equal(registered.inventorySession.inventory.history.size, 1);
});

test("el puente de inventario no permite consumir solo parte de los recibos autorizados", () => {
  const closed = close(prepare(fixture()));
  const authorized = apply(closed, authorize(closed)).cycle;
  const rejected = dispatchMockT2InventoryReservations(authorized.inventorySession, {
    id: "MOCK-EXIT-SUBSET", operationRef: "MOCK-PERMISO-AUTH", occurredAt: trace("X", 3).occurredAt,
    actor: { id: "MOCK-ACTOR", role: "warehouse_operator" }, evidence, kind: "dispatch_exit", origin: "mock_system",
    authorizationId: "AUTH", reservationKeys: ["A"], lines: [{ positionId: stock.id, expectedVersion: 0, quantity: 6, availability }],
  });
  assert.equal(rejected.status, "rejected");
  assert.equal(rejected.session, authorized.inventorySession);
  assert.deepEqual([offer(authorized).physical, offer(authorized).reserved, offer(authorized).net], [20, 10, 10]);
});
