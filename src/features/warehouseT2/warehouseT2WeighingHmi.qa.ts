import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import * as ts from "typescript";
import { appendWarehouseT2NumericQaBuffer, validateWarehouseT2NumericQaInput, warehouseT2NumericQaFields } from "./warehouseT2NumericQaEditing";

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

const findDecimalKeypadButton = (sourceText: string) => {
  const source = ts.createSourceFile("WarehouseT2WeighingHmi.tsx", sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let decimalButton: ts.JsxElement | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(source) === "button" && node.children.some((child) => ts.isJsxText(child) && child.getText(source).trim() === ".")) decimalButton = node;
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(decimalButton, "touch keypad retains its decimal button");
  return { source, decimalButton: decimalButton! };
};

const assertDecimalKeypadRestriction = (sourceText: string) => {
  const { source, decimalButton } = findDecimalKeypadButton(sourceText);
  const disabled = decimalButton.openingElement.attributes.properties.find((property): property is ts.JsxAttribute => ts.isJsxAttribute(property) && ts.isIdentifier(property.name) && property.name.text === "disabled");
  assert.ok(disabled?.initializer && ts.isJsxExpression(disabled.initializer), "decimal button has an expression-valued disabled attribute");
  const expression = disabled.initializer.expression;
  assert.ok(expression && ts.isPrefixUnaryExpression(expression) && expression.operator === ts.SyntaxKind.ExclamationToken, "decimal button is disabled when decimal entry is not allowed");
  assert.ok(ts.isPropertyAccessExpression(expression.operand), "decimal disabled condition reads the active numeric descriptor");
  assert.equal(expression.operand.expression.getText(source), "activeNumericDescriptor", "decimal condition is based on the active field");
  assert.ok(expression.operand.questionDotToken, "decimal condition disables the button when no field is active");
  assert.equal(expression.operand.name.text, "allowsDecimal", "decimal condition uses the field decimal capability");
};

const hmi = readFileSync(new URL("./WarehouseT2WeighingHmi.tsx", import.meta.url), "utf8");
const preview = readFileSync(new URL("./WarehouseT2PreviewPage.tsx", import.meta.url), "utf8");
assert.match(hmi, /Array\.from\(\{ length: 7 \}/, "seven HMI ticket positions remain available");
assert.match(hmi, /Siete posiciones de tickets QA/, "prototype lists become explicit QA ticket positions");
assert.match(hmi, /Capturas de sesi.n QA . sin asignaci.n operativa/, "captures remain in the QA tray");
assert.match(hmi, /Revisar capturas QA \(\{summary\.captureCount\}\)/, "the capture review action remains available");
assert.match(hmi, /role="dialog"/, "the QA tray remains an accessible dialog");
assert.match(hmi, /event\.key === "Escape"/, "Escape closes the tray or cancels only preparation");
assert.match(hmi, /Teclado t.ctil num.rico QA/, "the touch numeric editor remains distinct");
assert.equal((hmi.match(/aria-label="Teclado táctil numérico QA"/g) ?? []).length, 1, "there is exactly one touch numeric keypad");
assert.match(hmi, /grid-cols-\[188px_minmax\(430px,1\.75fr\)_minmax\(214px,0\.7fr\)_minmax\(230px,0\.75fr\)\]/, "the keypad occupies the left HMI panel (FIX01: four zones; commands+T1 share column 3, customers column 4)");
assert.doesNotMatch(hmi, /\{activeNumericDescriptor && <section aria-label="Teclado táctil numérico QA"/, "the former conditional central keypad is removed");
assert.match(hmi, /aria-label="Editar datos num.ricos QA"/, "numeric editor selection remains named");
assert.match(hmi, /numericEditBuffer/, "numeric editing remains buffered");
assert.match(hmi, /validateWarehouseT2NumericQaInput/, "numeric input remains validated");
assert.match(hmi, /numericCallbacks\[result\.field\]\(result\.value\)/, "only the explicitly confirmed selected numeric callback is invoked");
assert.match(hmi, /numericEditReplacementPending/, "the first digit replacement state remains explicit");
assert.match(hmi, /const replaceCurrentValue = numericEditReplacementPending\.current; numericEditReplacementPending\.current = false; setNumericEditBuffer\(\(current\) => appendWarehouseT2NumericQaBuffer\(current, key, replaceCurrentValue\)\)/, "the HMI captures replacement intent before React can defer its functional buffer update");
assert.match(hmi, /appendWarehouseT2NumericQaBuffer/, "the keypad normalizes and appends through the shared buffer helper");
assert.match(hmi, /eraseWarehouseT2NumericQaBuffer/, "the keypad erases through the shared buffer helper");
assert.match(hmi, /Borrar/, "touch editor supports erase");
assert.match(hmi, /Limpiar/, "touch editor supports clear");
assert.match(hmi, /Cancelar/, "touch editor supports cancel");
assert.match(hmi, /label="10 · 11 · 12 · \+"/, "legacy 10, 11, 12 and plus remain inactive visual references");
assert.deepEqual(warehouseT2NumericQaFields.map(({ id, allowsDecimal }) => ({ id, allowsDecimal })), [
  { id: "cantidadJabas", allowsDecimal: false },
  { id: "taraUnitaria", allowsDecimal: true },
  { id: "avesPorJaba", allowsDecimal: false },
  { id: "avesReales", allowsDecimal: false },
], "only Tara kg allows decimal input");
assertDecimalKeypadRestriction(hmi);
assert.equal(appendWarehouseT2NumericQaBuffer("2", ",", false), "2.", "the comma key is normalized to a decimal point");
assert.equal(validateWarehouseT2NumericQaInput("taraUnitaria", "2.5"), null, "Tara kg accepts decimals");
for (const field of ["cantidadJabas", "avesPorJaba", "avesReales"] as const) assert.notEqual(validateWarehouseT2NumericQaInput(field, "2.5"), null, `${field} rejects decimals`);
assert.match(hmi, /\(event\.key === "\." \|\| event\.key === ","\) && activeNumericDescriptor\?\.allowsDecimal/, "physical keyboard accepts dot and comma only when the active field allows decimals");
assert.throws(
  () => assertDecimalKeypadRestriction(hmi.replace("disabled={!activeNumericDescriptor?.allowsDecimal}", "disabled={activeNumericDescriptor?.allowsDecimal}")),
  /disabled when decimal entry is not allowed/,
  "the QA check fails if the decimal restriction is inverted",
);
assert.match(hmi, /event\.key === "Enter"/, "Enter confirms the active touch edit");
assert.match(hmi, /event\.key === "Backspace"/, "Backspace erases the active touch buffer");
assert.match(hmi, /target\?\.matches\("input, select, textarea, \[contenteditable='true'\]"\)/, "physical key handling avoids other forms");
assert.match(hmi, /numericEditPending: Boolean\(activeNumericField\)/, "capture eligibility blocks while a buffer is pending");
assert.match(hmi, /warehouseT2QaCaptureReasonMessage/, "invalid form values receive a specific capture diagnostic");
assert.match(hmi, /product: props\.selectedProduct[\s\S]*disabled=\{!canCapture\}/, "HMI rejects capture without a selected product");
assert.match(hmi, /No hay balanza disponible: espere una escena/, "unavailable scales receive a distinct diagnostic");
assert.match(hmi, /disabled=\{Boolean\(activeNumericField\)\}/, "shortcuts and direct numeric fields do not overwrite a pending edit");
assert.match(hmi, /min-h-11/, "touch controls meet the 44px target size");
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
assert.match(hmi, /associateWarehouseT2QaCapture/, "captures can be explicitly associated to a selected ticket");
assert.match(hmi, /Ticket \{props\.selectedTicket\.code\} seleccionado/, "selected ticket state is visible to operators");
assert.match(hmi, /min-h-\[236px\]/, "ticket cards retain a content-based minimum height instead of shrinking below their actions");
assert.doesNotMatch(hmi, /flex min-h-0 flex-col overflow-hidden rounded-sm border bg-slate-900/, "ticket cards do not hide their own footer or action when space is constrained");
assert.match(hmi, /overflow-x-auto pb-1/, "only the ticket row provides localized horizontal overflow for narrow windows");
assert.match(hmi, /Deslice horizontalmente para ver todas las listas y sus acciones/, "narrow ticket-row scrolling has an operator-facing hint");
assert.match(hmi, /Crear ticket/, "free positions retain a ticket creation action");
assert.match(hmi, /Seleccionar lista/, "the first action selects an open list without opening detail");
assert.match(hmi, /Ver detalles/, "a second explicit action opens detail for the selected list");
assert.match(hmi, /if \(selected\) selectTicket\(ticket\.id, true\); else selectTicket\(ticket\.id\)/, "selection and detail opening remain separate behaviors");
assert.match(hmi, /ticket\.weighings\.map/, "each list renders only its associated weighing snapshots");
assert.match(hmi, /Aves reales:/, "ticket cards name the actual-bird total explicitly");
assert.match(hmi, /Kg netos:/, "ticket cards name the net-kilogram total explicitly");
assert.match(hmi, /role="dialog" aria-modal="true" aria-labelledby="warehouse-t2-ticket-detail-title"/, "ticket detail opens as a modal instead of expanding above the seven positions");
assert.match(hmi, /ticketDetailCloseRef\.current\?\.focus\(\)/, "ticket detail receives initial focus");
assert.match(hmi, /ticketDetailTriggerRef\.current\?\.focus\(\)/, "ticket detail restores focus to its trigger when closed");
assert.match(hmi, /Confirmar cierre/, "ticket close retains an explicit confirmation action");
assert.match(hmi, /No se puede cerrar: hay un repesaje pendiente/, "pending reweighing has a specific close diagnostic");
assert.match(hmi, /no queda ninguna pesada vigente válida/, "close diagnostic distinguishes a ticket with only annulled history");
assert.match(hmi, /role="alert" aria-live="assertive"/, "close error remains accessible inside the ticket detail modal");
assert.match(hmi, /ticketCloseError/, "close error stays visible next to its confirmation controls until resolved");
assert.match(hmi, /ANULADA[\s\S]*Excluida de totales/, "annulled weighing status is explicit in ticket detail");
assert.match(hmi, /VIGENTE[\s\S]*Incluida en totales/, "active weighing status is explicit in ticket detail");
assert.match(hmi, /warehouse-t2-reweighing-title/, "reweighing confirmation has an accessible title");
assert.match(hmi, /bg-\[#fffbeb\][\s\S]*text-\[#111827\]/, "reweighing dialog uses explicit readable contrast");
assert.match(hmi, /focus:ring-\[#1d4ed8\]/, "reweighing controls retain visible focus styling");
assert.match(hmi, /Historial de tickets QA cerrados/, "closed-ticket history remains accessible in a separate dialog");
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
assert.match(hmi, /overflow-y-auto overscroll-contain/, "HMI keeps contained vertical scrolling without creating page-wide horizontal clipping");
assert.match(hmi, /ticket\?\.id === props\.selectedTicketId/, "active-list highlighting depends on selected ticket ID, not position");
assert.match(hmi, /REGISTROS DE SESIÓN QA/, "confirmed registrations have a separate session log");
assert.match(hmi, /Capturas pendientes de registro QA/, "capture and registration counters remain independent");
assert.match(hmi, /Registro de prueba confirmado en memoria\. No guardado en el sistema operativo\./, "the ephemeral status is explicit");
assert.match(hmi, /isWarehouseT2QaCaptureRegistered/, "duplicate preparation is disabled");
assert.doesNotMatch(hmi + preview, /localStorage|sessionStorage|indexedDB|\.insert\(|\.update\(|\.delete\(|functions\.invoke|fetch\(/i, "QA flow remains ephemeral and non-mutating");
assert.doesNotMatch(hmi + preview, /warehouseT2CargaListQaModel|resolveWarehouseT2CargaListQaState/, "lists remain isolated from destinations");
assert.match(preview, /new SimulatorScaleProvider\(\)/, "the deterministic simulator remains reused");
assert.match(preview, /useScaleReadings\(provider\)/, "scale hook remains reused");
assert.match(preview, /validateWarehouseT2QaCapture/, "central capture guards remain preserved");
assert.match(hmi, /selectedCrateTypeCode: string \| null/, "HMI receives the independent selected crate state");
assert.match(hmi, /onSelectCrateType\(code: string\)/, "HMI receives the crate selection callback");
assert.match(hmi, /Envase \$\{crateType\.code\}/, "known crate controls are explicitly labeled as crate context");
assert.match(hmi, /Otros envases QA/, "additional crate types use a compact secondary selector");
assert.match(hmi, /ENVASE QA: \$\{props\.selectedCrateTypeCode\}/, "selected crate and applied tare are visibly stated");
assert.match(hmi, /Seleccione un envase QA/, "missing crate selection is visibly stated");
assert.match(hmi, /Confirme o cancele la edición numérica antes de cambiar el envase\./, "pending numeric edits block crate changes without losing the buffer");
assert.match(hmi, /const chooseCrateType = \(code: string\) => \{ if \(activeNumericField\)/, "crate callback has a numeric-edit guard");
assert.match(hmi, /Solo lectura; use Editar \$\{label\}/, "numeric values explicitly announce consultation mode");
assert.doesNotMatch(hmi, /onActivate/, "displayed numeric values cannot activate an editor");
assert.match(hmi, /<output aria-label=\{`\$\{label\}: \$\{value\}\. Solo lectura/, "numeric values are non-input output elements");
assert.match(hmi, /Editar \{field\.label\}/, "existing Editar buttons remain available");
assert.match(hmi, /findWarehouseT2QaCrateType/, "HMI only enables catalog-backed crate references");
assert.match(preview, /const \[selectedCrateTypeCode, setSelectedCrateTypeCode\] = useState<string \| null>\(null\)/, "crate selection starts empty and independent from the initial tare");
assert.match(preview, /setSelectedCrateTypeCode\(crateType\.code\)[\s\S]*setTaraUnitaria\(crateType\.tareKg\)/, "crate selection applies only its documented unit tare");
assert.match(preview, /function setManualTare[\s\S]*setSelectedCrateTypeCode\(null\)/, "manual tare edits clear the crate selection");
assert.match(preview, /onTaraUnitaria=\{setManualTare\}/, "both direct input and keypad confirmation use manual tare semantics");
assert.match(preview, /const container = effectiveCrateCode \? \{ mode: "catalog" as const/, "captures require explicit catalog crate identity");
assert.doesNotMatch(preview, /origin: tareOrigin/, "new captures do not silently use a non-catalog tare origin");
assert.match(preview, /selectedProduct \? \{ \.\.\.selectedProduct \} : null/, "captures retain explicit product identity independently from visual shortcut selection");
console.log("Warehouse T2 weighing HMI QA passed: isolated capture tray and ephemeral QA registration flow.");

// RC2 wiring: confirmation cancellation only clears dialog state; recovery is explicit.
assert.match(hmi, /Continuar repesaje/);
assert.match(hmi, /disabled=\{Boolean\(props\.pendingReweighingCaptureId\)\}/);
assert.match(hmi, /props\.onContinueReweighing\(\)/);
assert.match(hmi, /setReweighingCaptureId\(null\); setReweighingNote\(""\); \}\}[^>]*>Cancelar/);
