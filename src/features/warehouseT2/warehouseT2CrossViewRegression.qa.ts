import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import * as ts from "typescript";

const read = (name: string) => readFileSync(new URL(name, import.meta.url), "utf8");
const preview = read("./WarehouseT2PreviewPage.tsx");
const qaPage = read("./WarehouseT2QaPage.tsx");
const router = read("../routing/AppRouter.tsx");
const hmi = read("./WarehouseT2WeighingHmi.tsx");
const board = read("./WarehouseT2SharedDispatchBoard.tsx");
const sheet = read("./WarehouseT2DispatchSheet.tsx");
const salesOrders = read("./WarehouseT2SalesOrdersQaView.tsx");
const movements = read("./WarehouseT2QaMovementsView.tsx");
const traceability = read("./WarehouseT2QaTraceabilityView.tsx");
const cargaListModel = read("./warehouseT2CargaListQaModel.ts");

const views = [
  ["dispatch", "Tablero de despacho", "warehouse-t2-dispatch-view", "WarehouseT2SharedDispatchBoard"],
  ["sheet", "Hoja de despacho QA", "warehouse-t2-sheet-view", "WarehouseT2DispatchSheet"],
  ["weighing", "Pesaje HMI", "warehouse-t2-weighing-view", "WarehouseT2WeighingHmi"],
  ["sales-orders", "Pedidos de Venta QA", "warehouse-t2-sales-orders-view", "WarehouseT2SalesOrdersQaView"],
  ["demo-sources", "Fuentes Ventas y Compras QA", "warehouse-t2-demo-sources-view", "WarehouseT2DemoSourcesView"],
  ["movements", "Movimientos QA", "warehouse-t2-movements-view", "WarehouseT2QaMovementsView"],
  ["traceability", "Trazabilidad QA", "warehouse-t2-traceability-view", "WarehouseT2QaTraceabilityView"],
] as const;

const expectedViewIds = views.map(([view]) => view);
const unwrap = (node: ts.Expression): ts.Expression => {
  while (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) node = node.expression;
  return node;
};
const hasTabRole = (node: ts.Node): boolean => {
  let found = false;
  const visit = (candidate: ts.Node) => {
    if ((ts.isJsxOpeningElement(candidate) || ts.isJsxSelfClosingElement(candidate)) && candidate.attributes.properties.some((attribute) =>
      ts.isJsxAttribute(attribute) && ts.isIdentifier(attribute.name) && attribute.name.text === "role" && attribute.initializer?.getText() === '"tab"')) found = true;
    ts.forEachChild(candidate, visit);
  };
  visit(node);
  return found;
};
const hasComponent = (node: ts.Node, component: string, sourceFile: ts.SourceFile): boolean => {
  let found = false;
  const visit = (candidate: ts.Node) => {
    if ((ts.isJsxOpeningElement(candidate) || ts.isJsxSelfClosingElement(candidate)) && candidate.tagName.getText(sourceFile) === component) found = true;
    ts.forEachChild(candidate, visit);
  };
  visit(node);
  return found;
};
const activeViewName = (node: ts.Expression): string | null => {
  if (!ts.isBinaryExpression(node) || node.operatorToken.kind !== ts.SyntaxKind.EqualsEqualsEqualsToken) return null;
  if (ts.isIdentifier(node.left) && node.left.text === "activeView" && ts.isStringLiteral(node.right)) return node.right.text;
  if (ts.isIdentifier(node.right) && node.right.text === "activeView" && ts.isStringLiteral(node.left)) return node.left.text;
  return null;
};
const isBusyCurrentDelete = (expression: ts.Expression): boolean =>
  ts.isPropertyAccessExpression(expression)
  && expression.name.text === "delete"
  && ts.isPropertyAccessExpression(expression.expression)
  && expression.expression.name.text === "current"
  && ts.isIdentifier(expression.expression.expression)
  && expression.expression.expression.text === "busy";
const isFunctionsInvoke = (expression: ts.Expression): boolean =>
  ts.isPropertyAccessExpression(expression)
  && expression.name.text === "invoke"
  && ts.isPropertyAccessExpression(expression.expression)
  && expression.expression.name.text === "functions";
const findExternalOperationCalls = (source: string, fileName: string): string[] => {
  const sourceFile = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const violations: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const expression = node.expression;
      const propertyName = ts.isPropertyAccessExpression(expression) ? expression.name.text : null;
      const isPersistenceMutation = propertyName === "insert" || propertyName === "update" || (propertyName === "delete" && !isBusyCurrentDelete(expression));
      const isDirectFetch = ts.isIdentifier(expression) && expression.text === "fetch";
      if (isPersistenceMutation || isDirectFetch || isFunctionsInvoke(expression)) {
        const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
        violations.push(`${fileName}:${line + 1}: ${node.getText(sourceFile)}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return violations;
};
const validatePreviewStructure = (source: string) => {
  const sourceFile = ts.createSourceFile("WarehouseT2PreviewPage.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const tabCollections: string[][] = [];
  const branches: Array<{ view: string; panel: ts.Expression }> = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "map") {
      const collection = unwrap(node.expression.expression);
      const callback = node.arguments[0];
      if (ts.isArrayLiteralExpression(collection) && callback && hasTabRole(callback)) {
        assert.ok(collection.elements.every(ts.isStringLiteral), "the tab collection must contain only literal view IDs");
        tabCollections.push(collection.elements.map((element) => (element as ts.StringLiteral).text));
      }
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      const view = activeViewName(node.left);
      if (view !== null) branches.push({ view, panel: unwrap(node.right) });
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);

  assert.equal(tabCollections.length, 1, "exactly one literal collection must generate role=tab buttons");
  assert.deepEqual(tabCollections[0], expectedViewIds, "tab collection must contain exactly the seven approved views, once each");
  assert.deepEqual(branches.map(({ view }) => view).sort(), [...expectedViewIds].sort(), "exactly one complete activeView render branch must exist for each approved view");
  for (const [view, , , component] of views) {
    const branch = branches.find((candidate) => candidate.view === view);
    assert.ok(branch, `${view} requires a complete conditional render branch`);
    assert.ok(hasComponent(branch.panel, component, sourceFile), `${view} branch must mount ${component}`);
    for (const [, , , otherComponent] of views) {
      if (otherComponent !== component) assert.equal(hasComponent(branch.panel, otherComponent, sourceFile), false, `${view} branch must not mount ${otherComponent}`);
    }
  }
};

assert.match(preview, /useState<"dispatch" \| "sheet" \| "weighing" \| "sales-orders" \| "demo-sources" \| "movements" \| "traceability">\("dispatch"\)/, "dispatch remains the initial QA view");
assert.match(preview, /aria-label="Vistas de Warehouse T2"/, "the seven-view navigation remains named");
assert.match(preview, /aria-controls=\{`warehouse-t2-\$\{view\}-view`\}/, "tabs retain their panel linkage");
assert.match(preview, /view === "dispatch" \? "Tablero de despacho" : view === "sheet" \? "Hoja de despacho QA" : view === "weighing" \? "Pesaje HMI" : view === "sales-orders" \? "Pedidos de Venta QA" : view === "demo-sources" \? "Fuentes Ventas y Compras QA" : view === "movements" \? "Movimientos QA" : "Trazabilidad QA"/, "the typed seven-view switch retains its visible label correspondence");
validatePreviewStructure(preview);
const eighthTabPreview = preview.replace('["dispatch", "sheet", "weighing", "sales-orders", "demo-sources", "movements", "traceability"] as const', '["dispatch", "sheet", "weighing", "sales-orders", "demo-sources", "movements", "traceability", "unexpected"] as const');
assert.notEqual(eighthTabPreview, preview, "negative fixture must add a eighth tab");
assert.throws(() => validatePreviewStructure(eighthTabPreview), /exactly the seven approved views/, "an unapproved eighth tab must fail the structural contract");
const crossMountedPreview = preview.replace('INITIAL_DISPATCH_BOARD_ORDERS))} /></div>}', 'INITIAL_DISPATCH_BOARD_ORDERS))} /><WarehouseT2DispatchSheet /></div>}'); // F2-FEEDBACK03: the Board now receives the shared sequence props
assert.notEqual(crossMountedPreview, preview, "negative fixture must introduce a second view component in the dispatch branch");
assert.throws(() => validatePreviewStructure(crossMountedPreview), /dispatch branch must not mount WarehouseT2DispatchSheet/, "a cross-mounted view must fail the structural contract");

assert.match(router, /isQaMode && import\.meta\.env\.VITE_ENABLE_WAREHOUSE_T2_PREVIEW === "true"/, "the Preview route requires QA mode and its explicit feature flag");
assert.match(router, /path="\/almacen-t2-preview" element=\{<RoleGuard moduleId="almacen-t2-preview"><WarehouseT2QaPage/, "Preview uses the isolated QA shell behind its existing authorization guard");
assert.match(qaPage, /<WarehouseT2PreviewPage \/>/, "the QA shell hosts only the Preview page");
assert.doesNotMatch(qaPage, /<App\b|useDriverOfflineSync|useNotifications|r2-upload|sharepoint-spike/i, "the QA shell does not mount product mutation systems");
const crossViewSources = [
  ["WarehouseT2PreviewPage.tsx", preview], ["WarehouseT2SharedDispatchBoard.tsx", board], ["WarehouseT2DispatchSheet.tsx", sheet],
  ["WarehouseT2WeighingHmi.tsx", hmi], ["WarehouseT2SalesOrdersQaView.tsx", salesOrders], ["WarehouseT2QaMovementsView.tsx", movements],
  ["WarehouseT2QaTraceabilityView.tsx", traceability],
] as const;
assert.deepEqual(crossViewSources.flatMap(([fileName, source]) => findExternalOperationCalls(source, fileName)), [], "cross-view QA surfaces add no direct mutation or remote operation");
assert.deepEqual(findExternalOperationCalls("busy.current.delete(id);", "local-set.tsx"), [], "busy.current.delete is the allowed local Set cleanup");
assert.equal(findExternalOperationCalls("api.insert({ id });", "insert.tsx").length, 1, "API insert must remain prohibited");
assert.equal(findExternalOperationCalls("api.update({ id });", "update.tsx").length, 1, "API update must remain prohibited");
assert.equal(findExternalOperationCalls("api.delete(id);", "delete.tsx").length, 1, "non-busy Set delete must remain prohibited");
assert.equal(findExternalOperationCalls("fetch('/qa');", "fetch.tsx").length, 1, "direct fetch must remain prohibited");
assert.equal(findExternalOperationCalls("supabase.functions.invoke('qa');", "functions.tsx").length, 1, "functions.invoke must remain prohibited");

assert.match(preview, /const \[dispatchLedger, setDispatchLedger\] = useState\(createBoardLedger\)/, "the Preview creates a local dispatch ledger per mount");
assert.match(sheet, /useState<DispatchSheetLine\[\]>\(\(\) => cloneDispatchSheetLines\(INITIAL_DISPATCH_SHEET_LINES\)\)/, "sheet deep-clones distribution fixtures into local state for each mount");
assert.match(hmi, /const prototypeLists = Array\.from\(\{ length: 7 \}/, "seven HMI ticket positions remain available");
assert.match(hmi, /warehouseT2QaTicketModel/, "ticket positions use their dedicated isolated model");
assert.match(hmi, /summarizeWarehouseT2QaSession\(props\.captures\)/, "HMI captures remain in its independent QA tray");
assert.match(preview, /selectedCrateTypeCode/, "crate selection remains owned by the isolated Preview session");
assert.match(preview, /onSelectCrateType=\{selectCrateType\}/, "Preview connects the crate callback to the HMI");
assert.doesNotMatch(preview + board + hmi + movements + traceability, /localStorage|sessionStorage|indexedDB/, "QA views add no browser persistence");
assert.match(salesOrders, /projectWarehouseT2SalesOrdersForQa/, "sales orders remain a local QA projection");

assert.match(cargaListModel, /nineCargas: \{ cargas: Array\.from\(\{ length: 9 \}/, "the C.1 fixture retains nine cargas");
assert.doesNotMatch(preview + hmi, /warehouseT2CargaListQaModel|resolveWarehouseT2CargaListQaState|WarehouseT2CargaQa|WarehouseT2AsignacionQa/, "C.1 is not integrated with Preview, HMI, or captures");

console.log("Warehouse T2 cross-view regression QA passed: scoped structural navigation, isolation, and C.1 separation contracts.");
