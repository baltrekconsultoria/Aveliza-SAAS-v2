import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { applyWarehouseT2QaShortcut, initialWarehouseT2QaShortcuts, listActiveWarehouseT2QaShortcuts } from "./warehouseT2QaShortcuts";
import { validateWarehouseT2QaCapture } from "./warehouseT2QaCaptureEligibility";

const read = (name: string) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8");
const preview = read("WarehouseT2PreviewPage.tsx"); const hmi = read("WarehouseT2WeighingHmi.tsx");
const fnBody = (source: string, name: string) => { const start = source.indexOf(`function ${name}(`); assert.ok(start >= 0, `${name} exists`); const open = source.indexOf("{", start); let depth = 0; for (let i = open; i < source.length; i += 1) { if (source[i] === "{") depth += 1; if (source[i] === "}" && --depth === 0) return source.slice(open, i + 1); } throw new Error("unbalanced"); };

// Root cause guard: the HMI button must not be wired to a product-only reset.
assert.doesNotMatch(preview, /onClearProduct=\{\(\) => setSelectedProduct\(null\)\}/, "FIX03: clearing no longer leaves the originating shortcut selected");
assert.match(preview, /onClearProduct=\{clearProduct\}/);
const clearBody = fnBody(preview, "clearProduct");
assert.match(clearBody, /setSelectedProduct\(null\)/); assert.match(clearBody, /setSelectedShortcutId\(null\)/, "the shortcut that originated the product is released");
for (const forbidden of ["setTaraUnitaria", "setSelectedCrateTypeCode", "setAvesPorJaba", "setAvesReales", "setAvesRealesManuallyCorrected", "setCantidadJabas", "setTickets", "setCaptures", "setQaRegistrations", "setShortcuts"]) assert.ok(!clearBody.includes(forbidden), `clearing the product does not touch ${forbidden} (crate/tare, numeric values, tickets and captures stay)`);

// The HMI derives highlight, aria-pressed and the notice only from selectedShortcutId, so null removes all three.
assert.match(hmi, /aria-pressed=\{props\.selectedShortcutId === shortcut\.id\}/);
assert.match(hmi, /\{props\.selectedShortcutId && <p [^>]*>ATAJO SELECCIONADO/, "the shortcut notice is conditional on a selected shortcut");
assert.match(hmi, /props\.selectedProduct \? `Producto QA: [^`]*` : "Producto: No seleccionado"/, "product row states 'No seleccionado' after clearing");
assert.match(hmi, /props\.selectedProduct && <button[^>]*onClick=\{props\.onClearProduct\}/, "the clear button only exists while a product is selected");

// Simulated state transitions with the real pure helpers.
const m6 = initialWarehouseT2QaShortcuts.find((shortcut) => shortcut.code === "M6")!; const h8 = initialWarehouseT2QaShortcuts.find((shortcut) => shortcut.code === "H8")!;
const reading = { online: true, stable: true, weightKg: 80 };
let state = { selectedShortcutId: null as string | null, product: null as { code: string; description: string; source: "qa_shortcut" } | null, birds: 10, actual: 10, crates: 1, container: { mode: "catalog" as const, code: "M", tareKg: 7 } };
const select = (shortcut: typeof m6) => { const proposal = applyWarehouseT2QaShortcut(shortcut, state.crates); state = { ...state, birds: proposal.birdsPerCrate, actual: proposal.actualBirds, selectedShortcutId: shortcut.id, product: { code: shortcut.product.code, description: shortcut.product.description, source: "qa_shortcut" } }; };
const clear = () => { state = { ...state, product: null, selectedShortcutId: null }; };
const eligibility = () => validateWarehouseT2QaCapture({ reading, crateCount: state.crates, tarePerCrateKg: 7, birdsPerCrate: state.birds, actualBirds: state.actual, product: state.product, container: state.container, numericEditPending: false });
select(m6); assert.deepEqual([state.birds, state.actual, state.product?.code], [6, 6, "M"]); assert.deepEqual(eligibility(), { ok: true }, "capture is eligible with shortcut product + crate");
clear();
assert.equal(state.product, null, "product is unselected"); assert.equal(state.selectedShortcutId, null, "no shortcut stays active");
assert.ok(listActiveWarehouseT2QaShortcuts(initialWarehouseT2QaShortcuts).every((shortcut) => (state.selectedShortcutId === shortcut.id) === false), "no shortcut would render aria-pressed=true");
assert.deepEqual(eligibility(), { ok: false, reason: "product_missing" }, "capture stays blocked without a valid product");
assert.deepEqual([state.birds, state.actual, state.container.code, state.container.tareKg], [6, 6, "M", 7], "crate/tare and numeric values are preserved (no recalculation)");
// With no selected shortcut the crate-count auto-rescale rule does not fire (same lookup used by setCrateCount).
assert.equal(initialWarehouseT2QaShortcuts.find((item) => item.id === state.selectedShortcutId && item.active), undefined, "no hidden shortcut keeps rescaling aves reales");
select(h8); assert.deepEqual([state.selectedShortcutId, state.product?.code, state.birds, state.actual], [h8.id, "H", 8, 8], "another shortcut can be selected afterwards"); assert.deepEqual(eligibility(), { ok: true });
select(m6); assert.equal(state.selectedShortcutId, m6.id, "the cleared shortcut can be selected again");
assert.match(fnBody(preview, "selectShortcut"), /setSelectedShortcutId\(shortcut\.id\)[\s\S]*setSelectedProduct\(/, "selection sets id and product together");
console.log("F2-FEEDBACK03-FIX03 QA passed: clearing the product releases its shortcut and keeps crate, tare and numbers.");
