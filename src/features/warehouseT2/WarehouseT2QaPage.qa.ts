import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("./WarehouseT2QaPage.tsx", import.meta.url), "utf8");
const hmi = readFileSync(new URL("./WarehouseT2WeighingHmi.tsx", import.meta.url), "utf8");

assert.match(page, /sticky top-0 z-20/, "QA bar remains fixed at the top of the shell");
assert.match(page, /QA — Fase 2/, "compact bar identifies the QA environment");
assert.match(page, /lectura acotada por RPC/, "compact bar preserves the bounded RPC warning");
assert.match(page, /Cerrar sesión/, "compact bar retains sign-out access");
assert.match(page, /__AVELIZA_QA_BUILD__/, "QA builds render statically injected build metadata only");
assert.match(page, /title=\{qaBuildSummary/, "truncated QA metadata exposes its full value as a tooltip");
assert.match(page, /min-h-12/, "QA build metadata does not increase the existing bar minimum height");
assert.match(page, /hidden max-w-72 truncate/, "secondary QA metadata truncates instead of causing horizontal overflow");
assert.doesNotMatch(page, /useState\(|aria-expanded=|Contraer barra QA|Expandir barra QA/, "compact bar has no expand or collapse controls");
assert.doesNotMatch(page, /localStorage|sessionStorage|indexedDB/, "bar preference remains non-persistent");
assert.match(hmi, /aria-pressed=\{props\.selectedCrateTypeCode === crateType\.code\}/, "crate selection remains semantic");
assert.match(hmi, /const choiceClass = "[^"]* bg-white font-semibold text-zinc-900 /, "available crates use a clear surface with dark readable text");
assert.match(hmi, /const choiceClass = "[^"]* aria-pressed:bg-cyan-100 aria-pressed:text-cyan-950 /, "selected crates use a distinct high-contrast state");
assert.match(hmi, /const choiceClass = "[^"]* disabled:cursor-not-allowed disabled:opacity-60"/, "disabled crates are visibly unavailable");
assert.match(hmi, /ENVASE QA: \$\{props\.selectedCrateTypeCode\} · TARA:/, "selected state is announced in text, not only color");
console.log("Warehouse T2 QA shell visual checks passed: fixed compact bar and crate state contrast.");
