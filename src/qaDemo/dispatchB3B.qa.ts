import assert from "node:assert/strict";
import { test } from "node:test";
import { b3bFleet } from "./dispatchB3BFixtures";
import { b3bReducer, createB3BState, inspectB3B, type B3BAction, type B3BState } from "./dispatchB3BModel";

function run(start: B3BState, ...actions: B3BAction[]) {
  return actions.reduce(b3bReducer, start);
}
const enter = (value: string): B3BAction => ({ type: "amount", value });
const reserve = (state: B3BState) => run(state, { type: "reserve", serial: state.serial });
const load = (state: B3BState) => state.cycle.loads.get(state.selectedLoadId!)!;
const scope = (state: B3BState) => ({ loadId: state.selectedLoadId!, version: load(state).version });
const inventory = (state: B3BState) => {
  const { physical, reserved, net } = inspectB3B(state).inventory;
  return [physical, reserved, net];
};
function prepare(quantity = "25") { return reserve(run(createB3BState(), enter(quantity))); }
function close(state: B3BState) { return run(state, { type: "close", ...scope(state) }); }
function authorize(state: B3BState) { return run(state, { type: "authorize", permit: true, ...scope(state) }); }
function depart(state: B3BState) { return run(state, { type: "depart", ...scope(state) }); }

test("reserva el pedido completo que cabe con una sola transacción y bloquea un clic repetido", () => {
  const start = run(createB3BState(), { type: "mode", mode: "whole" });
  const result = reserve(start);
  assert.deepEqual(inventory(result), [30, 25, 5]);
  assert.equal(load(result).fleet.calculated.crates, 3);
  assert.equal(load(result).fleet.resources.driver.label, "Ana QA");
  assert.equal(inspectB3B(result).pending.remaining, 0);
  assert.equal(run(result, { type: "reserve", serial: start.serial }), result);
});

test("el pedido completo de varias líneas conserva Gallina Doble y Pollo Hembra en unidades nativas", () => {
  const draft = run(createB3BState(), { type: "source", lineKey: "L03" }, { type: "mode", mode: "whole" });
  const view = inspectB3B(draft);
  assert.deepEqual(view.entries.map(row => [row.row.line.product.value, row.row.line.variant.value, row.row.component.unit]), [
    ["POLLO", "HEMBRA", "UND"], ["GALLINA", "DOBLE", "JABAS"],
  ]);
  const result = reserve(draft);
  assert.equal(load(result).fleet.calculated.crates, 4);
  const authorized = authorize(close(result));
  assert.deepEqual(load(authorized).authorization!.lines.map(line => [line.quantity, line.unit]), [[12, "UND"], [2, "JABAS"]]);
  const departed = depart(authorized);
  const returned = run(departed, { type: "register_full_return", reason: "QA", ...scope(departed) });
  const record = [...load(returned).returns.values()][0];
  assert.deepEqual(record.lines.map(line => [line.quantity, line.unit]), [[12, "UND"], [2, "JABAS"]]);
  assert.equal(record.status, "registered");
  const received = run(returned, { type: "receive_return", returnId: record.id, destination: "stock", ...scope(returned) });
  assert.deepEqual(inventory(received), [18, 0, 18]);
  assert.deepEqual(inventory(run(received, { type: "source", lineKey: "L04" })), [5, 0, 5]);
});

test("dos pedidos compiten, recibir aumenta existencia y una vista desactualizada conserva su cantidad", () => {
  const draft = run(prepare(), { type: "source", lineKey: "L02" }, enter("6"));
  assert.equal(inspectB3B(draft).inventory.state, "insufficient");
  assert.equal(reserve(draft).cycle, draft.cycle);
  const received = run(draft, { type: "receive_stock" });
  assert.deepEqual(inventory(received), [42, 25, 17]);
  assert.equal(received.draft.amount, "6");
  assert.equal(inspectB3B(received).stale, true);
  assert.equal(reserve(received).cycle, received.cycle);
  const reserved = reserve(run(received, { type: "refresh" }));
  assert.deepEqual(inventory(reserved), [42, 31, 11]);
  assert.equal(inspectB3B(reserved).pending.remaining, 10);
});

test("usa densidad acreditada y la sobrecarga exige aceptación; cancelar no compromete stock", () => {
  const draft = run(createB3BState(), { type: "unit", unitId: b3bFleet.units[1].id }, enter("25"));
  const view = inspectB3B(draft);
  assert.equal(view.loadDraft.groups[0].status, "calculated");
  assert.equal(view.loadDraft.groups[0].appliedDensity?.birdsPerCrate, 12);
  assert.equal(reserve(draft).cycle, draft.cycle);
  assert.deepEqual(inventory(run(draft, { type: "discard" })), [30, 0, 30]);
  const accepted = run(draft, { type: "accept_overload", checked: true });
  assert.equal(inspectB3B(accepted).canReserve, true);
  assert.equal(inspectB3B(run(accepted, enter("24"))).accepted, false);
  const result = reserve(accepted);
  assert.equal(load(result).fleet.resources.driver.label, "Luis QA");
  assert.equal(load(result).fleet.warnings[0].excess, 1);
});

test("cierre, permiso, reintento de autorización, salida y recepción conservan el pendiente", () => {
  const closed = close(prepare("24"));
  assert.equal(load(closed).phase, "closed");
  assert.equal(run(closed, { type: "authorize", permit: false, ...scope(closed) }).cycle, closed.cycle);
  const authorized = authorize(closed);
  assert.equal(load(authorized).phase, "authorized");
  assert.equal(run(authorized, { type: "undo", ...scope(authorized) }).cycle, authorized.cycle);
  assert.equal(run(authorized, { type: "authorize", permit: true, ...scope(closed) }).cycle, authorized.cycle);
  const replay = run(authorized, { type: "replay" });
  assert.match(replay.notice, /idempotente/);
  assert.equal(replay.cycle, authorized.cycle);
  const departed = depart(authorized);
  assert.deepEqual(inventory(departed), [6, 0, 6]);
  const lineId = load(departed).authorization!.lines[0].lineId;
  const invalid = run(departed, { type: "register_return", lineId, amount: "30", reason: "QA", ...scope(departed) });
  assert.equal(invalid.cycle, departed.cycle);
  const returned = run(departed, { type: "register_return", lineId, amount: "3", reason: "QA", ...scope(departed) });
  assert.deepEqual(inventory(returned), [6, 0, 6]);
  const returnId = [...load(returned).returns.keys()][0];
  const received = run(returned, { type: "receive_return", returnId, destination: "stock", ...scope(returned) });
  assert.deepEqual(inventory(received), [9, 0, 9]);
  assert.equal(inspectB3B(received).pending.remaining, 1);
  assert.equal(run(received, { type: "replay" }).cycle, received.cycle);
});

test("deshacer una carga cerrada restituye antes de autorizar y una carga cancelada conserva historial", () => {
  const closed = close(prepare("8"));
  const reversed = run(closed, { type: "undo", ...scope(closed) });
  assert.deepEqual(inventory(reversed), [30, 0, 30]);
  assert.equal(load(reversed).phase, "preparing");
  assert.equal(inspectB3B(reversed).pending.remaining, 25);
  const cancelled = run(reversed, { type: "cancel", ...scope(reversed) });
  assert.equal(load(cancelled).phase, "cancelled");
  assert.equal(cancelled.cycle.history.size, 4);
});

test("un saldo desconocido conserva la cantidad y un lote incompleto no abre carga ni reserva", () => {
  const draft = run(createB3BState(), { type: "source", lineKey: "L05" }, enter("4"));
  const result = reserve(draft);
  assert.equal(inspectB3B(result).inventory.state, "unknown");
  assert.equal(result.draft.amount, "4");
  assert.equal(result.cycle, draft.cycle);
  assert.equal(result.cycle.loads.size, 0);
  const authorized = authorize(close(prepare("5")));
  const session = authorized.cycle.inventorySession;
  const position = session.inventory.positions.get("STOCK-roja")!;
  const bad = { ...authorized, cycle: { ...authorized.cycle, inventorySession: { ...session, inventory: { ...session.inventory,
    positions: new Map(session.inventory.positions).set(position.id, { ...position, physical: 1 }),
  } } } };
  const rejected = depart(bad);
  assert.equal(rejected.cycle, bad.cycle);
  assert.equal(load(rejected).phase, "authorized");
  assert.equal(offerPhysical(rejected), 1);
});

function offerPhysical(state: B3BState) {
  return state.cycle.inventorySession.inventory.positions.get("STOCK-roja")!.physical;
}
