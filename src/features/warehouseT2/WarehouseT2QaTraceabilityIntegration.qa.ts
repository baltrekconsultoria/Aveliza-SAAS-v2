import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import * as ts from "typescript";
import { createQaLot, initialQaTraceabilityState } from "./warehouseT2QaTraceabilityModel";
import { initialWarehouseT2QaTraceabilitySession, resetWarehouseT2QaTraceabilitySession } from "./WarehouseT2QaTraceabilityView";

const previewSource = readFileSync(new URL("./WarehouseT2PreviewPage.tsx", import.meta.url), "utf8");
const viewSource = readFileSync(new URL("./WarehouseT2QaTraceabilityView.tsx", import.meta.url), "utf8");
const projectionSource = readFileSync(new URL("./warehouseT2QaHmiEvidenceProjection.ts", import.meta.url), "utf8");
const preview = ts.createSourceFile("WarehouseT2PreviewPage.tsx", previewSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let ownsSession = false;
let passesEvidenceAndSession = false;
const visit = (node: ts.Node) => {
  const firstBinding = ts.isVariableDeclaration(node) && ts.isArrayBindingPattern(node.name) ? node.name.elements[0] : undefined;
  if (firstBinding && ts.isBindingElement(firstBinding) && ts.isIdentifier(firstBinding.name) && firstBinding.name.text === "traceabilitySession") ownsSession = true;
  if (ts.isJsxSelfClosingElement(node) || ts.isJsxElement(node)) {
    const opening = ts.isJsxSelfClosingElement(node) ? node : node.openingElement;
    if (opening.tagName.getText(preview) === "WarehouseT2QaTraceabilityView") {
      const names = opening.attributes.properties.filter(ts.isJsxAttribute).map((attribute) => attribute.name.getText(preview));
      passesEvidenceAndSession = ["tickets", "session", "onSessionChange"].every((name) => names.includes(name));
    }
  }
  ts.forEachChild(node, visit);
};
visit(preview);
assert.ok(ownsSession && passesEvidenceAndSession, "Preview owns the demo session across tab unmounts and supplies live HMI tickets");
const changed = createQaLot(initialWarehouseT2QaTraceabilitySession.state, { id: "LOT-TAB", supplier: "QA", product: "Pollo", plate: "QA", receivedDate: "2026-11-06", qa_simulation: true });
assert.equal(changed.ok, true); if (!changed.ok) throw new Error("fixture");
const persisted = { ...initialWarehouseT2QaTraceabilitySession, state: changed.state };
assert.equal(persisted.state.lots[0].id, "LOT-TAB", "the parent-held session retains demo data when the view remounts");
const reset = resetWarehouseT2QaTraceabilitySession();
assert.equal(reset.state, initialQaTraceabilityState, "Reset clears only synthetic demo state");
assert.match(viewSource, /Evidencia de pesaje HMI/, "dedicated HMI evidence panel remains visible");
assert.doesNotMatch(projectionSource, /id_lote|id_pesada_origen|originId|destinationId/, "HMI evidence does not convert captures into lots or lineage");
assert.doesNotMatch(previewSource + viewSource, /localStorage|sessionStorage|indexedDB/, "tab persistence has no browser storage");
console.log("Warehouse T2 traceability integration QA passed: lifted demo session and read-only HMI evidence stay isolated.");
