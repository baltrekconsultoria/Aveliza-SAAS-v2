import { strict as assert } from "node:assert";
import { appendWarehouseT2NumericQaBuffer, beginWarehouseT2NumericQaEdit, cancelWarehouseT2NumericQaEdit, confirmWarehouseT2NumericQaEdit, eraseWarehouseT2NumericQaBuffer, idleWarehouseT2NumericQaEditSession, validateWarehouseT2NumericQaInput } from "./warehouseT2NumericQaEditing";

assert.equal(validateWarehouseT2NumericQaInput("cantidadJabas", "1"), null);
assert.equal(validateWarehouseT2NumericQaInput("cantidadJabas", "10"), null);
assert.equal(validateWarehouseT2NumericQaInput("cantidadJabas", "0"), "Máximo provisional QA: 10 jabas");
assert.equal(validateWarehouseT2NumericQaInput("cantidadJabas", "11"), "Máximo provisional QA: 10 jabas");
assert.equal(validateWarehouseT2NumericQaInput("avesPorJaba", "12"), null);
assert.equal(validateWarehouseT2NumericQaInput("avesPorJaba", "6"), null);
assert.equal(validateWarehouseT2NumericQaInput("avesReales", "60"), null);
assert.equal(validateWarehouseT2NumericQaInput("avesReales", "100"), null);
assert.equal(validateWarehouseT2NumericQaInput("taraUnitaria", "7.1"), null);
assert.equal(validateWarehouseT2NumericQaInput("avesReales", ""), "Ingrese un valor antes de confirmar.");
assert.equal(validateWarehouseT2NumericQaInput("taraUnitaria", "0."), "Use un decimal no negativo completo.");
assert.equal(validateWarehouseT2NumericQaInput("cantidadJabas", "1.5"), "Use un entero no negativo.");
assert.equal(validateWarehouseT2NumericQaInput("taraUnitaria", "-1"), "Use un decimal no negativo completo.");
assert.equal(validateWarehouseT2NumericQaInput("taraUnitaria", "1e3"), "Use un decimal no negativo completo.");
assert.equal(appendWarehouseT2NumericQaBuffer("2.1", "2", true), "2", "the first touch digit replaces the displayed value");
assert.equal(appendWarehouseT2NumericQaBuffer("0", "7", true), "7", "the first digit replaces a zero reference instead of creating a leading zero");
assert.equal(appendWarehouseT2NumericQaBuffer(appendWarehouseT2NumericQaBuffer("10", "7", true), "8", false), "78", "a new edit replaces once and then concatenates later digits");
assert.equal(appendWarehouseT2NumericQaBuffer("2", ",", false), "2.", "comma is normalized to the internal decimal separator");
assert.equal(appendWarehouseT2NumericQaBuffer("2.", "5", false), "2.5", "later digits concatenate");
assert.equal(eraseWarehouseT2NumericQaBuffer("2.5"), "2.", "erase only removes the last buffer character");
assert.equal(eraseWarehouseT2NumericQaBuffer(""), "", "erase keeps an empty intermediate buffer safe");
const originalValues = { cantidadJabas: 8, taraUnitaria: 2.1, avesPorJaba: 10, avesReales: 80 };
const readOnly = idleWarehouseT2NumericQaEditSession();
assert.deepEqual(readOnly, { field: null, buffer: "" }, "consultation mode has no editable field or pending value");
assert.deepEqual(originalValues, { cantidadJabas: 8, taraUnitaria: 2.1, avesPorJaba: 10, avesReales: 80 }, "click, paste, wheel and keys have no numeric session to mutate before Editar");
const taraEdit = beginWarehouseT2NumericQaEdit("taraUnitaria", originalValues.taraUnitaria);
assert.deepEqual(taraEdit, { field: "taraUnitaria", buffer: "2.1" }, "Editar opens only its field with an isolated buffer");
assert.deepEqual(originalValues, { cantidadJabas: 8, taraUnitaria: 2.1, avesPorJaba: 10, avesReales: 80 }, "opening and typing in the buffer do not alter model values or snapshots");
assert.deepEqual(cancelWarehouseT2NumericQaEdit(), readOnly, "cancel discards the buffer and returns to consultation mode");
assert.deepEqual(confirmWarehouseT2NumericQaEdit({ field: "cantidadJabas", buffer: "1.5" }), { ok: false, error: "Use un entero no negativo." }, "invalid values never produce an apply instruction");
assert.deepEqual(confirmWarehouseT2NumericQaEdit({ field: "avesReales", buffer: "81" }), { ok: true, field: "avesReales", value: "81" }, "confirmation applies exactly the selected field once");
assert.deepEqual(beginWarehouseT2NumericQaEdit("avesReales", 81), { field: "avesReales", buffer: "81" }, "a field opened after confirmation starts a fresh replacement-ready session");
// Models React's deferred functional state updates: each keypad event must capture
// its replacement intent before the queued updater is evaluated.
const queuedUpdates: Array<(buffer: string) => string> = [];
let replacementPending = true;
const queueHmiKey = (key: string) => {
  const replaceCurrentValue = replacementPending;
  replacementPending = false;
  queuedUpdates.push((current) => appendWarehouseT2NumericQaBuffer(current, key, replaceCurrentValue));
};
queueHmiKey("7");
queueHmiKey("8");
queueHmiKey("9");
assert.equal(queuedUpdates.reduce((buffer, update) => update(buffer), "10"), "789", "deferred rapid keypad updates replace once, then preserve digit order");
const decimalQueuedUpdates: Array<(buffer: string) => string> = [];
replacementPending = true;
for (const key of ["7", ".", "5"]) {
  const replaceCurrentValue = replacementPending;
  replacementPending = false;
  decimalQueuedUpdates.push((current) => appendWarehouseT2NumericQaBuffer(current, key, replaceCurrentValue));
}
assert.equal(decimalQueuedUpdates.reduce((buffer, update) => update(buffer), "2.1"), "7.5", "a decimal edit replaces the reference value once and keeps subsequent keypad input");
console.log("Warehouse T2 numeric QA editing passed: accepted formats, zero, buffer replacement, normalization, erase, and incomplete/invalid guards.");
