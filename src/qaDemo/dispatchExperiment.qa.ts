import assert from "node:assert/strict";
import { test } from "node:test";
import { experimentOrders } from "./dispatchExperimentFixtures";
import {
  createDispatchExperiment, dispatchExperimentReducer as reduce, experimentReservations, inspectDispatchExperiment as view,
} from "./dispatchExperimentModel";
import { createBoardLedger, boardTruckLoad } from "../features/warehouseT2/warehouseT2BoardLedger";

const choose = (state: ReturnType<typeof createDispatchExperiment>, order: number, component = 0) =>
  reduce(state, { type: "source", key: experimentOrders[order - 1].options[component].key });
const amount = (state: ReturnType<typeof createDispatchExperiment>, value: string) => reduce(state, { type: "amount", value });
const approve = (state: ReturnType<typeof createDispatchExperiment>) => reduce(state, { type: "accept_capacity", checked: true });
const balances = (state: ReturnType<typeof createDispatchExperiment>) => {
  const current = view(state).balances;
  return [current?.pending.remaining, current?.availability.remaining];
};

test("reserva parcial B3-A se confirma una sola vez y no modifica el tablero de etapa A", () => {
  const board = createBoardLedger();
  assert(experimentOrders.every(order => !board.lines.some(line => line.orderId === order.id)));
  assert(!board.truckIds.includes(view(createDispatchExperiment()).truck.id));
  const draft = amount(createDispatchExperiment(), "2");
  assert.equal(view(draft).canConfirm, true);
  assert.deepEqual(balances(draft), [6, 6]);
  const confirmed = reduce(draft, { type: "confirm" });
  assert.deepEqual(balances(confirmed), [4, 4]);
  assert.equal(view(confirmed).load, 2);
  assert.equal(experimentReservations(confirmed).length, 1);
  assert.equal(reduce(confirmed, { type: "confirm" }), confirmed);
  assert.equal(boardTruckLoad(board, "mock-t2-01"), 0);
  assert.deepEqual(board.allocations, []);
});

test("dos pedidos comparten saldo, sin recorte automático de la cantidad", () => {
  const initial = amount(createDispatchExperiment(), "4");
  assert.equal(view(initial).excess, 1);
  assert.equal(view(initial).canConfirm, false);
  const confirmed = reduce(approve(initial), { type: "confirm" });
  assert.deepEqual(balances(confirmed), [2, 2]);
  const second = amount(choose(confirmed, 2), "4");
  assert.deepEqual(balances(second), [6, 2]);
  assert.equal(view(approve(second)).canConfirm, false);
  assert.equal(second.draft.amount, "4");
  assert.equal(reduce(second, { type: "confirm" }), second);
});

test("revisar una versión cambiada conserva cantidad y exige repetir la aceptación de capacidad", () => {
  const draft = approve(amount(createDispatchExperiment(), "4"));
  const changed = reduce(draft, { type: "compete" });
  assert.equal(view(changed).changed, true);
  assert.equal(view(changed).canConfirm, false);
  assert.deepEqual(balances(changed), [6, 5]);
  assert.equal(changed.draft.amount, "4");
  assert.equal(reduce(changed, { type: "confirm" }), changed);
  const reviewed = reduce(changed, { type: "refresh" });
  assert.equal(reviewed.draft.amount, "4");
  assert.equal(view(reviewed).changed, false);
  assert.equal(view(reviewed).accepted, false);
  assert.equal(view(approve(reviewed)).canConfirm, true);
  assert.equal(view(amount(approve(reviewed), "5")).accepted, false);
});

test("cancelar y deshacer mantienen el ledger como única fuente de cantidades", () => {
  const draft = amount(createDispatchExperiment(), "2");
  const canceled = reduce(draft, { type: "cancel" });
  assert.equal(canceled.ledger, draft.ledger);
  assert.equal(canceled.draft.amount, "");
  const committed = reduce(draft, { type: "confirm" });
  const key = experimentReservations(committed)[0].key;
  const undone = reduce(committed, { type: "undo", key });
  assert.equal(experimentReservations(undone).length, 0);
  assert.deepEqual(balances(undone), [6, 6]);
  assert.equal(view(undone).load, 0);
  assert.equal(reduce(undone, { type: "undo", key }), undone);
});

test("QA bloquea saldo cero, desconocido, proveedor o producto ambiguo y factor pendiente", () => {
  const state = createDispatchExperiment();
  const unknown = view(amount(choose(state, 4), "1"));
  assert.equal(unknown.balances?.availability.state, "unknown");
  assert.equal(unknown.canConfirm, false);
  const supplier = view(amount(choose(state, 5), "1"));
  assert.equal(supplier.source.line.supplier.state, "ambiguous");
  assert.equal(supplier.canConfirm, false);
  const product = view(amount(choose(state, 6), "1"));
  assert.equal(product.source.line.product.state, "ambiguous");
  assert.equal(product.canConfirm, false);
  const factor = view(amount(choose(state, 7), "1"));
  assert.equal(factor.balances?.availability.state, "positive");
  assert.equal(factor.factor, null);
  assert.equal(factor.canConfirm, false);
  const zero = view(amount(choose(state, 8), "1"));
  assert.equal(zero.balances?.availability.state, "zero");
  assert.equal(zero.canConfirm, false);
});

test("Gallina mantiene un componente y el pollo particionado conserva Hembra y Macho", () => {
  const state = createDispatchExperiment();
  const gallina = view(state).source;
  assert.equal(gallina.line.original.femaleQuantity, 6);
  assert.deepEqual(gallina.line.demand.confirmed.components, [{ field: "quantity", quantity: 6, unit: "JABAS" }]);
  const female = amount(choose(state, 3), "2");
  assert.equal(view(female).source.demand?.field, "femaleQuantity");
  assert.deepEqual(balances(female), [4, 4]);
  const committed = reduce(female, { type: "confirm" });
  assert.deepEqual(balances(committed), [2, 2]);
  const male = choose(committed, 3, 1);
  assert.equal(view(male).source.demand?.field, "maleQuantity");
  assert.deepEqual(balances(male), [5, 5]);
  assert.equal(view(male).load, 0.5);
});
