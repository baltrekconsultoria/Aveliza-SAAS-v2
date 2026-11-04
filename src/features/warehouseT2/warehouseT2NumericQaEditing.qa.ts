import { strict as assert } from "node:assert";
import { appendWarehouseT2NumericQaBuffer, eraseWarehouseT2NumericQaBuffer, validateWarehouseT2NumericQaInput } from "./warehouseT2NumericQaEditing";

assert.equal(validateWarehouseT2NumericQaInput("cantidadJabas", "0"), null);
assert.equal(validateWarehouseT2NumericQaInput("avesPorJaba", "12"), null);
assert.equal(validateWarehouseT2NumericQaInput("taraUnitaria", "2.10"), null);
assert.equal(validateWarehouseT2NumericQaInput("avesReales", ""), "Ingrese un valor antes de confirmar.");
assert.equal(validateWarehouseT2NumericQaInput("taraUnitaria", "0."), "Use un decimal no negativo completo.");
assert.equal(validateWarehouseT2NumericQaInput("cantidadJabas", "1.5"), "Use un entero no negativo.");
assert.equal(validateWarehouseT2NumericQaInput("taraUnitaria", "-1"), "Use un decimal no negativo completo.");
assert.equal(validateWarehouseT2NumericQaInput("taraUnitaria", "1e3"), "Use un decimal no negativo completo.");
assert.equal(appendWarehouseT2NumericQaBuffer("2.1", "2", true), "2", "the first touch digit replaces the displayed value");
assert.equal(appendWarehouseT2NumericQaBuffer("2", ",", false), "2.", "comma is normalized to the internal decimal separator");
assert.equal(appendWarehouseT2NumericQaBuffer("2.", "5", false), "2.5", "later digits concatenate");
assert.equal(eraseWarehouseT2NumericQaBuffer("2.5"), "2.", "erase only removes the last buffer character");
assert.equal(eraseWarehouseT2NumericQaBuffer(""), "", "erase keeps an empty intermediate buffer safe");
console.log("Warehouse T2 numeric QA editing passed: accepted formats, zero, buffer replacement, normalization, erase, and incomplete/invalid guards.");
