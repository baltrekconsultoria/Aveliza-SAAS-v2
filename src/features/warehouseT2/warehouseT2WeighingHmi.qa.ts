import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import * as ts from "typescript";

type ShortcutControl = ts.JsxSelfClosingElement | ts.JsxOpeningElement;

const getAttribute = (element: ShortcutControl | ts.JsxOpeningElement, name: string, source: ts.SourceFile) => {
  const attribute = element.attributes.properties.find((property): property is ts.JsxAttribute => ts.isJsxAttribute(property) && ts.isIdentifier(property.name) && property.name.text === name);
  if (!attribute?.initializer) return undefined;
  if (ts.isStringLiteral(attribute.initializer)) return attribute.initializer.text;
  return ts.isJsxExpression(attribute.initializer) ? attribute.initializer.expression?.getText(source) : attribute.initializer.getText(source);
};

const getLabel = (element: ShortcutControl, source: ts.SourceFile) => {
  let parent: ts.Node | undefined = element.parent;
  while (parent && !ts.isSourceFile(parent)) {
    if (ts.isJsxElement(parent) && parent.openingElement.tagName.getText(source) === "label") {
      return parent.children.filter(ts.isJsxText).map((child) => child.getText(source).trim()).join(" ");
    }
    parent = parent.parent;
  }
  return undefined;
};

const findShortcutForm = (sourceText: string) => {
  const source = ts.createSourceFile("WarehouseT2WeighingHmi.tsx", sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let dialog: ts.JsxElement | undefined;
  let form: ts.JsxElement | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(source) === "section" && getAttribute(node.openingElement, "role", source) === "dialog" && getAttribute(node.openingElement, "aria-label", source) === "Configurar atajos QA") dialog = node;
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(dialog, "shortcut configuration dialog remains available");
  const visitDialog = (node: ts.Node) => {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(source) === "form") form = node;
    ts.forEachChild(node, visitDialog);
  };
  visitDialog(dialog);
  assert.ok(form, "shortcut configuration form remains inside its dialog");
  return { source, form: form! };
};

const shortcutFieldRequirements = [
  { label: "Código visible", tag: "input", value: "shortcutCode", onChange: "setShortcutCode" },
  { label: "Producto existente", tag: "select", onChange: "chooseProduct" },
  { label: "Código producto", tag: "input", value: "productCode", onChange: "setProductCode" },
  { label: "Descripción producto", tag: "input", value: "productDescription", onChange: "setProductDescription" },
  { label: "Aves/jaba", tag: "input", value: "shortcutBirds", onChange: "setShortcutBirds" },
] as const;

const inspectShortcutFields = (sourceText: string) => {
  const { source, form } = findShortcutForm(sourceText);
  const controls: ShortcutControl[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxSelfClosingElement(node) && ["input", "select"].includes(node.tagName.getText(source))) controls.push(node);
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(source) === "select") controls.push(node.openingElement);
    ts.forEachChild(node, visit);
  };
  visit(form);
  return { source, controls };
};

const assertShortcutFields = (sourceText: string) => {
  const { source, controls } = inspectShortcutFields(sourceText);
  for (const requirement of shortcutFieldRequirements) {
    const control = controls.find((item) => getLabel(item, source) === requirement.label);
    assert.ok(control, `shortcut form retains ${requirement.label}`);
    assert.equal(control.tagName.getText(source), requirement.tag, `${requirement.label} keeps its ${requirement.tag} control`);
    if ("value" in requirement) assert.equal(getAttribute(control, "value", source), requirement.value, `${requirement.label} keeps its React value binding`);
    assert.match(getAttribute(control, "onChange", source) ?? "", new RegExp(requirement.onChange), `${requirement.label} keeps its React change binding`);
    const classes = getAttribute(control, "className", source) ?? "";
    assert.ok(classes.includes("bg-white") && classes.includes("text-[#111827]"), `${requirement.label} has an explicit light background and dark readable text`);
    assert.ok(classes.includes("focus:ring-2") && classes.includes("focus:ring-[#1d4ed8]"), `${requirement.label} retains its approved visible focus indicator`);
  }
  assert.equal(controls.length, shortcutFieldRequirements.length, "shortcut form has exactly its five editable controls");
  assert.match(getAttribute(controls.find((item) => getLabel(item, source) === "Código visible")!, "placeholder", source) ?? "", /Ej\.: M6/, "shortcut code placeholder remains readable");
};

const hmi = readFileSync(new URL("./WarehouseT2WeighingHmi.tsx", import.meta.url), "utf8");
const preview = readFileSync(new URL("./WarehouseT2PreviewPage.tsx", import.meta.url), "utf8");
assert.match(hmi, /Array\.from\(\{ length: 7 \}/, "seven prototype lists remain visual references");
assert.match(hmi, /Pendiente de validaci.n/, "prototype lists retain their unknown contract");
assert.match(hmi, /Capturas de sesi.n QA . sin asignaci.n operativa/, "captures remain in the QA tray");
assert.match(hmi, /Revisar capturas QA \(\{summary\.captureCount\}\)/, "the capture review action remains available");
assert.match(hmi, /role="dialog"/, "the QA tray remains an accessible dialog");
assert.match(hmi, /event\.key === "Escape"/, "Escape closes the tray or cancels only preparation");
assert.match(hmi, /Teclado t.ctil num.rico QA/, "the touch numeric editor remains distinct");
assert.match(hmi, /aria-label="Editar datos num.ricos QA"/, "numeric editor selection remains named");
assert.match(hmi, /numericEditBuffer/, "numeric editing remains buffered");
assert.match(hmi, /validateWarehouseT2NumericQaInput/, "numeric input remains validated");
assert.match(hmi, /numericCallbacks\[activeNumericField\]\(numericEditBuffer\)/, "only the selected numeric callback is invoked");
assert.match(hmi, /Borrar/, "touch editor supports erase");
assert.match(hmi, /Limpiar/, "touch editor supports clear");
assert.match(hmi, /Cancelar/, "touch editor supports cancel");
assert.match(hmi, /keypadKeys\.map\(\(key\) => <DisabledReferenceButton/, "original keypad remains disabled");
assert.match(hmi, /Configurar atajos QA/, "shortcut configuration is explicitly available");
assert.match(hmi, /CONFIGURACIÓN QA · NO GUARDADA/, "shortcut configuration is explicitly ephemeral");
assert.match(hmi, /bg-\[#f8fafc\] p-4 text-\[#111827\]/, "shortcut dialog uses an explicit high-contrast surface instead of remapped Slate tokens");
assert.match(hmi, /text-\[#075985\]">CONFIGURACIÓN QA · NO GUARDADA/, "ephemeral QA warning remains legible");
assert.match(hmi, /bg-\[#334155\][\s\S]*text-white[\s\S]*hover:bg-\[#475569\]/, "activation action has legible default and hover states");
assertShortcutFields(hmi);
for (const requirement of shortcutFieldRequirements) {
  const { source, controls } = inspectShortcutFields(hmi);
  const control = controls.find((item) => getLabel(item, source) === requirement.label);
  assert.ok(control?.parent && ts.isJsxElement(control.parent), `negative check can isolate ${requirement.label}`);
  const withoutControl = hmi.slice(0, control.parent.getStart(source)) + hmi.slice(control.parent.end);
  assert.throws(() => assertShortcutFields(withoutControl), new RegExp(requirement.label), `negative check detects missing ${requirement.label}`);
}
assert.match(hmi, /min-h-11 flex-1[\s\S]*Aplicar en sesión QA/, "session-only confirmation has a touch-sized target and clear scope");
assert.match(hmi, /ACTIVO · DISPONIBLE[\s\S]*INACTIVO · NO DISPONIBLE/, "shortcut state is conveyed by text as well as color");
assert.doesNotMatch(hmi, /Guardar QA/, "shortcut confirmation avoids implying persistent storage");
assert.match(hmi, /listActiveWarehouseT2QaShortcuts\(props\.shortcuts\)/, "only active QA shortcuts appear in quick commands");
assert.match(hmi, /onSelectShortcut\(shortcut\)/, "quick command selection is functional");
assert.match(hmi, /Seleccionar no cambia tara, envase ni registra una captura/, "shortcut effects remain constrained");
assert.match(hmi, /setWarehouseT2QaShortcutActive/, "shortcut activation lifecycle remains available");
assert.doesNotMatch(hmi, /number === 1 && props\.captures/, "captures are not assigned to a list");
assert.match(hmi, /summarizeWarehouseT2QaSession\(props\.captures\)/, "capture totals remain capture-derived");
assert.match(hmi, /disabled title="No disponible en este prototipo"/, "operational actions remain disabled");
assert.match(hmi, /Preparar registro QA/, "registration is separately prepared");
assert.match(hmi, /Confirmar registro QA/, "registration requires confirmation");
assert.match(hmi, /bg-\[#111827\]/, "enabled Capture has the approved dark background");
assert.match(hmi, /enabled:hover:bg-\[#1f2937\]/, "enabled Capture has the approved hover contrast");
assert.match(hmi, /focus-visible:ring-\[#1d4ed8\]/, "Capture retains the approved visible focus color");
assert.match(hmi, /disabled:bg-\[#e5e7eb\]/, "disabled Capture has the approved neutral background");
assert.match(hmi, /disabled:text-\[#4b5563\]/, "disabled Capture has the approved neutral text");
assert.match(hmi, /lg:h-\[calc\(100dvh-14\.5rem\)\]/, "HMI keeps responsive internal scroll height");
assert.match(hmi, /overflow-auto overscroll-contain/, "HMI keeps contained internal scrolling");
assert.match(hmi, /number === 5 \? "border-cyan-500 bg-cyan-50"/, "list 5 retains its visual distinction");
assert.match(hmi, /number === 6 \? "border-amber-500"/, "list 6 retains its visual distinction");
assert.match(hmi, /REGISTROS DE SESIÓN QA/, "confirmed registrations have a separate session log");
assert.match(hmi, /Capturas pendientes de registro QA/, "capture and registration counters remain independent");
assert.match(hmi, /Registro de prueba confirmado en memoria\. No guardado en el sistema operativo\./, "the ephemeral status is explicit");
assert.match(hmi, /isWarehouseT2QaCaptureRegistered/, "duplicate preparation is disabled");
assert.doesNotMatch(hmi + preview, /localStorage|sessionStorage|indexedDB|\.insert\(|\.update\(|\.delete\(|functions\.invoke|fetch\(/i, "QA flow remains ephemeral and non-mutating");
assert.doesNotMatch(hmi + preview, /warehouseT2CargaListQaModel|resolveWarehouseT2CargaListQaState/, "lists remain isolated from destinations");
assert.match(preview, /new SimulatorScaleProvider\(\)/, "the deterministic simulator remains reused");
assert.match(preview, /useScaleReadings\(provider\)/, "scale hook remains reused");
assert.match(preview, /canCaptureWeight/, "capture guards remain preserved");
console.log("Warehouse T2 weighing HMI QA passed: isolated capture tray and ephemeral QA registration flow.");
