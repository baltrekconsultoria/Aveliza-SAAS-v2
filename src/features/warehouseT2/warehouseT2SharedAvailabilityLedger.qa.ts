import assert from "node:assert/strict";
import { test } from "node:test";
import { projectWarehouseT2Dispatch, type DispatchMapping, type DispatchSnapshotRef, type DispatchUnit } from "./warehouseT2DispatchProjection";
import { projectWarehouseT2SalesOrdersForQa } from "./warehouseT2SalesOrderQaProjection";
import {
  confirmMockDispatchReservation as confirm,
  createMockDispatchAvailabilityLedger,
  previewMockDispatchReservation as preview,
  readMockDispatchBalances as read,
  reverseMockDispatchReservation as reverse,
  type DispatchDemandRef,
  type DispatchReservationOutcome,
  type DispatchReservationRequest,
  type MockDispatchAvailability,
  type MockDispatchAvailabilityBinding,
  type MockDispatchAvailabilityLedger,
} from "./warehouseT2SharedAvailabilityLedger";

const snapshot: DispatchSnapshotRef = { origin: "mock", namespace: "sales-mock", revision: "B2-QA-1" };
const evidence = { reference: "B2 MOCK", version: snapshot.revision };
const product = { productId: "GALLINA-QA", supplierId: "PROV-A", variantId: "ROJA", unit: "UND" } as const;
const shared = { scope: "ALMACEN-QA-1", id: "COMMON" };
const sameIdOtherScope = { ...shared, scope: "ALMACEN-QA-2" };
const otherRef = { ...shared, id: "OTHER" };

const demand = (externalOrderId: string): DispatchDemandRef => ({
  namespace: snapshot.namespace,
  externalOrderId,
  externalLineId: `LINE-${externalOrderId}`,
  field: "quantity",
});
const [a, b, c, d, e, f, g, presale, unresolved] = ["A", "B", "C", "D", "E", "F", "G", "PRE", "PENDING"].map(demand);
const fixtureRows = [
  { ref: a, supplier: "A", variant: "ROJA", unit: "UND", productId: product.productId, quantity: 6 },
  { ref: b, supplier: "A", variant: "ROJA", unit: "UND", productId: product.productId, quantity: 6 },
  { ref: c, supplier: "B", variant: "ROJA", unit: "UND", productId: product.productId, quantity: 4 },
  { ref: d, supplier: "A", variant: "DOBLE", unit: "UND", productId: product.productId, quantity: 4 },
  { ref: e, supplier: "A", variant: "ROJA", unit: "JABAS", productId: product.productId, quantity: 4 },
  { ref: f, supplier: "A", variant: "ROJA", unit: "UND", productId: "OTHER-QA", quantity: 4 },
  { ref: g, supplier: "A", variant: "ROJA", unit: "UND", productId: product.productId, quantity: 4 },
  { ref: presale, supplier: "A", variant: "ROJA", unit: "UND", productId: product.productId, quantity: 4 },
  { ref: unresolved, supplier: "A", variant: "ROJA", unit: "UND", productId: product.productId, quantity: 4 },
] as const;
const commercial = projectWarehouseT2SalesOrdersForQa(
  fixtureRows.map(({ ref }) => ({
    id: ref.externalOrderId, fields: {
      Title: ref.externalOrderId, cliente: "Cliente QA", Estado_venta: ref === presale ? "Pre-venta" : "Confirmado",
    },
  })),
  fixtureRows.map(({ ref, supplier, unit, quantity }) => ({
    id: ref.externalLineId, fields: {
      Title: ref.externalOrderId, cliente: "Cliente QA", Proveedor: supplier,
      Producto0: "Gallina QA", Ave: "QA", unidades: unit, cantidad: quantity, cantidadhembra: quantity, Cantidad_confirmada: 20,
    },
  })),
);
const mapping: DispatchMapping = {
  snapshot,
  suppliers: ["A", "B"].map(literal => ({ literal, supplierId: `PROV-${literal}`, evidence })),
  lines: fixtureRows.map(({ ref, productId, variant, supplier, unit }) => ({
    ...ref, evidence, labels: { supplierName: supplier, productName: "Gallina QA", birdType: "QA", unit },
    productId, variantId: ref === unresolved ? undefined : variant, units: { quantity: unit, presaleQuantity: unit },
    basis: { confirmed: "total", presale: "total" },
  })),
};
const projection = projectWarehouseT2Dispatch(commercial, snapshot, mapping);
const bind = (demand: DispatchDemandRef, availability = shared): MockDispatchAvailabilityBinding => ({ demand, availability });
const baseStock: MockDispatchAvailability = { ref: shared, ...product, quantity: 6 };
const create = (stock: readonly MockDispatchAvailability[] = [baseStock], bindings = [bind(a), bind(b)]) =>
  createMockDispatchAvailabilityLedger(projection, stock, bindings);

function line(ledger: MockDispatchAvailabilityLedger, demand: DispatchDemandRef, quantity: number) {
  const view = read(ledger, demand);
  assert(view);
  const stock = view.availability;
  return {
    demand, quantity, unit: view.pending.unit,
    availability: stock.state === "unmatched" ? shared : stock.ref,
    expectedDemandVersion: view.pending.version,
    expectedAvailabilityVersion: stock.state === "unmatched" ? 0 : stock.version,
  };
}
const request = (key: string, ...lines: DispatchReservationRequest["lines"]): DispatchReservationRequest => ({ key, snapshot, lines });
function rejected(outcome: DispatchReservationOutcome | ReturnType<typeof preview>) {
  assert.equal(outcome.status, "rejected");
  return outcome.issues;
}
const remaining = (ledger: MockDispatchAvailabilityLedger, ref: DispatchDemandRef) => {
  const view = read(ledger, ref);
  return [view?.pending.remaining, view?.availability.remaining];
};

test("dos pedidos compiten por 6 UND: confirmar 4 deja 2 y rechaza las 4 siguientes", () => {
  const ledger = create();
  const first = request("first", line(ledger, a, 4));
  const second = request("second", line(ledger, b, 4));
  const applied = confirm(ledger, first);
  assert.equal(applied.outcome.status, "confirmed");
  assert.deepEqual(remaining(ledger, a), [6, 6], "input ledger remains unchanged");
  assert.deepEqual(remaining(applied.ledger, a), [2, 2]);
  assert.deepEqual(remaining(applied.ledger, b), [6, 2]);
  const denied = confirm(applied.ledger, second);
  assert.deepEqual(rejected(denied.outcome), [
    { code: "availability_changed", demand: b },
    { code: "insufficient_availability", availability: shared, requested: 4, remaining: 2 },
  ]);
  assert.equal(second.lines[0].quantity, 4);
  assert.equal(denied.ledger.demands, applied.ledger.demands);
  assert.equal(denied.ledger.balances, applied.ledger.balances);
  const refreshed = confirm(denied.ledger, request("refreshed", line(denied.ledger, b, 4)));
  assert.deepEqual(rejected(refreshed.outcome).map(issue => issue.code), ["insufficient_availability"]);
  assert.deepEqual(remaining(refreshed.ledger, b), [6, 2]);
  const restored = reverse(refreshed.ledger, first.key).ledger;
  assert.deepEqual(remaining(restored, a), [6, 6]);
  assert.deepEqual(remaining(restored, b), [6, 6]);
});

test("versiones desactualizadas invalidan la propuesta aunque todavía quepa", () => {
  const ledger = create();
  const oldA = request("old-a", line(ledger, a, 1));
  const oldB = request("old-b", line(ledger, b, 1));
  const next = confirm(ledger, request("update", line(ledger, a, 1))).ledger;
  assert.deepEqual(rejected(confirm(next, oldA).outcome).map(issue => issue.code), ["demand_changed", "availability_changed"]);
  assert.deepEqual(rejected(confirm(next, oldB).outcome).map(issue => issue.code), ["availability_changed"]);
  assert.deepEqual(rejected(confirm(next, { ...oldB, snapshot: { ...snapshot, revision: "prior" } }).outcome), [{ code: "snapshot_changed" }]);
  const sameSizes = reverse(next, "update").ledger;
  assert.deepEqual(remaining(sameSizes, a), remaining(ledger, a));
  assert.deepEqual(rejected(confirm(sameSizes, oldA).outcome).map(issue => issue.code), ["demand_changed", "availability_changed"]);
});

test("idempotencia conserva la respuesta sin volver a descontar y detecta contenido distinto", () => {
  const ledger = create();
  const batch = request("batch", line(ledger, a, 2), line(ledger, b, 1));
  const first = confirm(ledger, batch);
  assert.equal(first.outcome.status, "confirmed");
  const replay = confirm(first.ledger, { ...batch, lines: [...batch.lines].reverse() });
  assert.equal(replay.replayed, true);
  assert.equal(replay.outcome, first.outcome);
  assert.equal(replay.ledger, first.ledger);
  assert.deepEqual(remaining(replay.ledger, a), [4, 3]);
  const reused = confirm(replay.ledger, { ...batch, lines: [{ ...batch.lines[0], quantity: 3 }, batch.lines[1]] });
  assert.deepEqual(rejected(reused.outcome), [{ code: "idempotency_conflict" }]);
  assert.equal(reused.ledger, replay.ledger);
  const requestDenied = request("denied", line(replay.ledger, b, 4));
  const denied = confirm(replay.ledger, requestDenied);
  assert.equal(confirm(denied.ledger, requestDenied).replayed, true);
  assert.deepEqual(rejected(confirm(denied.ledger, { ...requestDenied, lines: [line(denied.ledger, b, 1)] }).outcome), [
    { code: "idempotency_conflict" },
  ]);
});

test("descartar un borrador deja el ledger intacto y deshacer libera una sola vez", () => {
  const ledger = create();
  const draft = request("draft", line(ledger, a, 4));
  assert.equal(preview(ledger, draft).status, "ready");
  assert.equal(ledger.attempts.size, 0);
  assert.deepEqual(remaining(ledger, a), [6, 6]);
  assert.equal(reverse(ledger, draft.key).status, "not_found");
  const first = confirm(ledger, request("reserve-a", line(ledger, a, 4)));
  const bRequest = request("reserve-b", line(first.ledger, b, 2));
  const second = confirm(first.ledger, bRequest);
  assert.deepEqual(remaining(second.ledger, b), [4, 0]);
  const undo = reverse(second.ledger, "reserve-a");
  assert.equal(undo.status, "reversed");
  assert.deepEqual(remaining(undo.ledger, a), [6, 4]);
  assert.deepEqual(remaining(undo.ledger, b), [4, 4]);
  assert.deepEqual(reverse(undo.ledger, "reserve-a"), { ledger: undo.ledger, status: "already_reversed" });
  const reattempt = confirm(undo.ledger, request("reserve-a", line(ledger, a, 4)));
  assert.equal(reattempt.replayed, true);
  assert.equal(reattempt.ledger, undo.ledger);
  assert.deepEqual(remaining(reverse(undo.ledger, bRequest.key).ledger, b), [6, 6]);
});

test("el lote valida ambos saldos y acumula sus líneas antes de realizar cambios", () => {
  const ledger = create();
  const overStock = confirm(ledger, request("sum-over", line(ledger, a, 4), line(ledger, b, 4)));
  assert.deepEqual(rejected(overStock.outcome), [
    { code: "insufficient_availability", availability: shared, requested: 8, remaining: 6 },
  ]);
  const overDemand = create([{ ...baseStock, quantity: 12 }]);
  const invalid = confirm(overDemand, request("one-line-failed", line(overDemand, a, 4), line(overDemand, b, 7)));
  assert.deepEqual(rejected(invalid.outcome), [{ code: "insufficient_demand", demand: b, requested: 7, remaining: 6 }]);
  assert.deepEqual(remaining(invalid.ledger, a), [6, 12]);
  assert.deepEqual(remaining(invalid.ledger, b), [6, 12]);
  assert.deepEqual(remaining(overStock.ledger, a), [6, 6]);
  assert.deepEqual(remaining(overStock.ledger, b), [6, 6]);
  const committed = confirm(ledger, request("batch", line(ledger, a, 4), line(ledger, b, 2)));
  assert.equal(committed.outcome.status, "confirmed");
  assert.deepEqual(read(committed.ledger, b)?.availability, { ref: shared, version: 1, state: "zero", remaining: 0 });
  const reverted = reverse(committed.ledger, "batch").ledger;
  assert.deepEqual(read(reverted, a)?.availability, { ref: shared, version: 2, state: "positive", remaining: 6 });
  assert.deepEqual(remaining(reverted, a), [6, 6]);
  assert.deepEqual(remaining(reverted, b), [6, 6]);
});

test("cero, desconocido y sin correspondencia se distinguen sin inventar saldos", () => {
  const cases = [
    { stock: [{ ...baseStock, quantity: 0 }], bindings: [bind(a)], state: "zero", value: 0, issue: "insufficient_availability" },
    { stock: [{ ...baseStock, quantity: null }], bindings: [bind(a)], state: "unknown", value: null, issue: "availability_unknown" },
    { stock: [baseStock], bindings: [], state: "unmatched", value: null, issue: "availability_unmatched" },
    { stock: [baseStock], bindings: [bind(a, otherRef)], state: "unmatched", value: null, issue: "availability_unmatched" },
  ] as const;
  for (const scenario of cases) {
    const ledger = createMockDispatchAvailabilityLedger(projection, scenario.stock, scenario.bindings);
    assert.equal(read(ledger, a)?.availability.state, scenario.state);
    assert.deepEqual(remaining(ledger, a), [6, scenario.value]);
    const attempt = confirm(ledger, request(scenario.state, line(ledger, a, 1)));
    assert.deepEqual(rejected(attempt.outcome).map(issue => issue.code), [scenario.issue]);
    assert.deepEqual(remaining(attempt.ledger, a), [6, scenario.value]);
  }
});

test("proveedor, variante, producto, unidad y ámbito separan los saldos", () => {
  const wrong = create([baseStock], [bind(c), bind(d), bind(e), bind(f)]);
  for (const ref of [c, d, e, f]) {
    assert.equal(read(wrong, ref)?.availability.state, "unmatched");
    assert.deepEqual(rejected(confirm(wrong, request(ref.externalOrderId, line(wrong, ref, 1))).outcome).map(issue => issue.code), [
      "availability_unmatched",
    ]);
  }
  const ledger = create([baseStock, { ...baseStock, ref: sameIdOtherScope }], [bind(a), bind(g, sameIdOtherScope)]);
  const committed = confirm(ledger, request("scope", line(ledger, a, 4))).ledger;
  assert.deepEqual(remaining(committed, g), [4, 6]);
  const incorrectScope = { ...line(committed, g, 1), availability: shared };
  assert.deepEqual(rejected(confirm(committed, request("wrong scope", incorrectScope)).outcome).map(issue => issue.code), ["availability_changed"]);
  const crateLedger = create([{ ...baseStock, unit: "JABAS" }], [bind(e)]);
  const wrongUnit = { ...line(crateLedger, e, 2), unit: "UND" as DispatchUnit };
  assert.deepEqual(rejected(confirm(crateLedger, request("wrong unit", wrongUnit)).outcome).map(issue => issue.code), ["unit_mismatch"]);
  const native = confirm(crateLedger, request("native", line(crateLedger, e, 2)));
  assert.equal(native.outcome.status, "confirmed");
  assert.equal(native.outcome.lines[0].unit, "JABAS");
  assert.deepEqual(remaining(native.ledger, e), [2, 4]);

  const providerRef = { ...shared, id: "SUPPLIER-B" };
  const variantRef = { ...shared, id: "DOUBLE" };
  const independent = create([
    baseStock,
    { ...baseStock, ref: providerRef, supplierId: "PROV-B" },
    { ...baseStock, ref: variantRef, variantId: "DOBLE" },
  ], [bind(a), bind(c, providerRef), bind(d, variantRef)]);
  const allocated = confirm(independent, request("separate", line(independent, a, 4))).ledger;
  assert.deepEqual(remaining(allocated, a), [2, 2]);
  assert.deepEqual(remaining(allocated, c), [4, 6]);
  assert.deepEqual(remaining(allocated, d), [4, 6]);
});

test("B2 consume solo componentes Confirmado acreditados de B1 sin recombinar Gallinas y Hembra", () => {
  const ledger = create([baseStock], [bind(a), bind(presale), bind(unresolved)]);
  const henField = { ...a, field: "femaleQuantity" } as const;
  assert.equal(projection.orders[0].lines[0].demand.confirmed.female.value, 6);
  assert.equal(read(ledger, a)?.pending.remaining, 6);
  assert.equal(read(ledger, henField), null);
  assert.equal(read(ledger, presale), null);
  assert.equal(read(ledger, unresolved), null);
  assert.deepEqual(rejected(confirm(ledger, request("double count", { ...line(ledger, a, 1), demand: henField })).outcome).map(issue => issue.code), [
    "demand_unmatched",
  ]);
  assert.throws(() => createMockDispatchAvailabilityLedger({ ...projection, snapshot: { ...snapshot, origin: "commercial" } }, [], []), /MOCK/);
});

test("rechaza lotes vacíos, demanda duplicada y cantidades fraccionarias MOCK", () => {
  const ledger = create();
  const requested = line(ledger, a, 1);
  assert.deepEqual(rejected(preview(ledger, request("empty"))), [{ code: "empty_batch" }]);
  assert.deepEqual(rejected(preview(ledger, request("repeated", requested, requested))), [{ code: "duplicate_demand", demand: a }]);
  assert.deepEqual(rejected(preview(ledger, request("fraction", { ...requested, quantity: 0.5 }))), [{ code: "invalid_quantity", demand: a }]);
  assert.deepEqual(remaining(ledger, a), [6, 6]);
});
