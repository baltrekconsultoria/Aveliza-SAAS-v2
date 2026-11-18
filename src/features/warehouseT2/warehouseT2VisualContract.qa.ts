import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../index.css", import.meta.url), "utf8");
const preview = readFileSync(new URL("./WarehouseT2PreviewPage.tsx", import.meta.url), "utf8");
const sheet = readFileSync(new URL("./WarehouseT2DispatchSheet.tsx", import.meta.url), "utf8");
const hmi = readFileSync(new URL("./WarehouseT2WeighingHmi.tsx", import.meta.url), "utf8");
const traceability = readFileSync(new URL("./WarehouseT2QaTraceabilityView.tsx", import.meta.url), "utf8");

assert.match(css, /\.warehouse-t2-qa \{\s*background-color: #f8fafc;\s*color: #0f172a;/, "QA shell has an explicit light canvas and dark inherited text");
assert.match(css, /#warehouse-t2-sheet-view,[\s\S]*#warehouse-t2-traceability-view,[\s\S]*--color-slate-950: #020617;/, "light-first sheet and traceability scopes use conventional slate tokens");
assert.match(css, /aria-label="Selección de envases QA"[\s\S]*--color-slate-50: #f8fafc;/, "available crates have a local light token scope");
assert.match(css, /aria-label="Teclado táctil numérico QA"\] \{\s*border-color: #94a3b8;\s*background-color: #ffffff;/, "numeric HMI keypad has an explicit light surface");
assert.doesNotMatch(css, /\.warehouse-t2-qa \.bg-slate-|\.warehouse-t2-qa \.text-slate-|\.warehouse-t2-qa \.border-slate-/, "QA styles do not globally override Tailwind utility classes");
assert.match(preview, /border-slate-300 bg-white text-slate-800 hover:bg-slate-100/, "inactive navigation uses a readable light-state recipe");
assert.match(sheet, /bg-white text-slate-900 shadow-sm/, "dispatch sheet retains its light card contract");
assert.match(hmi, /const choiceClass = "[^"]*bg-white[^"]*text-zinc-900[^"]*hover:bg-cyan-50/, "available crates retain a distinct light selectable state");
assert.match(hmi, /aria-pressed:border-cyan-800 aria-pressed:bg-cyan-100 aria-pressed:text-cyan-950/, "selected crate retains high-contrast emphasis");
assert.match(traceability, /bg-slate-50 p-4 text-slate-900 shadow-sm/, "traceability retains its light evidence container");

console.log("Warehouse T2 visual contract QA passed: scoped light tokens and contrast states are protected.");
