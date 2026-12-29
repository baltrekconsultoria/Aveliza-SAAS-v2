import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { qaTraceabilityExample, calculateQaMerma } from "./warehouseT2QaTraceabilityModel";

const preview = readFileSync(new URL("./WarehouseT2PreviewPage.tsx", import.meta.url), "utf8");
const view = readFileSync(new URL("./WarehouseT2QaTraceabilityView.tsx", import.meta.url), "utf8");
const state = qaTraceabilityExample("2026-11-06T10:00:00.000Z");

assert.match(preview, /"traceability"/, "sixth tab is integrated in Preview state");
assert.match(preview, /Trazabilidad QA/, "QA tab has an operator-visible label");
assert.match(preview, /WarehouseT2QaTraceabilityView/, "Preview renders the interactive traceability view");
assert.match(view, /SIMULACIÓN QA - NO REPRESENTA INVENTARIO NI REGISTROS OPERATIVOS/, "permanent QA disclaimer is visible");
assert.match(view, /Crear lote QA/, "manual lot creation is actionable");
assert.match(view, /Confirmar pesada QA/, "manual weighing confirmation is actionable");
assert.match(view, /Cargar ejemplo QA/, "example flow is actionable");
assert.match(view, /Reiniciar/, "reset is actionable");
assert.match(view, /role="status"/, "registration outcomes are announced accessibly");
assert.doesNotMatch(view + preview, /supabase|fetch\(|localStorage|sessionStorage|indexedDB/, "demo has no storage or external write path");
assert.equal(state.lots.length, 1); assert.equal(state.tickets.length, 2); assert.equal(state.weighings.length, 2);
const [receipt, transfer] = state.weighings;
assert.equal(receipt.id, "PSD-001"); assert.equal(transfer.id_pesada_origen, receipt.id);
assert.notEqual(receipt.captureId, transfer.captureId, "example does not duplicate captures");
const merma = calculateQaMerma(receipt, transfer); assert.equal(merma.ok, true); if (merma.ok) { assert.equal(merma.value.kg, -25); assert.equal(merma.value.percentage, -2.5); }
console.log("Warehouse T2 QA traceability view passed: interactive isolated demo is integrated.");
