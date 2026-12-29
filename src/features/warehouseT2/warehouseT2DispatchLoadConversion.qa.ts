import assert from "node:assert/strict";
import { test } from "node:test";
import { createDispatchExperiment } from "../../qaDemo/dispatchExperimentModel";
import {
  projectMockDispatchLoadGroup, type DispatchLoadProduct, type DispatchMockLoadGroupRequest, type DispatchMockLoadLine,
} from "./warehouseT2DispatchLoadConversion";
import { projectWarehouseT2Dispatch, type DispatchResolution } from "./warehouseT2DispatchProjection";
import { projectWarehouseT2SalesOrdersForQa } from "./warehouseT2SalesOrderQaProjection";

const snapshot = { origin: "mock", namespace: "b3b-density", revision: "MOCK-v1" } as const;
const evidence = { reference: "MOCK documented fixture", version: "MOCK-r1" };
const accredited = <T>(value: T): DispatchResolution<T> => ({ state: "accredited", value, evidence });
const red: DispatchLoadProduct = { productId: "GALLINA", variantId: "ROJA", sizeId: "MOCK-L", sex: "female" };
const double: DispatchLoadProduct = { ...red, variantId: "DOBLE" };
const female: DispatchLoadProduct = { ...red, productId: "POLLO", variantId: "HEMBRA" };
const male: DispatchLoadProduct = { ...female, variantId: "MACHO", sex: "male" };
const other: DispatchLoadProduct = { ...red, productId: "OTRO", variantId: null };
const farm = { kind: "farm", id: "MOCK-FARM" } as const;
const load = { kind: "load", id: "MOCK-LOAD" } as const;
const group = accredited({ loadId: load.id, groupId: "MOCK-GROUP" });
const programmed: NonNullable<DispatchMockLoadLine["densities"]["programmed"]> = {
  kind: "programmed", densityId: "MOCK-PROGRAMMED", birdsPerCrate: 12, product: red, scope: farm, evidence,
  recordedBy: "MOCK-OPERADOR", recordedAt: "2026-11-20T10:00:00Z",
};
const actual: NonNullable<DispatchMockLoadLine["densities"]["actual"]> = {
  ...programmed, kind: "actual", densityId: "MOCK-ACTUAL", scope: load, birdsPerCrate: 10,
};
const adjustment: NonNullable<DispatchMockLoadLine["densities"]["adjustment"]> = {
  ...actual, kind: "adjusted", evidence: { ...evidence, version: "MOCK-r2" }, birdsPerCrate: 8,
  reason: "MOCK reacomodo acreditado", supersedes: { densityId: actual.densityId, version: actual.evidence.version },
};
const noDensity = { programmed: null, actual: null, adjustment: null };

function line(id: string, quantity: number, overrides: Partial<DispatchMockLoadLine> = {}): DispatchMockLoadLine {
  return {
    source: { externalOrderId: "MOCK-ORDER", externalLineId: id, field: "quantity" },
    original: { quantity, unit: "AVES" }, quantity, unit: "UND", product: accredited(red), group,
    densityScopes: [farm], densities: { ...noDensity, programmed }, ...overrides,
  };
}

function project(lines: readonly DispatchMockLoadLine[], phase: DispatchMockLoadGroupRequest["phase"] = "planning") {
  return projectMockDispatchLoadGroup({ snapshot, phase, lines });
}

function calculated(lines: readonly DispatchMockLoadLine[], phase?: DispatchMockLoadGroupRequest["phase"]) {
  const result = project(lines, phase);
  assert.equal(result.status, "calculated");
  return result;
}

function expectIssue(lines: readonly DispatchMockLoadLine[], issue: string, phase?: DispatchMockLoadGroupRequest["phase"]) {
  assert.deepEqual(project(lines, phase), { status: "unresolved", issue, lines });
}

test("25 y 24 aves a densidad 12 producen 3 y 2 jabas y conservan la cantidad comercial", () => {
  const partial = line("1", 25, { original: { quantity: 30, unit: "AVES" } });
  const result = calculated([partial]);
  assert.equal(result.crates, 3);
  assert.deepEqual(result.native, { quantity: 25, unit: "UND" });
  assert.deepEqual(result.lines[0].original, { quantity: 30, unit: "AVES" });
  assert.equal(calculated([line("1", 24)]).crates, 2);
  assert.equal(calculated([line("1", 0)]).crates, 0);
});

test("usa la densidad decimal sin sumar una jaba a un cociente exacto", () => {
  const decimal = { ...programmed, birdsPerCrate: 1.13 };
  assert.equal(calculated([line("1", 113, { densities: { ...noDensity, programmed: decimal } })]).crates, 100);
});

test("conserva densidad programada y real y solo aplica la programada en planificación", () => {
  const planned = line("1", 24);
  assert.equal(calculated([planned]).appliedDensity, programmed);
  expectIssue([planned], "density_missing", "loading");
  const measured = line("1", 24, { densities: { ...noDensity, programmed, actual } });
  const result = calculated([measured], "loading");
  assert.equal(result.appliedDensity, actual);
  assert.equal(result.crates, 3);
  assert.deepEqual(result.lines[0].densities, { programmed, actual, adjustment: null });
});

test("acredita el ajuste con motivo, procedencia, ámbito y revisión anterior", () => {
  const densities = { programmed, actual, adjustment };
  const planned = line("1", 25, { densities });
  const result = calculated([planned], "loading");
  assert.equal(result.appliedDensity, adjustment);
  assert.equal(result.crates, 4);
  const invalid = line("1", 25, {
    densities: { ...densities, adjustment: { ...adjustment, supersedes: { ...adjustment.supersedes, version: "MOCK-OTHER" } } },
  });
  expectIssue([invalid], "adjustment_unaccredited", "loading");
  const foreign = line("1", 25, { densities: { ...densities, adjustment: { ...adjustment, scope: { ...load, id: "MOCK-OTHER" } } } });
  expectIssue([foreign], "density_incompatible", "loading");
});

test("un segundo ajuste requiere historia acreditada y rechaza referencias circulares", () => {
  const latest = {
    ...adjustment, evidence: { ...evidence, version: "MOCK-r3" }, birdsPerCrate: 6,
    supersedes: { densityId: adjustment.densityId, version: adjustment.evidence.version },
  };
  const densities = { programmed, actual, adjustment: latest, priorAdjustments: [adjustment] };
  assert.equal(calculated([line("1", 25, { densities })], "loading").crates, 5);
  const circular = { ...adjustment, supersedes: { densityId: latest.densityId, version: latest.evidence.version } };
  expectIssue([line("1", 25, { densities: { ...densities, priorAdjustments: [circular] } })], "adjustment_unaccredited", "loading");
});

test("diagnostica densidad ausente o inválida y evita recurrir a un factor anterior", () => {
  expectIssue([line("1", 25, { densities: noDensity })], "density_missing");
  for (const birdsPerCrate of [0, -1, NaN, Infinity]) {
    const row = line("1", 25, { densities: { ...noDensity, programmed, actual: { ...actual, birdsPerCrate } } });
    expectIssue([row], "density_invalid", "loading");
  }
  expectIssue([line("1", 25, { densityScopes: [] })], "density_incompatible");
});

test("preserva JABAS nativas y mantiene KG en una dimensión separada", () => {
  const jabas = line("1", 2, { unit: "JABAS", original: { quantity: 4, unit: "JABAS" }, densities: noDensity });
  const result = calculated([jabas]);
  assert.equal(result.crates, 2);
  assert.equal(result.appliedDensity, null);
  assert.deepEqual(result.native, { quantity: 2, unit: "JABAS" });
  assert.equal(result.lines[0].original.quantity, 4);
  const kg = line("1", 2.5, { unit: "KG", original: { quantity: 4, unit: "KG" }, densities: noDensity });
  const mass = calculated([kg]);
  assert.equal(mass.crates, null);
  assert.equal(mass.kilograms, 2.5);
});

test("redondea una vez por grupo acreditado y recompone el grupo al quitar una línea", () => {
  const a = line("1", 4);
  const b = line("2", 5);
  const c = line("3", 5);
  assert.equal(calculated([a, b, c]).crates, 2);
  assert.equal(calculated([a, b]).crates, 1);
  const separate = { ...b, group: accredited({ loadId: load.id, groupId: "MOCK-SEPARATE" }) };
  assert.equal(calculated([a]).crates + calculated([separate]).crates, 2);
  expectIssue([a, separate], "group_incompatible");
  expectIssue([a, a], "duplicate_component");
});

test("acepta dos componentes acreditados de una partición y rechaza sumar el total observado", () => {
  const femalePart = line("1", 4, { source: { ...line("1", 4).source, field: "femaleQuantity" } });
  const malePart = { ...femalePart, source: { ...femalePart.source, field: "maleQuantity" } } as const;
  assert.equal(calculated([femalePart, malePart]).crates, 1);
  expectIssue([line("1", 8), femalePart], "overlapping_demand");
  const presale = { ...femalePart, source: { ...femalePart.source, field: "presaleFemaleQuantity" } } as const;
  expectIssue([femalePart, presale], "overlapping_demand");
});

test("rechaza mezclar unidad, revisión de densidad o contextos de agrupación incompatibles", () => {
  const a = line("1", 4);
  expectIssue([a, line("2", 5, { unit: "JABAS" })], "group_incompatible");
  const revised = { ...programmed, evidence: { ...evidence, version: "MOCK-r2" } };
  expectIssue([a, line("2", 5, { densities: { ...noDensity, programmed: revised } })], "group_incompatible");
  expectIssue([a, line("2", 5, { group: { state: "unaccredited", value: null } })], "group_unaccredited");
  expectIssue([a, line("2", 5, { group: { state: "ambiguous", value: null } })], "group_ambiguous");
  const differentGroupRevision = { state: "accredited", value: { loadId: load.id, groupId: "MOCK-GROUP" }, evidence: revised.evidence } as const;
  expectIssue([a, line("2", 5, { group: differentGroupRevision })], "group_incompatible");
});

test("Gallina Roja, Doble, Pollo Hembra, Macho y otro producto conservan identidades distintas", () => {
  const labels = ["Gallina Roja", "Gallina Doble", "Pollo Hembra", "Pollo Macho", "Otro producto"];
  const products = [red, double, female, male, other];
  const header = { id: "MOCK-ORDER", fields: { Title: "MOCK-ORDER", cliente: "Cliente MOCK", Estado_venta: "Confirmado" } };
  const commercial = projectWarehouseT2SalesOrdersForQa([header], labels.map((name, index) => ({
    id: String(index), fields: { Title: "MOCK-ORDER", cliente: "Cliente MOCK", Proveedor: "Proveedor MOCK",
      Producto0: name, Ave: products[index].sex, unidades: "UND", cantidad: 25, cantidadhembra: 25 },
  })));
  const result = projectWarehouseT2Dispatch(commercial, snapshot, {
    snapshot, suppliers: [{ literal: "Proveedor MOCK", supplierId: "MOCK-SUPPLIER", evidence }],
    lines: commercial.orders[0].lines.map((row, index) => ({
      externalOrderId: header.id, externalLineId: row.externalLineId, labels: row, evidence,
      ...products[index], units: { quantity: "UND", femaleQuantity: "UND" }, basis: { confirmed: "total" },
    })),
  });
  const rows = result.orders[0].lines;
  const inputs = rows.map((row, index) => {
    const demand = row.demand.confirmed;
    assert.equal(demand.female.value, 25);
    assert.equal(demand.components.length, 1);
    const component = demand.components[0];
    assert.equal(row.product.state, "accredited");
    assert.equal(row.variant.state, "accredited");
    assert.equal(row.sex.state, "accredited");
    const product = { productId: row.product.value, variantId: row.variant.value, sex: row.sex.value, sizeId: products[index].sizeId };
    return line(row.ref.externalLineId, component.quantity, {
      source: { ...row.ref, field: component.field }, product: accredited(product),
      original: { quantity: demand.total.value, unit: demand.total.sourceUnit },
      densities: { ...noDensity, programmed: { ...programmed, product } },
    });
  });
  assert.deepEqual(inputs.map(row => calculated([row]).crates), [3, 3, 3, 3, 3]);
  for (const row of inputs.slice(1)) expectIssue([inputs[0], row], "group_incompatible");
  expectIssue([line("1", 25, { product: { state: "ambiguous", value: null } })], "product_ambiguous");
});

test("calcular deja intactos tanto la entrada como el ledger de disponibilidad y reservas", () => {
  const session = createDispatchExperiment();
  const before = structuredClone(session.ledger);
  const input = Object.freeze(line("1", 25));
  const inputBefore = structuredClone(input);
  assert.equal(calculated([input]).crates, 3);
  assert.deepEqual(input, inputBefore);
  assert.deepEqual(session.ledger, before);
});
