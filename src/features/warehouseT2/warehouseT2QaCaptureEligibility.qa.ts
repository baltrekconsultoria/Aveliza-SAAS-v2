import assert from "node:assert/strict";
import { WAREHOUSE_T2_QA_MAX_CRATES, isWarehouseT2QaCrateCount, validateWarehouseT2QaCapture } from "./warehouseT2QaCaptureEligibility";
import { findWarehouseT2QaCrateType } from "./warehouseT2QaCrateTypes";

const crate = findWarehouseT2QaCrateType("M")!;
const valid = { reading: { online: true, stable: true, weightKg: 96 }, crateCount: 10, tarePerCrateKg: crate.tareKg, birdsPerCrate: 6, actualBirds: 60, product: { code: "M", description: "Macho", source: "qa_shortcut" as const }, container: { mode: "catalog" as const, code: crate.code, tareKg: crate.tareKg }, numericEditPending: false };

assert.equal(WAREHOUSE_T2_QA_MAX_CRATES, 10);
for (const quantity of [1, 4, 5, 10]) assert.equal(isWarehouseT2QaCrateCount(quantity), true, `${quantity} jabas is allowed`);
for (const quantity of [0, 11, -1, 1.5, Number.NaN, Infinity]) assert.equal(isWarehouseT2QaCrateCount(quantity), false, `${quantity} is rejected`);
assert.deepEqual(validateWarehouseT2QaCapture(valid), { ok: true }, "10 × 7 kg tare can capture with gross greater than 70 kg");
assert.deepEqual(validateWarehouseT2QaCapture({ ...valid, reading: { ...valid.reading, weightKg: 70 } }), { ok: false, reason: "gross_not_above_tare" });
assert.deepEqual(validateWarehouseT2QaCapture({ ...valid, crateCount: 11 }), { ok: false, reason: "crate_count_invalid" });
assert.deepEqual(validateWarehouseT2QaCapture({ ...valid, product: null }), { ok: false, reason: "product_missing" });
assert.deepEqual(validateWarehouseT2QaCapture({ ...valid, birdsPerCrate: 0 }), { ok: false, reason: "density_invalid" });
assert.deepEqual(validateWarehouseT2QaCapture({ ...valid, container: null }), { ok: false, reason: "container_missing" });
assert.deepEqual(validateWarehouseT2QaCapture({ ...valid, tarePerCrateKg: 2.1 }), { ok: false, reason: "tare_incoherent" });
assert.deepEqual(validateWarehouseT2QaCapture({ ...valid, numericEditPending: true }), { ok: false, reason: "numeric_edit_pending" });
console.log("warehouseT2 QA capture eligibility: PASS");
