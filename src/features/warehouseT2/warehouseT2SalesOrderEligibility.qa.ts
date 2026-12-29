import assert from "node:assert/strict";
import {
  classifyWarehouseT2SalesOrderStatus,
  evaluateWarehouseT2SalesOrderEligibility,
} from "./warehouseT2SalesOrderEligibility";
import { adaptWarehouseT2GraphPayload } from "./warehouseT2SharePointSalesOrderAdapter";
import { mapWarehouseT2SalesOrders } from "./warehouseT2SalesOrderMapping";

const statusCases: Array<[unknown, string, boolean]> = [
  ["Confirmado", "eligible_by_status", true],
  ["Pre-venta", "ineligible_presale", false],
  [null, "unresolved_missing", false],
  [undefined, "unresolved_missing", false],
  ["", "unresolved_unrecognized", false],
  ["Pendiente", "unresolved_unrecognized", false],
  ["confirmado", "unresolved_unrecognized", false],
  ["CONFIRMADO", "unresolved_unrecognized", false],
  ["Confirmado ", "unresolved_unrecognized", false],
  [12, "unresolved_invalid_type", false],
  [true, "unresolved_invalid_type", false],
  [[], "unresolved_invalid_type", false],
  [{}, "unresolved_invalid_type", false],
];

for (const [value, classification, eligibleByStatus] of statusCases) {
  assert.deepEqual(classifyWarehouseT2SalesOrderStatus(value), { classification, eligibleByStatus });
}

assert.deepEqual(
  evaluateWarehouseT2SalesOrderEligibility({ fields: { Estado_venta: "Confirmado", Title: "must-not-be-used" } }),
  { technicalId: null, technicalIdStatus: "missing", classification: "eligible_by_status", eligibleByStatus: true },
);
assert.deepEqual(
  evaluateWarehouseT2SalesOrderEligibility({ id: 42, fields: { Estado_venta: "Confirmado" } }),
  { technicalId: null, technicalIdStatus: "invalid_type", classification: "eligible_by_status", eligibleByStatus: true },
);
assert.deepEqual(
  evaluateWarehouseT2SalesOrderEligibility({ id: "header-missing-status", fields: {} }),
  { technicalId: "header-missing-status", technicalIdStatus: "present", classification: "unresolved_missing", eligibleByStatus: false },
);
assert.deepEqual(
  evaluateWarehouseT2SalesOrderEligibility({ id: "header-without-fields" }),
  { technicalId: "header-without-fields", technicalIdStatus: "present", classification: "unresolved_missing", eligibleByStatus: false },
);

const frozenItem = Object.freeze({
  id: "header-immutable",
  fields: Object.freeze({ Estado_venta: "Confirmado", Title: "PV-IMMUTABLE" }),
});
const frozenBefore = structuredClone(frozenItem);
evaluateWarehouseT2SalesOrderEligibility(frozenItem);
assert.deepEqual(frozenItem, frozenBefore, "eligibility evaluation must not mutate its input");

// Each snapshot is evaluated independently; no previous result is retained.
const snapshotA = { id: "header-same-id", fields: { Estado_venta: "Pre-venta" } };
const snapshotB = { id: "header-same-id", fields: { Estado_venta: "Confirmado" } };
assert.equal(evaluateWarehouseT2SalesOrderEligibility(snapshotA).classification, "ineligible_presale");
assert.deepEqual(evaluateWarehouseT2SalesOrderEligibility(snapshotB), {
  technicalId: "header-same-id", technicalIdStatus: "present", classification: "eligible_by_status", eligibleByStatus: true,
});

// The complementary projection leaves the established adapter/mapper boundary untouched.
const headers = [{ id: "header-compatible", fields: { Title: "PV-COMPATIBLE", cliente: "Cliente QA", Estado_venta: "Confirmado" } }];
const details = [{ id: "line-compatible", fields: {
  Title: "PV-COMPATIBLE", cliente: "Cliente QA", cantidad: 1, cantidadhembra: 2, cantidadmacho: 3,
  Cantidad_confirmada: 4, Hembra_Confirmado: 5, Macho_confirmado: 6,
} }, { id: "line-compatible-orphan", fields: { Title: "PV-ORPHAN", cliente: "Cliente QA" } }];
const before = mapWarehouseT2SalesOrders(adaptWarehouseT2GraphPayload(headers, details).headers, adaptWarehouseT2GraphPayload(headers, details).details);
evaluateWarehouseT2SalesOrderEligibility(headers[0]);
const after = mapWarehouseT2SalesOrders(adaptWarehouseT2GraphPayload(headers, details).headers, adaptWarehouseT2GraphPayload(headers, details).details);
assert.deepEqual(after, before, "eligibility must not alter adapter or mapper output");
assert.ok(after.issues.some((issue) => issue.code === "orphan_detail_title"));
assert.deepEqual(after.orders[0].lines[0], {
  externalLineId: "line-compatible", productName: null, birdType: null, supplierName: null, unit: null,
  quantity: 1, femaleQuantity: 2, maleQuantity: 3,
  presaleQuantity: 4, presaleFemaleQuantity: 5, presaleMaleQuantity: 6,
});

console.log("warehouse T2 sales order eligibility QA: PASS");
