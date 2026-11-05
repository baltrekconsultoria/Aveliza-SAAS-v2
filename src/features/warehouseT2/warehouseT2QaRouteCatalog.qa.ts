import { strict as assert } from "node:assert";
import { validateWarehouseT2QaRoute, validateWarehouseT2QaRouteCatalog, type WarehouseT2QaLocation, type WarehouseT2QaRoute, type WarehouseT2QaRouteCatalog } from "./warehouseT2QaRouteCatalog";

const locations: readonly WarehouseT2QaLocation[] = [
  { id: "qa-t1", label: "T1 (QA)", active: true },
  { id: "qa-temporal-m1", label: "Temporal M1 (QA)", active: true },
  { id: "qa-fijo-m1", label: "Fijo M1 (QA)", active: true },
  { id: "qa-peladero", label: "Peladero (QA)", active: true },
  { id: "qa-m7-fria", label: "M7 fría (QA)", active: true },
  { id: "qa-m7-congeladora-1", label: "M7 congeladora 1 (QA)", active: true },
  { id: "qa-m7-congeladora-2", label: "M7 congeladora 2 (QA)", active: true },
  { id: "qa-m7-congeladora-3", label: "M7 congeladora 3 (QA)", active: true },
  { id: "qa-m7-congeladora-4", label: "M7 congeladora 4 (QA)", active: true },
  { id: "qa-movil", label: "Móvil (QA)", active: true },
  { id: "qa-inactivo", label: "Ubicación inactiva (QA)", active: false },
];

/** Demonstrative QA fixtures, not production IDs or an exhaustive route set. */
const routes: readonly WarehouseT2QaRoute[] = [
  { id: "qa-r-t1-temporal", originId: "qa-t1", destinationId: "qa-temporal-m1", movementType: "RECEPTION", active: true },
  { id: "qa-r-t1-fijo", originId: "qa-t1", destinationId: "qa-fijo-m1", movementType: "RECEPTION", active: true },
  { id: "qa-r-t1-movil-crossdock", originId: "qa-t1", destinationId: "qa-movil", movementType: "CROSS_DOCK", active: true },
  { id: "qa-r-temporal-fijo", originId: "qa-temporal-m1", destinationId: "qa-fijo-m1", movementType: "TRANSFER", active: true },
  { id: "qa-r-temporal-peladero", originId: "qa-temporal-m1", destinationId: "qa-peladero", movementType: "TRANSFER", active: true },
  { id: "qa-r-fijo-peladero", originId: "qa-fijo-m1", destinationId: "qa-peladero", movementType: "TRANSFER", active: true },
  { id: "qa-r-temporal-m7-fria", originId: "qa-temporal-m1", destinationId: "qa-m7-fria", movementType: "TRANSFER", active: true },
  { id: "qa-r-fijo-m7-c1", originId: "qa-fijo-m1", destinationId: "qa-m7-congeladora-1", movementType: "TRANSFER", active: true },
  { id: "qa-r-peladero-m7-c2", originId: "qa-peladero", destinationId: "qa-m7-congeladora-2", movementType: "TRANSFER", active: true },
  { id: "qa-r-almacen-movil", originId: "qa-fijo-m1", destinationId: "qa-movil", movementType: "TRANSFER", active: true },
  { id: "qa-r-movil-retorno", originId: "qa-movil", destinationId: "qa-fijo-m1", movementType: "RETURN", active: true },
  { id: "qa-r-inactiva", originId: "qa-temporal-m1", destinationId: "qa-m7-congeladora-3", movementType: "TRANSFER", active: false },
];

const catalog: WarehouseT2QaRouteCatalog = { locations, routes };
const request = (originId: string, destinationId: string, movementType: string) => ({ originId, destinationId, movementType });
const reasonOf = (result: ReturnType<typeof validateWarehouseT2QaRoute>) => {
  assert.equal(result.ok, false);
  if (result.ok) throw new Error("Expected route validation to fail.");
  return result.reason;
};

// A: configured active route. I: two independently configured routes are valid.
const active = validateWarehouseT2QaRoute(catalog, request("qa-t1", "qa-temporal-m1", "RECEPTION"));
assert.equal(active.ok, true);
const secondValid = validateWarehouseT2QaRoute(catalog, request("qa-temporal-m1", "qa-fijo-m1", "TRANSFER"));
assert.equal(secondValid.ok, true);

// B/C/D: inactive, absent, and mismatched movement type routes.
assert.equal(reasonOf(validateWarehouseT2QaRoute(catalog, request("qa-temporal-m1", "qa-m7-congeladora-3", "TRANSFER"))), "route_inactive");
assert.equal(reasonOf(validateWarehouseT2QaRoute(catalog, request("qa-m7-fria", "qa-movil", "TRANSFER"))), "route_not_configured");
assert.equal(reasonOf(validateWarehouseT2QaRoute(catalog, request("qa-t1", "qa-temporal-m1", "TRANSFER"))), "movement_type_not_compatible");

// E/F/G: endpoint existence, activity, and equality.
assert.equal(reasonOf(validateWarehouseT2QaRoute(catalog, request("missing", "qa-fijo-m1", "TRANSFER"))), "origin_not_found");
assert.equal(reasonOf(validateWarehouseT2QaRoute(catalog, request("qa-inactivo", "qa-fijo-m1", "TRANSFER"))), "origin_inactive");
assert.equal(reasonOf(validateWarehouseT2QaRoute(catalog, request("qa-fijo-m1", "qa-fijo-m1", "TRANSFER"))), "origin_equals_destination");

// H: inconsistent catalogs are rejected before evaluating a request.
const duplicateConfiguration: WarehouseT2QaRouteCatalog = { locations, routes: [...routes, { ...routes[0], id: "qa-r-duplicate" }] };
const catalogIssue = validateWarehouseT2QaRouteCatalog(duplicateConfiguration);
assert.deepEqual(catalogIssue, { ok: false, reason: "duplicate_route_configuration" });
assert.equal(reasonOf(validateWarehouseT2QaRoute(duplicateConfiguration, request("qa-t1", "qa-temporal-m1", "RECEPTION"))), "duplicate_route_configuration");

// J/K/L: mobile continuation, direct cross-dock, and five configurable M7 chambers.
const mobileReturn = validateWarehouseT2QaRoute(catalog, request("qa-movil", "qa-fijo-m1", "RETURN"));
assert.equal(mobileReturn.ok, true);
const crossDock = validateWarehouseT2QaRoute(catalog, request("qa-t1", "qa-movil", "CROSS_DOCK"));
assert.equal(crossDock.ok, true);
const m7Locations = locations.filter((location) => location.id.startsWith("qa-m7-"));
assert.equal(m7Locations.length, 5);
assert.equal(m7Locations.filter((location) => location.id === "qa-m7-fria").length, 1);
assert.equal(m7Locations.filter((location) => location.id.includes("congeladora")).length, 4);

// M/N/O: input stays unchanged, result is deterministic, and the API has no stock projection.
const before = JSON.stringify(catalog);
const first = validateWarehouseT2QaRoute(catalog, request("qa-t1", "qa-movil", "CROSS_DOCK"));
const second = validateWarehouseT2QaRoute(catalog, request("qa-t1", "qa-movil", "CROSS_DOCK"));
assert.equal(JSON.stringify(catalog), before);
assert.deepEqual(first, second);
assert.equal("stock" in first, false);
assert.equal("balance" in first, false);
assert.equal("availability" in first, false);

console.log("Warehouse T2 QA route catalog passed: configuration-driven, deterministic, and isolated from stock.");
