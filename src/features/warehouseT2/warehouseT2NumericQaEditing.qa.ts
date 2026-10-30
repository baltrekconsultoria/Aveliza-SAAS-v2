import { strict as assert } from "node:assert";
import { validateWarehouseT2NumericQaInput } from "./warehouseT2NumericQaEditing";

assert.equal(validateWarehouseT2NumericQaInput("cantidadJabas", "0"), null);
assert.equal(validateWarehouseT2NumericQaInput("avesPorJaba", "12"), null);
assert.equal(validateWarehouseT2NumericQaInput("taraUnitaria", "2.10"), null);
assert.equal(validateWarehouseT2NumericQaInput("avesReales", ""), "Ingrese un valor antes de confirmar.");
assert.equal(validateWarehouseT2NumericQaInput("taraUnitaria", "0."), "Use un decimal no negativo completo.");
assert.equal(validateWarehouseT2NumericQaInput("cantidadJabas", "1.5"), "Use un entero no negativo.");
assert.equal(validateWarehouseT2NumericQaInput("taraUnitaria", "-1"), "Use un decimal no negativo completo.");
assert.equal(validateWarehouseT2NumericQaInput("taraUnitaria", "1e3"), "Use un decimal no negativo completo.");
console.log("Warehouse T2 numeric QA editing passed: accepted formats, zero, and incomplete/invalid buffer guards.");
