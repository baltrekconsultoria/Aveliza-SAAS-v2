import assert from "node:assert/strict";
import { test } from "node:test";
import { projectMockDispatchLoadGroup, type DispatchMockLoadLine } from "./warehouseT2DispatchLoadConversion";
import { projectWarehouseT2Dispatch } from "./warehouseT2DispatchProjection";
import { projectWarehouseT2SalesOrdersForQa } from "./warehouseT2SalesOrderQaProjection";
import { readMockDispatchBalances } from "./warehouseT2SharedAvailabilityLedger";
import { createMockT2InventorySession, reserveMockT2Inventory } from "./warehouseT2MockInventoryAvailability";
import {
  createMockT2FleetCatalog, formatMockT2FleetCode, mockT2FleetCodeConvention,
  type MockT2FleetAssignment, type MockT2FleetCatalog, type MockT2UnitRef,
} from "./warehouseT2MockFleet";
import { fixMockT2Load, inspectMockT2Load, type MockT2FixedLoad, type MockT2LoadDraft } from "./warehouseT2MockFleetLoad";

const evidence = { reference: "MOCK-EVIDENCIA", version: "MOCK-V1" };
const fleetScope = { origin: "mock", program: "T2", namespace: "MOCK-FLOTA-T2" } as const;
const demandSnapshot = { origin: "mock", namespace: "MOCK-DEMANDA", revision: "MOCK-V1" } as const;
const code = (kind: Parameters<typeof formatMockT2FleetCode>[1], serial: number) =>
  formatMockT2FleetCode(mockT2FleetCodeConvention, kind, serial);
const unitRef: MockT2UnitRef = { ...fleetScope, id: "MOCK-TRUCK" };
const amount = (value: number) => ({ value, evidence });
const windowAt = (from: number, until: number) => ({ from, until, evidence });
const truck = { id: unitRef.id, code: code("unit", 1), label: "Camión MOCK", active: true, revision: "MOCK-V1",
  kind: "truck" as const, nominal: { crates: amount(4), kilograms: amount(200) } };
const tractor = { ...truck, id: "MOCK-TRACTOR", code: code("unit", 2), kind: "tractor" as const,
  nominal: { crates: null, kilograms: null } };
const trailer = { id: "MOCK-TRAILER", code: code("trailer", 1), label: "Carreta MOCK", active: true, revision: "MOCK-V1",
  nominal: { crates: amount(2), kilograms: amount(100) } };
const driver = { id: "MOCK-DRIVER", code: code("driver", 1), label: "Chofer MOCK", active: true, revision: "MOCK-V1" };
const newDriver = { ...driver, id: "MOCK-DRIVER-2", code: code("driver", 2), label: "Chofer MOCK 2" };
const assignment: MockT2FleetAssignment = {
  id: "MOCK-ASSIGNMENT", revision: "MOCK-V1", unitId: unitRef.id, driverId: driver.id, trailerId: null,
  assignedBy: "MOCK-PROGRAMADOR", validity: { from: 0, until: null, evidence },
};
const catalog = (overrides: Partial<MockT2FleetCatalog> = {}) => createMockT2FleetCatalog({
  scope: fleetScope, revision: "MOCK-CATALOG-V1", units: [truck, tractor], trailers: [trailer],
  drivers: [driver, newDriver], assignments: [assignment], compatibility: [], ...overrides,
});

const product = { productId: "MOCK-GALLINA", variantId: "MOCK-ROJA", sizeId: "MOCK-M", sex: "female" as const };
function group(loadId: string, birds: number, density: number | null = 12, version = "MOCK-V1") {
  const line: DispatchMockLoadLine = {
    source: { externalOrderId: "MOCK-ORDER", externalLineId: "MOCK-LINE", field: "quantity" },
    quantity: birds, unit: "UND", original: { quantity: birds, unit: "AVES" },
    product: { state: "accredited", value: product, evidence },
    group: { state: "accredited", value: { loadId, groupId: "MOCK-GROUP" }, evidence },
    densityScopes: [],
    densities: { programmed: null, adjustment: null, actual: density === null ? null : {
      kind: "actual", birdsPerCrate: density, densityId: "MOCK-DENSITY", scope: { kind: "load", id: loadId },
      product, evidence: { ...evidence, version }, recordedBy: "MOCK-OPERADOR", recordedAt: "2026-11-20T00:00:00Z",
    } },
  };
  return projectMockDispatchLoadGroup({ snapshot: demandSnapshot, phase: "loading", lines: [line] });
}
function draft(serial = 1, overrides: Partial<MockT2LoadDraft> = {}): MockT2LoadDraft {
  const id = `MOCK-LOAD-${serial}`;
  return { id, code: code("load", serial), unit: unitRef, window: windowAt(100, 200),
    demandSnapshot, reservationKeys: [], groups: [group(id, 25)], loadWeight: amount(150), ...overrides };
}
function proposed(fleet: MockT2FleetCatalog, input = draft(), loads: readonly MockT2FixedLoad[] = []) {
  const result = inspectMockT2Load(fleet, loads, input);
  assert.equal(result.status, "proposed");
  return result;
}
function fixed(fleet: MockT2FleetCatalog, input = draft(), loads: readonly MockT2FixedLoad[] = []) {
  const result = fixMockT2Load(fleet, loads, input);
  assert.equal(result.status, "fixed");
  return result;
}

test("usa un catálogo T2 propio, separa IDs de códigos y permite configurar la convención", () => {
  assert.equal(code("unit", 1), "MOCK:T2:UNIDAD:01");
  const alternative = { ...mockT2FleetCodeConvention, prefix: "QA-T2", separator: "-" as const, digits: 3 };
  assert.equal(formatMockT2FleetCode(alternative, "driver", 7), "QA-T2-CHOFER-007");
  assert.throws(() => catalog({ drivers: [{ ...driver, code: truck.code.toLowerCase() }] }), /duplicado/);
  const t1 = { ...unitRef, program: "T1" } as unknown as MockT2UnitRef;
  const foreignNamespace = { ...unitRef, namespace: "MOCK-OTRA-FLOTA" };
  for (const unit of [t1, foreignNamespace]) {
    assert.deepEqual(inspectMockT2Load(catalog(), [], draft(1, { unit })), { status: "review", issue: "scope_mismatch" });
  }
});

test("selecciona camión y chofer T2 vigentes y fija sus recursos y límites nominales", () => {
  const { load } = fixed(catalog());
  assert.equal(load.id, "MOCK-LOAD-1");
  assert.equal(load.resources.unit.id, truck.id);
  assert.equal(load.resources.driver.id, driver.id);
  assert.equal(load.resources.trailer, null);
  assert.deepEqual(load.resources.unit.nominal, truck.nominal);
  assert.deepEqual(load.resources.effectiveCapacity, { rule: "unit_only",
    crates: { value: 4, sources: [evidence] }, kilograms: { value: 200, sources: [evidence] } });
  assert.deepEqual(load.calculated, { crates: 3, kilograms: 150 });
});

test("mantiene revisable una selección sin chofer vigente o ventana acreditada", () => {
  const expired = { ...assignment, validity: windowAt(0, 150) };
  for (const fleet of [catalog({ assignments: [] }), catalog({ assignments: [expired] }),
    catalog({ drivers: [{ ...driver, active: false }] })]) {
    assert.deepEqual(inspectMockT2Load(fleet, [], draft()), { status: "review", issue: "no_current_driver" });
  }
  assert.deepEqual(inspectMockT2Load(catalog(), [], draft(1, { window: null })), { status: "review", issue: "window_unaccredited" });
  const unaccredited = { ...windowAt(100, 200), evidence: { ...evidence, version: "" } };
  assert.deepEqual(inspectMockT2Load(catalog(), [], draft(1, { window: unaccredited })), { status: "review", issue: "window_unaccredited" });
});

test("una reasignación conserva el chofer histórico y permite dos cargas secuenciales del mismo camión", () => {
  const original = fixed(catalog());
  const reassigned = catalog({
    revision: "MOCK-CATALOG-V2", assignments: [
      { ...assignment, validity: windowAt(0, 200) },
      { ...assignment, id: "MOCK-REASSIGNED", driverId: newDriver.id, validity: { from: 200, until: null, evidence } },
    ],
  });
  const second = fixed(reassigned, draft(2, { window: windowAt(200, 250) }), original.loads);
  assert.equal(second.loads[0], original.load);
  assert.equal(second.loads[0].resources.driver.id, driver.id);
  assert.equal(second.load.resources.driver.id, newDriver.id);
  assert.equal(second.load.resources.unit.id, second.loads[0].resources.unit.id);
  assert.notEqual(second.load.id, second.loads[0].id);
  assert.deepEqual(inspectMockT2Load(reassigned, second.loads, draft(2, { window: windowAt(300, 350) })),
    { status: "review", issue: "duplicate_load" });
});

test("impide simultaneidad por unidad, chofer o carreta incluso tras un cambio de catálogo", () => {
  const withTrailer = { ...assignment, trailerId: trailer.id };
  const initial = catalog({ assignments: [withTrailer],
    compatibility: [{ unitId: truck.id, trailerId: trailer.id, rule: "sum", evidence }] });
  const original = fixed(initial);
  const overlapping = windowAt(150, 250);
  const sameUnit = inspectMockT2Load(initial, original.loads, draft(2, { window: overlapping }));
  assert.deepEqual(sameUnit, { status: "review", issue: "resource_overlap", conflictingLoadId: original.load.id });
  const alternateTruck = { ...truck, id: "MOCK-TRUCK-2", code: code("unit", 3) };
  for (const resources of [{ driverId: driver.id, trailerId: null }, { driverId: newDriver.id, trailerId: trailer.id }]) {
    const nextFleet = catalog({ units: [truck, alternateTruck], assignments: [{ ...assignment, ...resources, unitId: alternateTruck.id }],
      compatibility: [{ unitId: alternateTruck.id, trailerId: trailer.id, rule: "sum", evidence }] });
    assert.deepEqual(inspectMockT2Load(nextFleet, original.loads, draft(2, { window: overlapping, unit: { ...unitRef, id: alternateTruck.id } })),
      { status: "review", issue: "resource_overlap", conflictingLoadId: original.load.id });
  }
});

test("detecta asignaciones maestras incompatibles dentro de la ventana simulada", () => {
  const another = { ...assignment, id: "MOCK-OTHER-ASSIGNMENT", unitId: tractor.id };
  assert.deepEqual(inspectMockT2Load(catalog({ assignments: [assignment, another] }), [], draft()),
    { status: "review", issue: "assignment_conflict" });
  const overlap = { ...assignment, id: "MOCK-OTHER-DRIVER", driverId: newDriver.id, validity: windowAt(180, 220) };
  assert.deepEqual(inspectMockT2Load(catalog({ assignments: [assignment, overlap] }), [], draft()),
    { status: "review", issue: "assignment_conflict" });
});

test("compone camión o tracto con carreta solo cuando la compatibilidad está acreditada", () => {
  const withTrailer = { ...assignment, trailerId: trailer.id };
  const compatibility = { unitId: truck.id, trailerId: trailer.id, rule: "sum" as const, evidence };
  const truckLoad = fixed(catalog({ assignments: [withTrailer], compatibility: [compatibility] })).load;
  assert.equal(truckLoad.resources.trailer.id, trailer.id);
  assert.equal(truckLoad.resources.effectiveCapacity.crates.value, 6);
  assert.equal(truckLoad.resources.effectiveCapacity.kilograms.value, 300);
  for (const entries of [[], [compatibility, compatibility], [{ ...compatibility, rule: "trailer_only" as const }]]) {
    assert.deepEqual(inspectMockT2Load(catalog({ assignments: [withTrailer], compatibility: entries }), [], draft()),
      { status: "review", issue: "trailer_compatibility_unaccredited" });
  }
  const tractorDraft = draft(1, { unit: { ...unitRef, id: tractor.id }, groups: [group("MOCK-LOAD-1", 24)], loadWeight: amount(90) });
  const tractorLoad = fixed(catalog({ assignments: [{ ...withTrailer, unitId: tractor.id }],
    compatibility: [{ ...compatibility, unitId: tractor.id, rule: "trailer_only" }] }), tractorDraft).load;
  assert.equal(tractorLoad.resources.effectiveCapacity.crates.value, 2);
  assert.equal(tractorLoad.resources.effectiveCapacity.kilograms.value, 100);
  assert.deepEqual(inspectMockT2Load(catalog({ assignments: [{ ...assignment, unitId: tractor.id }] }), [], tractorDraft),
    { status: "review", issue: "trailer_required" });
});

test("capacidad desconocida conserva la propuesta, y falta de densidad no se convierte en cero", () => {
  const unknown = { ...truck, nominal: { crates: null, kilograms: null } };
  const assessed = proposed(catalog({ units: [unknown] }));
  assert.equal(assessed.projection.resources.effectiveCapacity.crates, null);
  assert.equal(assessed.confirmationKey, null);
  assert.deepEqual(assessed.projection.diagnostics.map(item => item.missing), ["effective_capacity", "effective_capacity"]);
  const pending = draft(1, { groups: [group("MOCK-LOAD-1", 25, null)], loadWeight: null });
  const incomplete = proposed(catalog(), pending);
  assert.deepEqual(incomplete.projection.calculated, { crates: null, kilograms: null });
  assert.deepEqual(incomplete.projection.diagnostics.map(item => item.missing), ["calculated_load", "calculated_load"]);
  assert.equal(fixed(catalog(), pending).load.calculated.crates, null);
});

test("sobrecarga permite fijar con aceptación explícita y revalida cambios de densidad o capacidad", () => {
  const input = draft(1, { groups: [group("MOCK-LOAD-1", 50)], loadWeight: amount(220) });
  const fleet = catalog();
  const inspect = proposed(fleet, input);
  assert.deepEqual(inspect.projection.warnings, [
    { dimension: "crates", capacity: 4, load: 5, excess: 1 },
    { dimension: "kilograms", capacity: 200, load: 220, excess: 20 },
  ]);
  const acceptance = { key: inspect.confirmationKey, acceptedBy: "MOCK-OPERADOR", acceptedAt: 90 };
  assert.equal(fixMockT2Load(fleet, [], input).status, "confirmation_required");
  assert.equal(fixMockT2Load(fleet, [], input, { ...acceptance, acceptedBy: "" }).status, "confirmation_required");
  const accepted = fixMockT2Load(fleet, [], input, acceptance);
  assert.equal(accepted.status, "fixed");
  assert.deepEqual(accepted.load.overloadAcceptance, acceptance);
  const newDensity = { ...input, groups: [group(input.id, 50, 12, "MOCK-V2")] };
  assert.equal(fixMockT2Load(fleet, [], newDensity, acceptance).status, "confirmation_required");
  const newCapacity = catalog({ units: [{ ...truck, nominal: { ...truck.nominal, crates: amount(3) } }] });
  assert.equal(fixMockT2Load(newCapacity, [], input, acceptance).status, "confirmation_required");
});

test("un cambio posterior de capacidad preserva el snapshot histórico", () => {
  const historical = fixed(catalog());
  const newTruck = { ...truck, revision: "MOCK-V2", nominal: { ...truck.nominal, crates: amount(10) } };
  const replacement = catalog({ revision: "MOCK-CATALOG-V2", units: [newTruck] });
  const future = fixed(replacement, draft(2, { window: windowAt(200, 250) }), historical.loads);
  assert.equal(future.loads[0].resources.unit.nominal.crates.value, 4);
  assert.equal(future.loads[0].resources.effectiveCapacity.crates.value, 4);
  assert.equal(future.loads[0].catalogRevision, "MOCK-CATALOG-V1");
  assert.equal(future.load.resources.effectiveCapacity.crates.value, 10);
});

test("seleccionar, descartar y fijar flota conservan la reserva B2 y la existencia física", () => {
  const sourceFields = { Title: "MOCK-REF", cliente: "MOCK-CLIENTE" };
  const commercial = projectWarehouseT2SalesOrdersForQa(
    [{ id: "MOCK-ORDER", fields: { ...sourceFields, Estado_venta: "Confirmado" } }],
    [{ id: "MOCK-LINE", fields: { ...sourceFields, Proveedor: "MOCK-PROV", Producto0: "MOCK-GALLINA", Ave: "H",
      unidades: "UND", cantidad: 25 } }],
  );
  const projection = projectWarehouseT2Dispatch(commercial, demandSnapshot, {
    snapshot: demandSnapshot,
    suppliers: [{ literal: "MOCK-PROV", supplierId: "MOCK-PROV", evidence }],
    lines: [{ externalOrderId: "MOCK-ORDER", externalLineId: "MOCK-LINE", labels: commercial.orders[0].lines[0], evidence,
      ...product, units: { quantity: "UND" }, basis: { confirmed: "total" } }],
  });
  const demand = { namespace: demandSnapshot.namespace, externalOrderId: "MOCK-ORDER", externalLineId: "MOCK-LINE", field: "quantity" as const };
  const availability = { scope: "MOCK-WAREHOUSE", id: "MOCK-SALDO" };
  const start = createMockT2InventorySession(projection, availability.scope, [{
    id: "MOCK-STOCK", location: { kind: "stock", id: "MOCK-LOC" }, product: { ...product, supplierId: "MOCK-PROV", unit: "UND" },
    originRef: "MOCK-RECIBO", opening: { quantity: 50, evidence },
  }], [{ id: availability.id, members: [{ positionId: "MOCK-STOCK", eligibility: "eligible" }] }], [{ demand, availability }]);
  const reservation = reserveMockT2Inventory(start, { key: "MOCK-RES", snapshot: demandSnapshot, lines: [{
    demand, availability, unit: "UND", quantity: 25, expectedDemandVersion: 0, expectedAvailabilityVersion: 0,
  }] });
  assert.equal(reservation.outcome.status, "confirmed");
  const before = structuredClone(reservation.session);
  const loads: readonly MockT2FixedLoad[] = [];
  const selection = proposed(catalog(), draft(1, { reservationKeys: ["MOCK-RES"] }), loads);
  assert.deepEqual(selection.projection.reservationKeys, ["MOCK-RES"]);
  assert.deepEqual(loads, []); // The caller may discard the proposal without applying a transition.
  const recorded = fixed(catalog(), draft(1, { reservationKeys: ["MOCK-RES"] }), loads);
  assert.deepEqual(recorded.load.reservationKeys, ["MOCK-RES"]);
  assert.deepEqual(reservation.session, before);
  assert.equal(readMockDispatchBalances(reservation.session.ledger, demand).availability.remaining, 25);
  assert.equal(reservation.session.inventory.positions.get("MOCK-STOCK").physical, 50);
});

test("evita contar dos veces un grupo de conversión o usar un grupo de otra carga", () => {
  const input = draft();
  for (const groups of [[...input.groups, ...input.groups], [group("MOCK-OTRA-CARGA", 25)]]) {
    assert.deepEqual(inspectMockT2Load(catalog(), [], { ...input, groups }), { status: "review", issue: "invalid_draft" });
  }
});
