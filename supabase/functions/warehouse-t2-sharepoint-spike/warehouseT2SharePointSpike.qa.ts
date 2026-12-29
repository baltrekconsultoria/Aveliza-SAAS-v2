import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  classifyMicrosoftHttpStatus, classifyMicrosoftRequestFailure, graphEffectiveRequestTimeoutMs, isSafeGraphNextLink,
  readGraphListPages, readWarehouseT2SharePointSpikeConfig,
  sanitizeRetryAfter,
  DIAGNOSTIC_MAX_PAGES_PER_LIST, WAREHOUSE_T2_DETAIL_LIST_ID, WAREHOUSE_T2_GRAPH_MAX_PAGES,
  WAREHOUSE_T2_HEADER_LIST_ID,
  WarehouseT2GraphReadError, WarehouseT2SharePointSpikeConfigurationError,
} from "../_shared/warehouseT2SharePointSpike";
import { mapWarehouseT2SalesOrders, type WarehouseT2RawSalesOrderHeader, type WarehouseT2RawSalesOrderLine } from "../../../src/features/warehouseT2/warehouseT2SalesOrderMapping";
import { mappingDiagnostic, warehouseT2SalesOrderMappingIssueCodes } from "./mappingDiagnostic";

const mappingHeader = (externalId: string, displayLabel: string | null, customerName: string | null): WarehouseT2RawSalesOrderHeader => ({ externalId, displayLabel, customerName });
const mappingLine = (externalLineId: string, displayLabel: string | null, customerName: string | null): WarehouseT2RawSalesOrderLine => ({
  externalLineId, displayLabel, customerName, productName: null, birdType: null, supplierName: null, unit: null,
  quantity: null, femaleQuantity: null, maleQuantity: null, presaleQuantity: null, presaleFemaleQuantity: null, presaleMaleQuantity: null,
});

const diagnosticHeaders = [
  mappingHeader("header-duplicate-1", "duplicate", null),
  mappingHeader("header-duplicate-2", "duplicate", "customer"),
  mappingHeader("header-blank", null, "customer"),
  mappingHeader("header-mismatch", "mismatch", "header customer"),
];
const diagnosticDetails = [
  mappingLine("detail-blank-1", "", "customer"),
  mappingLine("detail-blank-2", null, "customer"),
  mappingLine("detail-orphan", "orphan", "customer"),
  mappingLine("detail-mismatch", "mismatch", "detail customer"),
];
const directMapping = mapWarehouseT2SalesOrders(diagnosticHeaders, diagnosticDetails);
const mappingMetrics = mappingDiagnostic(diagnosticHeaders, diagnosticDetails);
assert.deepEqual({ orders: mappingMetrics.orders, issues: mappingMetrics.issues }, { orders: directMapping.orders.length, issues: directMapping.issues.length }, "diagnostic aggregation must not change mapper output");
assert.equal(mappingMetrics.issue_counts.duplicate_header_title, 1, "the first occurrence must count as one");
assert.equal(mappingMetrics.issue_counts.blank_detail_title, 2, "two matching issues must count as two");
assert.deepEqual(mappingMetrics.issue_counts, {
  duplicate_header_title: 1, blank_header_title: 1, blank_header_customer: 1,
  blank_detail_title: 2, orphan_detail_title: 1, customer_mismatch: 1,
}, "issue codes must be counted independently");
assert.equal(mappingMetrics.issues, Object.values(mappingMetrics.issue_counts).reduce((sum, count) => sum + count, 0), "issues must equal the sum of issue counts");
for (const code of warehouseT2SalesOrderMappingIssueCodes) {
  assert.ok(Number.isInteger(mappingMetrics.issue_counts[code]) && mappingMetrics.issue_counts[code] >= 0, `${code} must be a non-negative integer`);
  assert.ok(Number.isFinite(mappingMetrics.issue_counts[code]), `${code} must never be NaN`);
}
const serializedMappingMetrics = JSON.parse(JSON.stringify(mappingMetrics)) as typeof mappingMetrics;
assert.deepEqual(serializedMappingMetrics.issue_counts, mappingMetrics.issue_counts, "JSON serialization must not turn any count into null");

const completeConfig = (name: string) => ({ WAREHOUSE_T2_MS_TENANT_ID: "tenant", WAREHOUSE_T2_MS_CLIENT_ID: "client", WAREHOUSE_T2_MS_CLIENT_SECRET: "secret", WAREHOUSE_T2_MS_SITE_ID: "site" } as Record<string, string>)[name];
assert.deepEqual(readWarehouseT2SharePointSpikeConfig(completeConfig), { tenantId: "tenant", clientId: "client", clientSecret: "secret", siteId: "site" });
assert.throws(() => readWarehouseT2SharePointSpikeConfig((name) => name === "WAREHOUSE_T2_MS_SITE_ID" ? "" : completeConfig(name)), WarehouseT2SharePointSpikeConfigurationError);
assert.equal(classifyMicrosoftHttpStatus(401), "microsoft_unauthorized");
assert.equal(classifyMicrosoftHttpStatus(403), "microsoft_forbidden");
assert.equal(classifyMicrosoftHttpStatus(429), "rate_limited");
assert.equal(classifyMicrosoftRequestFailure(new DOMException("", "TimeoutError")), "timeout");
assert.equal(classifyMicrosoftRequestFailure(new TypeError("network")), "unreachable");
assert.equal(sanitizeRetryAfter(" 7 "), "7");
assert.equal(sanitizeRetryAfter("untrusted value"), "present");
assert.equal(graphEffectiveRequestTimeoutMs(17), 17, "a Graph request may not outlive the global budget");
assert.equal(graphEffectiveRequestTimeoutMs(9_000), 8_000);
assert.equal(isSafeGraphNextLink("https://graph.microsoft.com/v1.0/next?opaque=token"), true);
assert.equal(isSafeGraphNextLink("http://graph.microsoft.com/v1.0/next"), false);
assert.equal(isSafeGraphNextLink("https://evil.example/v1.0/next"), false);

const nextLink = "https://graph.microsoft.com/v1.0/opaque-next-link?token=do-not-parse";
const requestedUrls: string[] = [];
const pages = [
  { value: [{ id: "sp-item-1", fields: { Title: "Title literal 1" } }, { id: "sp-item-2", fields: { Title: "Title literal 2" } }], "@odata.nextLink": nextLink },
  { value: [{ id: "sp-item-3", fields: { Title: "Title literal 3" } }, { id: "sp-item-4", fields: { Title: "Title literal 4" } }] },
];
const diagnostic = await readGraphListPages({
  list: "header", firstPageUrl: "https://graph.microsoft.com/v1.0/first", accessToken: "test-token", deadlineAt: 10_000, now: () => 0,
  fetchFn: async (url) => { requestedUrls.push(String(url)); return new Response(JSON.stringify(pages.shift()), { status: 200 }); },
});
assert.equal(diagnostic.complete, true);
assert.equal(diagnostic.has_more, false);
assert.equal(diagnostic.stop_reason, "end_of_collection");
assert.deepEqual({ pages: diagnostic.pages, items: diagnostic.items }, { pages: 2, items: 4 });
assert.deepEqual(requestedUrls, ["https://graph.microsoft.com/v1.0/first", nextLink], "nextLink must be followed unchanged");

const diagnosticPageUrls: string[] = [];
const diagnosticCapPages = Array.from({ length: DIAGNOSTIC_MAX_PAGES_PER_LIST + 1 }, (_, index) => ({
  value: [{ id: `detail-${index + 1}`, fields: { Title: `Detail ${index + 1}` } }],
  "@odata.nextLink": `https://graph.microsoft.com/v1.0/opaque-detail-${index + 1}`,
}));
const cappedDiagnostic = await readGraphListPages({
  list: "detail", firstPageUrl: "https://graph.microsoft.com/v1.0/first-detail", accessToken: "test", deadlineAt: 10_000, now: () => 0,
  fetchFn: async (url) => { diagnosticPageUrls.push(String(url)); return new Response(JSON.stringify(diagnosticCapPages.shift()), { status: 200 }); },
});
assert.equal(DIAGNOSTIC_MAX_PAGES_PER_LIST, 3, "the diagnostic cap is explicitly three pages per list");
assert.deepEqual({ complete: cappedDiagnostic.complete, pages: cappedDiagnostic.pages, has_more: cappedDiagnostic.has_more, stop_reason: cappedDiagnostic.stop_reason }, {
  complete: false, pages: 3, has_more: true, stop_reason: "diagnostic_page_cap",
});
assert.equal(diagnosticPageUrls.length, DIAGNOSTIC_MAX_PAGES_PER_LIST, "the diagnostic cap must stop before a fourth Graph request");
await assert.rejects(
  () => readGraphListPages({ list: "detail", firstPageUrl: "https://graph.microsoft.com/v1.0/first", accessToken: "test", deadlineAt: 10_000, now: () => 0, fetchFn: async () => new Response(JSON.stringify({ value: [], "@odata.nextLink": "https://evil.example/next" })) }),
  (error: unknown) => error instanceof WarehouseT2GraphReadError && error.category === "unexpected",
);
await assert.rejects(
  () => readGraphListPages({ list: "detail", firstPageUrl: "https://graph.microsoft.com/v1.0/first", accessToken: "test", deadlineAt: 10_000, now: () => 0, fetchFn: async () => new Response(null, { status: 429, headers: { "Retry-After": "7" } }) }),
  (error: unknown) => error instanceof WarehouseT2GraphReadError && error.category === "rate_limited" && error.context.retryAfter === "7",
);
async function fetchFn(): Promise<Response> { return new Response(); }
await assert.rejects(
  () => readGraphListPages({ list: "detail", firstPageUrl: "https://graph.microsoft.com/v1.0/first", accessToken: "test", deadlineAt: 0, now: () => 0, fetchFn }),
  (error: unknown) => error instanceof WarehouseT2GraphReadError && error.category === "timeout",
);
let elapsedAfterFetch = 0;
await assert.rejects(
  () => readGraphListPages({
    list: "detail", firstPageUrl: "https://graph.microsoft.com/v1.0/first", accessToken: "test", deadlineAt: 10,
    now: () => elapsedAfterFetch,
    fetchFn: async () => {
      elapsedAfterFetch = 10;
      return new Response(JSON.stringify({ value: [] }));
    },
  }),
  (error: unknown) => error instanceof WarehouseT2GraphReadError && error.category === "timeout",
);
let elapsedAfterProgress = 0;
let progressCalls = 0;
await assert.rejects(
  () => readGraphListPages({
    list: "header", firstPageUrl: "https://graph.microsoft.com/v1.0/first", accessToken: "test", deadlineAt: 100,
    now: () => elapsedAfterProgress,
    fetchFn: async () => {
      progressCalls += 1;
      if (progressCalls === 1) {
        elapsedAfterProgress = 25;
        return new Response(JSON.stringify({ value: [{ id: "header-1", fields: { Title: "Header 1" } }], "@odata.nextLink": "https://graph.microsoft.com/v1.0/next-header" }));
      }
      elapsedAfterProgress = 60;
      throw new DOMException("request timed out", "TimeoutError");
    },
  }),
  (error: unknown) => error instanceof WarehouseT2GraphReadError
    && error.category === "timeout"
    && error.context.pages === 1
    && error.context.items === 1
    && error.context.latencyMs === 60,
);
let cycleCalls = 0;
await assert.rejects(
  () => readGraphListPages({ list: "detail", firstPageUrl: "https://graph.microsoft.com/v1.0/first", accessToken: "test", deadlineAt: 10_000, now: () => 0, fetchFn: async () => {
    cycleCalls += 1; return new Response(JSON.stringify({ value: [], "@odata.nextLink": nextLink }));
  }}),
  (error: unknown) => error instanceof WarehouseT2GraphReadError && error.context.pages === 2,
);
assert.equal(cycleCalls, 2);
assert.ok(WAREHOUSE_T2_GRAPH_MAX_PAGES > 0, "pagination must have a safety cap");

const functionPath = fileURLToPath(new URL("./index.ts", import.meta.url));
const functionText = await readFile(functionPath, "utf8");
const sharedPath = fileURLToPath(new URL("../_shared/warehouseT2SharePointSpike.ts", import.meta.url));
const sharedText = await readFile(sharedPath, "utf8");
assert.match(sharedText, new RegExp(WAREHOUSE_T2_HEADER_LIST_ID));
assert.match(sharedText, new RegExp(WAREHOUSE_T2_DETAIL_LIST_ID));
assert.match(functionText, /readGraphListPages\(\{ list: "header"/);
assert.match(functionText, /readGraphListPages\(\{ list: "detail"/);
assert.ok(functionText.indexOf('list: "header"') < functionText.indexOf('list: "detail"'), "lists must be read sequentially: header then detail");
assert.match(functionText, /status: "mapping_diagnostic"/);
assert.match(functionText, /failedHeader\?\.latencyMs/);
assert.match(functionText, /method: "POST"/, "OAuth token request remains POST");
assert.match(functionText, /login\.microsoftonline\.com/, "OAuth POST must be only against Microsoft login");
assert.match(sharedText, /method: "GET"/, "Graph list requests must be GET");
assert.doesNotMatch(sharedText, /method:\s*"(?:POST|PATCH|PUT|DELETE)"/, "Graph may not write");
assert.match(functionText, /Title,cliente/, "header selects current evidenced fields");
assert.match(functionText, /Title,cliente,Producto0,Ave,Proveedor,unidades/, "detail selects current evidenced fields");
const mappingDiagnosticPath = fileURLToPath(new URL("./mappingDiagnostic.ts", import.meta.url));
const mappingDiagnosticText = await readFile(mappingDiagnosticPath, "utf8");
assert.match(functionText, /mappingDiagnostic/, "4A.5 must invoke the diagnostic mapper aggregation");
assert.match(mappingDiagnosticText, /mapWarehouseT2SalesOrders/, "4A.5 must invoke the existing mapper");
assert.match(functionText, /toWarehouseT2RawHeader/);
assert.match(functionText, /toWarehouseT2RawLine/);
assert.doesNotMatch(functionText, /\.from\([^)]*\)\.(?:insert|update|upsert|delete)\(/, "4A.4 must not persist through Supabase");
assert.doesNotMatch(functionText, /fixture-|deterministicMappingDiagnostic|adaptWarehouseT2GraphPayload/, "runtime must map real Graph raws, never synthetic fixtures");
assert.match(functionText, /headers\.push\(result\.raw\)/, "real header raws must be accumulated for mapping");
assert.match(functionText, /details\.push\(result\.raw\)/, "real detail raws must be accumulated for mapping");
assert.match(functionText, /sample_scope:/, "response must identify its bounded diagnostic sample");
for (const forbiddenReturnedField of ["access_token", "client_secret", "Authorization", "fields"]) {
  const returnedBodies = functionText.split("\n").filter((line) => line.includes("return json("));
  assert.ok(returnedBodies.every((body) => !body.includes(forbiddenReturnedField)), `${forbiddenReturnedField} must not be returned`);
}
assert.doesNotMatch(functionText, /lists:\s*\{\s*headers/, "response must not return raw list diagnostics");
const returnedBodies = functionText.split("\n").filter((line) => line.includes("return json("));
for (const forbiddenReturnedField of ["access_token", "client_secret", "Authorization", "nextLink", "fields", "Title"]) {
  assert.ok(returnedBodies.every((body) => !body.includes(forbiddenReturnedField)), `${forbiddenReturnedField} must not be returned`);
}
console.log("warehouse T2 SharePoint spike QA: PASS");
