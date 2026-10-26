import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";

const hmi = readFileSync(new URL("./WarehouseT2WeighingHmi.tsx", import.meta.url), "utf8");
const preview = readFileSync(new URL("./WarehouseT2PreviewPage.tsx", import.meta.url), "utf8");

assert.match(hmi, /Array\.from\(\{ length: 7 \}/, "HMI must render seven prototype list regions");
assert.match(hmi, /Pendiente de validaci.n/, "prototype lists must declare their unknown contract");
assert.match(hmi, /Capturas de sesi.n QA . sin asignaci.n operativa/, "captures must be shown only in the QA tray");
assert.match(hmi, /Revisar capturas QA \(\{summary\.captureCount\}\)/, "HMI must expose the QA capture review action and count");
assert.match(hmi, /role="dialog"/, "QA tray must expose an accessible dialog");
assert.match(hmi, /event\.key === "Escape"/, "QA tray must close with Escape");
assert.doesNotMatch(hmi, /number === 1 && props\.captures/, "captures must not be automatically assigned to an operational list");
assert.match(hmi, /summarizeWarehouseT2QaSession\(props\.captures\)/, "HMI summary must derive from the in-memory captures");
assert.match(hmi, /disabled title="No disponible en este prototipo"/, "unconfirmed lateral actions must stay disabled");
assert.doesNotMatch(hmi + preview, /localStorage|indexedDB|\.insert\(|\.update\(|\.delete\(|functions\.invoke/i, "HMI must remain ephemeral and non-mutating");
assert.match(preview, /new SimulatorScaleProvider\(\)/, "HMI must reuse the deterministic simulator");
assert.match(preview, /useScaleReadings\(provider\)/, "HMI must reuse scale readings hook");
assert.match(preview, /canCaptureWeight/, "HMI must preserve capture guards");
console.log("Warehouse T2 weighing HMI QA passed: QA capture tray, independent lists, ephemeral summary and guarded simulator reuse.");
