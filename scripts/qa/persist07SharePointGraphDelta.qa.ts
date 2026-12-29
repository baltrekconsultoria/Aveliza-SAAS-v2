import assert from "node:assert/strict";
import {
  buildWarehouseT2GraphDeltaUrl,
  isSafeWarehouseT2GraphDeltaCursor,
  parseWarehouseT2RetryAfterMs,
  readWarehouseT2GraphDelta,
  WarehouseT2GraphDeltaError,
  type WarehouseT2GraphDeltaList,
} from "../../supabase/functions/_shared/warehouseT2SharePointDelta.ts";

const SITE_ID = "aveliza.sharepoint.com,site-collection-id,web-id";
const HEADER_DELTA = "https://graph.microsoft.com/v1.0/sites/aveliza.sharepoint.com%2Csite-collection-id%2Cweb-id/lists/aad2d504-bf05-4cef-a14b-17dc69068aa5/items/delta";
const DETAIL_DELTA = "https://graph.microsoft.com/v1.0/sites/aveliza.sharepoint.com%2Csite-collection-id%2Cweb-id/lists/35088a16-5626-4254-b71e-39babfbf7281/items/delta";
const TOKEN = "synthetic-test-token";

function response(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), { status, headers });
}

function assertReadOnlyRequest(init: RequestInit | undefined): void {
  assert.equal(init?.method, "GET", "Graph delta must use GET only");
  assert.equal(init?.body, undefined, "Graph delta must not send a request body");
  assert.equal((init?.headers as Record<string, string>)?.Authorization, "Bearer " + TOKEN);
  assert.equal(init?.redirect, "manual", "Graph redirects must not be followed to an untrusted host");
}

const headerUrl = buildWarehouseT2GraphDeltaUrl(SITE_ID, "header");
const detailUrl = buildWarehouseT2GraphDeltaUrl(SITE_ID, "detail");
assert.equal(new URL(headerUrl).pathname, new URL(HEADER_DELTA).pathname);
assert.equal(new URL(detailUrl).pathname, new URL(DETAIL_DELTA).pathname);
assert.match(new URL(headerUrl).searchParams.get("$expand") ?? "", /Title,cliente,vendedor,zona,tipo,Estado_venta/);
assert.match(new URL(detailUrl).searchParams.get("$expand") ?? "", /Producto0,Ave,Proveedor,unidades/);
assert.match(new URL(detailUrl).searchParams.get("$expand") ?? "", /Cantidad_confirmada,Hembra_Confirmado,Macho_confirmado/);
assert.throws(() => buildWarehouseT2GraphDeltaUrl("", "header"), TypeError);

assert.equal(isSafeWarehouseT2GraphDeltaCursor(headerUrl), true);
assert.equal(isSafeWarehouseT2GraphDeltaCursor("http://graph.microsoft.com/v1.0/sites/a/lists/b/items/delta"), false);
assert.equal(isSafeWarehouseT2GraphDeltaCursor("https://evil.example/v1.0/sites/a/lists/b/items/delta"), false);
assert.equal(isSafeWarehouseT2GraphDeltaCursor("https://graph.microsoft.com.evil.example/v1.0/sites/a/lists/b/items/delta"), false);
assert.equal(isSafeWarehouseT2GraphDeltaCursor("https://user@graph.microsoft.com/v1.0/sites/a/lists/b/items/delta"), false);
assert.equal(isSafeWarehouseT2GraphDeltaCursor("https://graph.microsoft.com:444/v1.0/sites/a/lists/b/items/delta"), false);
assert.equal(isSafeWarehouseT2GraphDeltaCursor("https://graph.microsoft.com/v1.0/sites/a/lists/b/items/delta#fragment"), false);
assert.equal(isSafeWarehouseT2GraphDeltaCursor("https://graph.microsoft.com/v1.0/sites/a/lists/b/items"), false);
assert.equal(isSafeWarehouseT2GraphDeltaCursor("https://graph.microsoft.com/v1.0/sites/a/lists/b/items/delta?opaque=cursor", headerUrl), false);
assert.equal(parseWarehouseT2RetryAfterMs("2"), 2_000);
assert.equal(parseWarehouseT2RetryAfterMs("0.5"), 500);
assert.equal(parseWarehouseT2RetryAfterMs("not-a-date"), null);
assert.equal(parseWarehouseT2RetryAfterMs("Thu, 01 Jan 1970 00:00:05 GMT", 1_000), 4_000);

const initialNext = "https://graph.microsoft.com/v1.0/sites/aveliza.sharepoint.com%2Csite-collection-id%2Cweb-id/lists/aad2d504-bf05-4cef-a14b-17dc69068aa5/items/delta?opaque=next-page-token";
const initialDelta = "https://graph.microsoft.com/v1.0/sites/aveliza.sharepoint.com%2Csite-collection-id%2Cweb-id/lists/aad2d504-bf05-4cef-a14b-17dc69068aa5/items/delta?opaque=baseline-delta-token";
const requestedInitialUrls: string[] = [];
const initialPages = [
  {
    value: [
      { id: "101", fields: { Title: "PV-101" } },
      { id: "102", fields: { Title: "PV-102" } },
    ],
    "@odata.nextLink": initialNext,
  },
  {
    value: [{ id: "103", fields: { Title: "PV-103" } }],
    "@odata.deltaLink": initialDelta,
  },
];
const initialResult = await readWarehouseT2GraphDelta({
  list: "header",
  startUrl: headerUrl,
  accessToken: TOKEN,
  deadlineAt: 10_000,
  initialEnumeration: true,
  now: () => 100,
  fetchFn: async (url, init) => {
    assertReadOnlyRequest(init);
    requestedInitialUrls.push(String(url));
    return response(initialPages.shift());
  },
});
assert.deepEqual(requestedInitialUrls, [headerUrl, initialNext], "Graph nextLink must be followed byte-for-byte unchanged");
assert.equal(initialResult.deltaLink, initialDelta, "the final opaque deltaLink must be returned unchanged");
assert.equal(initialResult.metrics.pages, 2);
assert.equal(initialResult.metrics.requests, 2);
assert.equal(initialResult.metrics.items, 3);
assert.equal(initialResult.metrics.uniqueItems, 3);
assert.equal(initialResult.metrics.snapshotItems, 3);
assert.equal(initialResult.metrics.addedItems, 0);
assert.deepEqual(initialResult.changes.map((change) => change.kind), ["snapshot", "snapshot", "snapshot"]);

const changeNext = "https://graph.microsoft.com/v1.0/sites/aveliza.sharepoint.com%2Csite-collection-id%2Cweb-id/lists/35088a16-5626-4254-b71e-39babfbf7281/items/delta?opaque=next-detail";
const changeDelta = "https://graph.microsoft.com/v1.0/sites/aveliza.sharepoint.com%2Csite-collection-id%2Cweb-id/lists/35088a16-5626-4254-b71e-39babfbf7281/items/delta?opaque=next-detail-delta";
const changePages = [
  {
    value: [
      { id: "201", fields: { Title: "PV-201", cantidad: 5 } },
      { id: "202", fields: { Title: "PV-202", cantidad: 8 } },
      { id: "203", deleted: { state: "deleted" } },
      { id: "204", fields: { Title: "same display title", cantidad: 1 } },
    ],
    "@odata.nextLink": changeNext,
  },
  {
    value: [
      { id: "202", fields: { Title: "PV-202", cantidad: 9 } },
      { id: "205", "@removed": { reason: "deleted" } },
    ],
    "@odata.deltaLink": changeDelta,
  },
];
const requestedDetailUrls: string[] = [];
const detailResult = await readWarehouseT2GraphDelta({
  list: "detail",
  startUrl: DETAIL_DELTA + "?opaque=previous-delta-token",
  accessToken: TOKEN,
  deadlineAt: 10_000,
  knownItemIds: new Set(["201", "203", "205"]),
  now: () => 100,
  fetchFn: async (url, init) => {
    assertReadOnlyRequest(init);
    requestedDetailUrls.push(String(url));
    return response(changePages.shift());
  },
});
assert.deepEqual(requestedDetailUrls, [DETAIL_DELTA + "?opaque=previous-delta-token", changeNext]);
assert.equal(detailResult.deltaLink, changeDelta);
assert.equal(detailResult.metrics.pages, 2);
assert.equal(detailResult.metrics.items, 6);
assert.equal(detailResult.metrics.uniqueItems, 5);
assert.equal(detailResult.metrics.duplicateItems, 1, "repeated IDs are counted, not silently hidden");
assert.equal(detailResult.metrics.addedItems, 2);
assert.equal(detailResult.metrics.modifiedItems, 1);
assert.equal(detailResult.metrics.deletedItems, 2);
assert.deepEqual(
  detailResult.changes.map((change) => [change.itemId, change.kind]),
  [["201", "modified"], ["202", "added"], ["203", "deleted"], ["204", "added"], ["205", "deleted"]],
  "the last occurrence of each Graph item ID determines its state; equal Titles with different IDs remain separate",
);
assert.equal((detailResult.changes.find((change) => change.itemId === "202")?.item.fields as Record<string, unknown>).cantidad, 9);

const noChangeDelta = DETAIL_DELTA + "?opaque=same-cursor";
const noChangeResult = await readWarehouseT2GraphDelta({
  list: "detail",
  startUrl: noChangeDelta,
  accessToken: TOKEN,
  deadlineAt: 10_000,
  knownItemIds: new Set(["301"]),
  now: () => 100,
  fetchFn: async (_url, init) => {
    assertReadOnlyRequest(init);
    return response({ value: [], "@odata.deltaLink": noChangeDelta });
  },
});
assert.equal(noChangeResult.deltaLink, noChangeDelta, "an unchanged delta cursor is valid when Graph reports no changes");
assert.equal(noChangeResult.changes.length, 0);

let retryClock = 0;
let retryCalls = 0;
const retryResult = await readWarehouseT2GraphDelta({
  list: "header",
  startUrl: headerUrl,
  accessToken: TOKEN,
  deadlineAt: 10_000,
  now: () => retryClock,
  nowEpochMs: () => 0,
  sleep: async (milliseconds) => { retryClock += milliseconds; },
  fetchFn: async (_url, init) => {
    assertReadOnlyRequest(init);
    retryCalls += 1;
    if (retryCalls === 1) return response({ error: { code: "throttled" } }, 429, { "Retry-After": "2" });
    return response({ value: [{ id: "401", fields: { Title: "PV-401" } }], "@odata.deltaLink": initialDelta });
  },
});
assert.equal(retryCalls, 2);
assert.equal(retryResult.metrics.requests, 2);
assert.equal(retryResult.metrics.throttledResponses, 1);
assert.equal(retryResult.metrics.retries, 1);
assert.equal(retryResult.metrics.retryDelayMs, 2_000);
assert.equal(retryResult.metrics.statusCounts["429"], 1);
assert.equal(retryResult.metrics.statusCounts["200"], 1);

let exhaustedCalls = 0;
await assert.rejects(
  () => readWarehouseT2GraphDelta({
    list: "header",
    startUrl: headerUrl,
    accessToken: TOKEN,
    deadlineAt: 500,
    now: () => 0,
    nowEpochMs: () => 0,
    fetchFn: async () => {
      exhaustedCalls += 1;
      return response({ error: { code: "throttled" } }, 429, { "Retry-After": "5" });
    },
  }),
  (error: unknown) => error instanceof WarehouseT2GraphDeltaError
    && error.category === "rate_limited"
    && error.context.httpStatus === 429
    && error.context.retryAfterMs === 5_000,
);
assert.equal(exhaustedCalls, 1, "a Retry-After delay beyond the remaining budget must not be ignored");

let expiredCalls = 0;
await assert.rejects(
  () => readWarehouseT2GraphDelta({
    list: "detail",
    startUrl: DETAIL_DELTA + "?opaque=expired",
    accessToken: TOKEN,
    deadlineAt: 10_000,
    now: () => 100,
    fetchFn: async () => {
      expiredCalls += 1;
      return response({ error: { code: "resyncChangesApplyDifferences" } }, 410, { Location: DETAIL_DELTA + "?opaque=restart" });
    },
  }),
  (error: unknown) => error instanceof WarehouseT2GraphDeltaError
    && error.category === "cursor_expired"
    && error.context.restartLocationPresent === true
    && error.context.httpStatus === 410,
);
assert.equal(expiredCalls, 1, "an expired cursor must stop and request an explicit resync decision");

for (const status of [401, 403]) {
  await assert.rejects(
    () => readWarehouseT2GraphDelta({
      list: "header",
      startUrl: headerUrl,
      accessToken: TOKEN,
      deadlineAt: 10_000,
      now: () => 100,
      fetchFn: async () => response({ error: { code: "denied" } }, status),
    }),
    (error: unknown) => error instanceof WarehouseT2GraphDeltaError
      && error.category === (status === 401 ? "unauthorized" : "forbidden")
      && error.context.httpStatus === status,
  );
}

await assert.rejects(
  () => readWarehouseT2GraphDelta({
    list: "header",
    startUrl: headerUrl,
    accessToken: TOKEN,
    deadlineAt: 10_000,
    now: () => 100,
    fetchFn: async () => response({ value: [], "@odata.nextLink": "https://evil.example/v1.0/sites/a/lists/b/items/delta" }),
  }),
  (error: unknown) => error instanceof WarehouseT2GraphDeltaError && error.category === "invalid_cursor",
);

let cycleCalls = 0;
const cycleLink = HEADER_DELTA + "?opaque=cycle";
await assert.rejects(
  () => readWarehouseT2GraphDelta({
    list: "header",
    startUrl: headerUrl,
    accessToken: TOKEN,
    deadlineAt: 10_000,
    now: () => 100,
    fetchFn: async () => {
      cycleCalls += 1;
      return response({ value: [], "@odata.nextLink": cycleCalls === 1 ? cycleLink : cycleLink });
    },
  }),
  (error: unknown) => error instanceof WarehouseT2GraphDeltaError && error.category === "invalid_cursor",
);
assert.equal(cycleCalls, 2);

await assert.rejects(
  () => readWarehouseT2GraphDelta({
    list: "header",
    startUrl: headerUrl,
    accessToken: TOKEN,
    deadlineAt: 10_000,
    now: () => 100,
    fetchFn: async () => response({ value: [] }),
  }),
  (error: unknown) => error instanceof WarehouseT2GraphDeltaError && error.category === "invalid_response",
);

await assert.rejects(
  () => readWarehouseT2GraphDelta({
    list: "header",
    startUrl: headerUrl,
    accessToken: TOKEN,
    deadlineAt: 10_000,
    now: () => 100,
    fetchFn: async () => { throw new DOMException("timed out", "TimeoutError"); },
  }),
  (error: unknown) => error instanceof WarehouseT2GraphDeltaError && error.category === "timeout",
);

for (const list of ["header", "detail"] as WarehouseT2GraphDeltaList[]) {
  const url = buildWarehouseT2GraphDeltaUrl(SITE_ID, list);
  const endpoint = new URL(url);
  assert.equal(endpoint.origin, "https://graph.microsoft.com");
  assert.ok(endpoint.pathname.endsWith("/items/delta"));
}

console.log("PERSIST07_SHAREPOINT_GRAPH_DELTA_OFFLINE_PASS");
console.log(JSON.stringify({
  lists: ["TBR_CLIENTES", "TBR_CLIENTES_DETALLE"],
  scenarios: [
    "initial baseline pagination and opaque deltaLink",
    "incremental add/modify/delete classification",
    "last-occurrence semantics and ID-based identity",
    "429 Retry-After and bounded retry",
    "410 cursor-expiry stop and explicit resync",
    "cursor origin/path validation and cycle detection",
    "read-only GET boundary",
  ],
  liveGraph: "NOT_RUN: app identity, effective read grant and QA-H01 perimeter remain unverified",
  persistence: "NONE: no deltaLink or item data persisted",
}));
