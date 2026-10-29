import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import {
  INITIAL_DISPATCH_SHEET_LINES,
  hasDispatchSheetWarning,
  updateDispatchSheetLine,
} from "./warehouseT2DispatchSheetModel";

const component = readFileSync(new URL("./WarehouseT2DispatchSheet.tsx", import.meta.url), "utf8");
const preview = readFileSync(new URL("./WarehouseT2PreviewPage.tsx", import.meta.url), "utf8");
const model = readFileSync(new URL("./warehouseT2DispatchSheetModel.ts", import.meta.url), "utf8");
const router = readFileSync(new URL("../routing/AppRouter.tsx", import.meta.url), "utf8");
const theme = readFileSync(new URL("../../index.css", import.meta.url), "utf8");

assert.doesNotMatch(component + model + preview, /localStorage|supabase|\.insert\(|\.update\(|\.delete\(|functions\.invoke|window\.confirm/i);
assert.doesNotMatch(component + model + preview, /sharepoint.{0,80}(write|post|patch|put|delete)|(?:write|post|patch|put|delete).{0,80}sharepoint/i);
assert.match(router, /isQaMode && import\.meta\.env\.VITE_ENABLE_WAREHOUSE_T2_PREVIEW === "true"/, "the QA sheet must remain unreachable when VITE_QA_MODE=false");
assert.match(component, /event\.key === "Enter"/);
assert.match(component, /event\.key === "Tab"/);
assert.match(component, /event\.key === "Escape"/);
assert.match(component, /type="number"/);
assert.match(theme, /--color-slate-950:\s*#f4f4f6;/, "the effective slate-950 theme token is a light color");
assert.match(theme, /--color-neutral-dark:\s*#1a1c1e;/, "neutral-dark must remain the effective dark editor text token");
assert.match(component, /bg-white[^"`]*text-neutral-dark/, "numeric and select editors must use neutral-dark text on a white background");
assert.match(component, /focus:bg-white[^"`]*focus:text-neutral-dark/, "focus must preserve editor contrast");
assert.match(component, /<option[^>]*className="bg-white text-neutral-dark"/, "select options must remain legible");
assert.match(component, /const nextCell = relativeCell\(activeCell\.lineId, activeCell\.field, direction\)/, "Tab must determine whether a relative editable cell exists");
assert.match(component, /if \(nextCell\) event\.preventDefault\(\)/, "Tab must remain native at editable-sequence limits");
assert.match(component, /if \(!commitEdit\(nextCell \? direction : 0\)\) \{ suppressNextBlurCommitRef\.current = false; event\.preventDefault\(\); return; \}/, "invalid quantities must not navigate away");
assert.match(component, /suppressNextBlurCommitRef/, "keyboard commits must suppress the corresponding blur commit");
assert.match(component, /setTimeout\(\(\) => \{ suppressNextBlurCommitRef\.current = false; \}, 0\)/, "blur suppression must expire after the keyboard transition");
assert.match(component, /event\.key === "Escape"\) \{ event\.preventDefault\(\); suppressBlurCommit\(\); cancelEdit\(\); return; \}/, "Escape must suppress a trailing blur commit before cancelling");
assert.match(component, /Cambios de sesión pendientes/);
assert.match(component, /Ajustado != Confirmado · no bloqueante/);
assert.match(preview, /useState<"dispatch" \| "sheet" \| "weighing" \| "sales-orders">\("dispatch"\)/, "dispatch view must remain the initial view");
assert.match(preview, /Hoja de despacho QA/);
assert.match(preview, /Pesaje HMI/);
assert.match(preview, /Pedidos de Venta QA/);
assert.match(preview, /activeView === "sheet" && <div id="warehouse-t2-sheet-view"/);
assert.match(preview, /warehouse-t2-sheet-view" role="tabpanel" className="w-full"/, "sheet view must use the available shell width");
assert.doesNotMatch(preview, /warehouse-t2-sheet-view" role="tabpanel" className="[^"]*(?:mx-auto|max-w-7xl)/, "sheet view must not impose an exclusive width limit");
assert.match(preview, /activeView === "weighing" && <div id="warehouse-t2-weighing-view"/, "HMI must mount only in its own view");
assert.doesNotMatch(preview, /warehouse-t2-sheet-view" role="tabpanel"><WarehouseT2DispatchSheet \/>\s*<section/, "sheet view must not place HMI cards beneath the sheet");
assert.equal(INITIAL_DISPATCH_SHEET_LINES[0].confirmedQuantity, INITIAL_DISPATCH_SHEET_LINES[0].adjustedQuantity);
assert.notEqual(INITIAL_DISPATCH_SHEET_LINES[1].confirmedQuantity, INITIAL_DISPATCH_SHEET_LINES[1].adjustedQuantity);
assert.notEqual(INITIAL_DISPATCH_SHEET_LINES[2].confirmedQuantity, INITIAL_DISPATCH_SHEET_LINES[2].adjustedQuantity);
const committed = updateDispatchSheetLine(INITIAL_DISPATCH_SHEET_LINES, "qa-dispatch-001", "adjustedQuantity", 41);
assert.equal(committed[0].confirmedQuantity, 40, "original must remain separate");
assert.equal(committed[0].adjustedQuantity, 41, "commit must update adjusted only");
assert.equal(hasDispatchSheetWarning(committed[0]), true, "warning must not block committed adjustment");
const unchangedForInvalidQuantity = updateDispatchSheetLine(INITIAL_DISPATCH_SHEET_LINES, "qa-dispatch-001", "adjustedQuantity", INITIAL_DISPATCH_SHEET_LINES[0].adjustedQuantity);
assert.equal(unchangedForInvalidQuantity[0].adjustedQuantity, 40, "the QA model keeps the prior quantity until the UI accepts a valid numeric commit");
console.log("Warehouse T2 dispatch sheet QA passed: tabs, in-memory edits, warning and keyboard contract.");
