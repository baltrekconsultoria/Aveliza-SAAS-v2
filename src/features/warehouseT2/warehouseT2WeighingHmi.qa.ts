import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";

const hmi = readFileSync(new URL("./WarehouseT2WeighingHmi.tsx", import.meta.url), "utf8");
const preview = readFileSync(new URL("./WarehouseT2PreviewPage.tsx", import.meta.url), "utf8");

assert.match(hmi, /Array\.from\(\{ length: 7 \}/, "HMI must render seven prototype list regions");
assert.match(hmi, /Pendiente de validación/, "prototype lists must declare their unknown contract");
assert.match(hmi, /Registro QA; no distribuye listas/, "captures must not be automatically assigned to operational lists");
assert.match(hmi, /disabled title="No disponible en este prototipo"/, "unconfirmed lateral actions must stay disabled");
assert.doesNotMatch(hmi + preview, /localStorage|indexedDB|\.insert\(|\.update\(|\.delete\(|functions\.invoke/i, "HMI must remain ephemeral and non-mutating");
assert.match(preview, /new SimulatorScaleProvider\(\)/, "HMI must reuse the deterministic simulator");
assert.match(preview, /useScaleReadings\(provider\)/, "HMI must reuse scale readings hook");
assert.match(preview, /canCaptureWeight/, "HMI must preserve capture guards");
console.log("Warehouse T2 weighing HMI QA passed: visual prototype, ephemeral capture and guarded simulator reuse.");
