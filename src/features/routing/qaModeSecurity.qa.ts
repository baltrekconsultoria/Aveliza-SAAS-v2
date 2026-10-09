import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";

const guards = readFileSync(new URL("./guards.tsx", import.meta.url), "utf8");
const router = readFileSync(new URL("./AppRouter.tsx", import.meta.url), "utf8");
const shell = readFileSync(new URL("../warehouseT2/WarehouseT2QaPage.tsx", import.meta.url), "utf8");

assert.match(guards, /isQaMode && moduleId !== "almacen-t2-preview"/, "QA guard must block Phase 1 direct routes");
assert.match(router, /WarehouseT2QaPage/, "QA router must use isolated T2 shell");
assert.doesNotMatch(shell, /useDriverOfflineSync|useNotifications|r2-upload|sharepoint-spike/i, "QA shell must not mount Phase 1 mutation systems");
console.log("QA router security contract passed.");
