import assert from "node:assert/strict";
import { test } from "node:test";
import {
  projectWarehouseT2Dispatch,
  type DispatchLineMapping,
  type DispatchMapping,
  type DispatchSnapshotRef,
} from "./warehouseT2DispatchProjection";
import { projectWarehouseT2SalesOrdersForQa } from "./warehouseT2SalesOrderQaProjection";

const snapshot: DispatchSnapshotRef = { origin: "mock", namespace: "mock-sales-details", revision: "mock-v1" };
const evidence = { reference: "MOCK field mapping", version: "mock-map-v1" };
const header = { id: "ORDER-1", fields: { Title: "Pedido QA", cliente: "Cliente QA", Estado_venta: "Confirmado" } };

const detail = (id: string, product: string, birdType: string | null, unit: string | null, fields: Record<string, unknown>) => ({
  id, fields: {
    Title: "Pedido QA", cliente: "Cliente QA", Proveedor: "Proveedor QA", Producto0: product, Ave: birdType, unidades: unit,
    ...fields,
  },
});

const details = [
  detail("MALE", "Pollo Macho", "M", "UND", {
    cantidad: 18, cantidadhembra: 2, cantidadmacho: 13, Cantidad_confirmada: 25, Hembra_Confirmado: 3, Macho_confirmado: 20,
  }),
  detail("FEMALE", "Pollo Hembra", "H", "UND", { cantidad: 11, cantidadhembra: 9, cantidadmacho: 0 }),
  detail("RED", "Gallina Roja", "R", "JABAS", { cantidad: 3, cantidadhembra: 3, Cantidad_confirmada: 5 }),
  detail("DOUBLE", "Gallina Doble", "D", "JABAS", { cantidad: 2 }),
  detail("NAME-A", "Nombre compartido", null, "UND", { cantidad: 0 }),
  detail("NAME-B", "Nombre compartido", null, "UND", { cantidad: 8 }),
];
const commercial = projectWarehouseT2SalesOrdersForQa([header], details);
const [male, female, red, double, nameA, nameB] = commercial.orders[0].lines;

const rule = (row: typeof male, fields: Partial<DispatchLineMapping> = {}): DispatchLineMapping => ({
  externalOrderId: "ORDER-1",
  externalLineId: row.externalLineId,
  labels: { supplierName: row.supplierName, productName: row.productName, birdType: row.birdType, unit: row.unit },
  evidence,
  ...fields,
});

const mapping: DispatchMapping = {
  snapshot,
  suppliers: [{ literal: "Proveedor QA", supplierId: "SUPPLIER-QA-1", evidence }],
  lines: [
    rule(male, {
      productId: "POLLO", variantId: null, sex: "male", birdsPerCrate: 8,
      units: { quantity: "UND", femaleQuantity: "UND", maleQuantity: "UND", presaleQuantity: "UND", presaleFemaleQuantity: "UND", presaleMaleQuantity: "UND" },
    }),
    rule(female, {
      productId: "POLLO", variantId: null, sex: "female",
      units: { quantity: "UND", femaleQuantity: "UND", maleQuantity: "UND" },
    }),
    rule(red, {
      productId: "GALLINA", variantId: "ROJA", sex: "not_applicable",
      units: { quantity: "JABAS", femaleQuantity: "JABAS", presaleQuantity: "JABAS" },
      basis: { confirmed: "total", presale: "total" },
    }),
    rule(double, { productId: "GALLINA", variantId: "DOBLE", units: { quantity: "JABAS" }, basis: { confirmed: "total" } }),
    rule(nameA, { productId: "PRODUCT-QA-A", units: { quantity: "UND" }, basis: { confirmed: "total" } }),
    rule(nameB, { productId: "PRODUCT-QA-B", units: { quantity: "UND" }, basis: { confirmed: "total" } }),
  ],
};

test("preserva las seis cantidades, unidades y procedencia sin derivar el total", () => {
  const inputs = structuredClone({ commercial, snapshot, mapping });
  const projection = projectWarehouseT2Dispatch(commercial, snapshot, mapping);
  const [m, h] = projection.orders[0].lines;
  assert.deepEqual(projection.snapshot, snapshot);
  assert.deepEqual(m.original, male);
  assert.notEqual(m.original, male);
  assert.deepEqual(m.ref, { externalOrderId: "ORDER-1", externalLineId: "MALE" });
  assert.deepEqual(m.supplier, { state: "accredited", value: "SUPPLIER-QA-1", evidence });
  assert.deepEqual([m.sex.value, h.sex.value], ["male", "female"]);
  assert.deepEqual([m.birdsPerCrate.value, h.birdsPerCrate.value], [8, null]);
  assert(h.diagnostics.some(issue => issue.field === "birdsPerCrate"));
  assert.deepEqual(m.variant, { state: "accredited", value: null, evidence });
  const quantities = [m.demand.confirmed.total, m.demand.confirmed.female, m.demand.confirmed.male,
    m.demand.presale.total, m.demand.presale.female, m.demand.presale.male];
  assert.deepEqual(quantities.map(quantity => quantity.value), [18, 2, 13, 25, 3, 20]);
  assert.deepEqual(quantities.map(quantity => quantity.sourceField), [
    "cantidad", "cantidadhembra", "cantidadmacho", "Cantidad_confirmada", "Hembra_Confirmado", "Macho_confirmado",
  ]);
  assert(quantities.every(quantity => quantity.sourceUnit === "UND" && quantity.unit.value === "UND"));
  assert.deepEqual(m.demand.confirmed.components, []);
  assert.deepEqual(m.demand.presale.components, []);
  assert.equal(h.demand.confirmed.male.value, 0);
  assert.equal(h.demand.confirmed.male.status, "reported");
  assert.equal(h.demand.presale.total.value, null);
  assert.equal(h.demand.presale.total.status, "missing");
  assert(m.diagnostics.some(issue => issue.code === "basis_unaccredited"));
  assert.deepEqual({ commercial, snapshot, mapping }, inputs);
});

test("Gallina Roja y Doble se distinguen y Hembra no duplica el total acreditado", () => {
  const [, , r, d, a, b] = projectWarehouseT2Dispatch(commercial, snapshot, mapping).orders[0].lines;
  assert.deepEqual([r.product.value, d.product.value], ["GALLINA", "GALLINA"]);
  assert.deepEqual([r.variant.value, d.variant.value], ["ROJA", "DOBLE"]);
  assert.equal(r.sex.value, "not_applicable");
  assert.equal(d.sex.state, "unaccredited");
  assert.equal(r.demand.confirmed.female.value, 3);
  assert.deepEqual(r.demand.confirmed.components, [{ field: "quantity", quantity: 3, unit: "JABAS" }]);
  assert.deepEqual(r.demand.presale.components, [{ field: "presaleQuantity", quantity: 5, unit: "JABAS" }]);
  assert.deepEqual(d.demand.confirmed.components, [{ field: "quantity", quantity: 2, unit: "JABAS" }]);
  assert.deepEqual([a.original.productName, b.original.productName], ["Nombre compartido", "Nombre compartido"]);
  assert.deepEqual([a.product.value, b.product.value], ["PRODUCT-QA-A", "PRODUCT-QA-B"]);
  assert.deepEqual(a.demand.confirmed.components, [{ field: "quantity", quantity: 0, unit: "UND" }]);
  assert.equal(a.variant.state, "unaccredited");
  assert(a.diagnostics.some(issue => issue.field === "variant"));
});

test("una partición expresa conserva su total de control y excluye la doble contabilización", () => {
  const raw = detail("PARTS", "Pollo", "Mixto", "UND", {
    cantidad: 9, cantidadhembra: 4, cantidadmacho: 5, Cantidad_confirmada: 10,
  });
  const source = projectWarehouseT2SalesOrdersForQa([header], [raw]);
  const row = source.orders[0].lines[0];
  const units = { quantity: "UND", femaleQuantity: "UND", maleQuantity: "UND", presaleQuantity: "UND" } as const;
  const lineRule = rule(row, { productId: "POLLO", sex: "mixed", units, basis: { confirmed: "male_female_partition" } });
  const projected = projectWarehouseT2Dispatch(source, snapshot, { ...mapping, lines: [lineRule] }).orders[0].lines[0];
  assert.equal(projected.demand.confirmed.total.value, 9);
  assert.equal(projected.demand.confirmed.basis.state, "accredited");
  assert.deepEqual(projected.demand.confirmed.components, [
    { field: "femaleQuantity", quantity: 4, unit: "UND" },
    { field: "maleQuantity", quantity: 5, unit: "UND" },
  ]);
  assert.equal(projected.demand.confirmed.components.reduce((sum, part) => sum + part.quantity, 0), 9);
  assert.deepEqual(projected.demand.presale.components, []);

  const missingRelation = projectWarehouseT2Dispatch(source, snapshot, { ...mapping, lines: [{ ...lineRule, basis: undefined }] });
  assert.deepEqual(missingRelation.orders[0].lines[0].demand.confirmed.components, [], "matching arithmetic is insufficient evidence");

  const mixedUnits = projectWarehouseT2Dispatch(source, snapshot, {
    ...mapping, lines: [{ ...lineRule, units: { ...units, maleQuantity: "JABAS" } }],
  }).orders[0].lines[0];
  assert.equal(mixedUnits.demand.confirmed.basis.state, "unaccredited");
  assert.deepEqual(mixedUnits.demand.confirmed.components, []);
  assert(mixedUnits.diagnostics.some(issue => issue.code === "basis_inconsistent"));

  const inconsistent = projectWarehouseT2Dispatch(commercial, snapshot, {
    ...mapping, lines: [{ ...mapping.lines[0], basis: { confirmed: "male_female_partition" } }],
  }).orders[0].lines[0];
  assert.deepEqual(inconsistent.demand.confirmed.components, []);
  assert(inconsistent.diagnostics.some(issue => issue.code === "basis_inconsistent"));
});

test("Macho y Hembra se pueden acreditar como campos individuales sin reconstruir el total", () => {
  const [m, h] = projectWarehouseT2Dispatch(commercial, snapshot, {
    ...mapping, lines: [
      { ...mapping.lines[0], basis: { confirmed: "male" } },
      { ...mapping.lines[1], basis: { confirmed: "female" } },
    ],
  }).orders[0].lines;
  assert.deepEqual(m.demand.confirmed.components, [{ field: "maleQuantity", quantity: 13, unit: "UND" }]);
  assert.deepEqual(h.demand.confirmed.components, [{ field: "femaleQuantity", quantity: 9, unit: "UND" }]);
  assert.deepEqual([m.demand.confirmed.total.value, h.demand.confirmed.total.value], [18, 11]);
});

test("resolución exacta de proveedor, producto, variante y unidad bajo una versión acreditada", () => {
  const [m] = projectWarehouseT2Dispatch(commercial, snapshot, {
    ...mapping, suppliers: [...mapping.suppliers, { literal: "Proveedor QA", supplierId: "SUPPLIER-QA-2", evidence }],
    lines: [...mapping.lines, { ...mapping.lines[0], productId: "OTHER-PRODUCT" }],
  }).orders[0].lines;
  assert.equal(m.supplier.state, "ambiguous");
  assert.equal(m.product.state, "ambiguous");
  assert.equal(m.variant.state, "ambiguous");
  assert(m.diagnostics.some(issue => issue.field === "supplier" && issue.code === "ambiguous"));
  assert(m.diagnostics.some(issue => issue.field === "product" && issue.code === "ambiguous"));
  const changed = detail("RED", "Gallina Roja", "R", "JABAS", { Proveedor: "proveedor QA ", cantidad: 3 });
  const unknown = projectWarehouseT2Dispatch(projectWarehouseT2SalesOrdersForQa([header], [changed]), snapshot, mapping).orders[0].lines[0];
  assert.equal(unknown.original.supplierName, "proveedor QA ");
  assert.equal(unknown.supplier.state, "unaccredited");
  assert.equal(unknown.product.state, "unaccredited");
  assert.equal(unknown.demand.confirmed.total.unit.state, "unaccredited");
  assert.deepEqual(unknown.demand.confirmed.components, []);
  assert(unknown.diagnostics.some(issue => issue.code === "labels_mismatch"));

  const stale = projectWarehouseT2Dispatch(commercial, { ...snapshot, revision: "new-revision" }, mapping).orders[0].lines[0];
  assert.equal(stale.supplier.state, "unaccredited");
  assert.equal(stale.product.state, "unaccredited");
  assert(stale.diagnostics.some(issue => issue.code === "snapshot_mismatch"));

  const noEvidence = projectWarehouseT2Dispatch(commercial, snapshot, {
    ...mapping, suppliers: [{ ...mapping.suppliers[0], evidence: { reference: "", version: "mock-map-v1" } }],
    lines: [{ ...mapping.lines[0], birdsPerCrate: 0, units: {} }],
  }).orders[0].lines[0];
  assert.equal(noEvidence.supplier.state, "unaccredited");
  assert.equal(noEvidence.birdsPerCrate.value, null);
  assert.equal(noEvidence.demand.confirmed.total.sourceUnit, "UND");
  assert.equal(noEvidence.demand.confirmed.total.unit.value, null);
});

test("unidad ausente y cantidad inválida generan diagnóstico y conservan el original", () => {
  const source = projectWarehouseT2SalesOrdersForQa([header], [
    detail("UNKNOWN-UNIT", "Gallina Roja", "R", null, { cantidad: 4, cantidadhembra: -1 }),
  ]);
  const row = source.orders[0].lines[0];
  const [projected] = projectWarehouseT2Dispatch(source, snapshot, {
    ...mapping,
    lines: [rule(row, { productId: "GALLINA", variantId: "ROJA", units: { quantity: "JABAS" }, basis: { confirmed: "total" } })],
  }).orders[0].lines;
  assert.equal(projected.demand.confirmed.total.sourceUnit, null);
  assert.equal(projected.demand.confirmed.total.unit.state, "unaccredited");
  assert.equal(projected.demand.confirmed.female.value, -1);
  assert.equal(projected.demand.confirmed.female.status, "invalid");
  assert.deepEqual(projected.demand.confirmed.components, []);
  assert(projected.diagnostics.some(issue => issue.field === "quantity" && issue.code === "missing"));
  assert(projected.diagnostics.some(issue => issue.field === "femaleQuantity" && issue.code === "invalid"));
});

test("identidad duplicada o asociación dudosa nunca expone componentes de demanda", () => {
  const duplicate = projectWarehouseT2SalesOrdersForQa([header], [details[2], details[2]]);
  const duplicated = projectWarehouseT2Dispatch(duplicate, snapshot, mapping).orders[0].lines;
  assert.equal(duplicated.length, 2);
  assert(duplicated.every(line => line.identity === "ambiguous" && line.demand.confirmed.components.length === 0));

  const wrongCustomer = { ...details[2], fields: { ...details[2].fields, cliente: "Otro cliente" } };
  const mismatch = projectWarehouseT2SalesOrdersForQa([header], [wrongCustomer]);
  const invalid = projectWarehouseT2Dispatch(mismatch, snapshot, mapping);
  assert.equal(invalid.orders[0].lines[0].identity, "unaccredited");
  assert.deepEqual(invalid.orders[0].lines[0].demand.confirmed.components, []);
  assert(invalid.upstreamDiagnostics.mappingDiagnostics.some(issue => issue.code === "customer_mismatch"));

  const preSale = projectWarehouseT2SalesOrdersForQa([{ ...header, fields: { ...header.fields, Estado_venta: "Pre-venta" } }], [details[2]]);
  const projected = projectWarehouseT2Dispatch(preSale, snapshot, mapping).orders[0];
  assert.equal(projected.status?.classification, "ineligible_presale");
  assert.equal(projected.lines[0].demand.confirmed.total.value, 3);
  assert.equal(projected.lines[0].demand.presale.total.value, 5);
});
