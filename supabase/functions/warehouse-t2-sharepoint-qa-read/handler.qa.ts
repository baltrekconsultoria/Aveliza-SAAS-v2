import assert from "node:assert/strict";
import { test } from "node:test";
import { createQaReadHandler } from "./handler.ts";

const origin = "https://qa.example.test";
const authOrigin = "https://supabase.example.test";
const admin = "00000000-0000-0000-0000-000000000001";
const header = "00000000-0000-0000-0000-000000000002";
const detail = "00000000-0000-0000-0000-000000000003";
const column = "00000000-0000-0000-0000-000000000004";
const title = "PV O'Connor ";
const unaccreditedCustomer = "Cliente sintético fuera del piloto";
const env: Record<string, string> = {
  SUPABASE_URL: authOrigin, SUPABASE_ANON_KEY: "public-qa-key",
  WAREHOUSE_T2_QA_ALLOWED_ORIGIN: origin, WAREHOUSE_T2_QA_ALLOWED_USER_IDS: admin,
  WAREHOUSE_T2_QA_HEADER_ITEM_IDS: "157",
  WAREHOUSE_T2_QA_HEADER_LIST_ID: header, WAREHOUSE_T2_QA_HEADER_TITLE_COLUMN_ID: column,
  WAREHOUSE_T2_QA_DETAIL_LIST_ID: detail, WAREHOUSE_T2_QA_DETAIL_TITLE_COLUMN_ID: column,
  WAREHOUSE_T2_QA_MS_TENANT_ID: header, WAREHOUSE_T2_QA_MS_CLIENT_ID: detail,
  WAREHOUSE_T2_QA_MS_SITE_ID: "site-id", WAREHOUSE_T2_QA_MS_CLIENT_SECRET: "test-secret",
};

const detailItem = { id: "201", fields: {
  Title: title, cliente: "Cliente de detalle", Producto0: "Producto simulado", Ave: "Dimensión QA", Proveedor: "Proveedor QA", unidades: "UND",
  cantidad: 0, cantidadhembra: null, cantidadmacho: 11, Cantidad_confirmada: 7, Hembra_Confirmado: 2, Macho_confirmado: 3,
} };

function harness(options: {
  userStatus?: number; userId?: string; anonymous?: boolean;
  active?: boolean; role?: string; missingProfile?: boolean; indexed?: boolean; duplicate?: boolean; headerNext?: boolean; detailNext?: boolean;
  detailStatus?: number; brokenEnvelope?: boolean; malformed?: boolean; timeout?: boolean;
  detailCount?: number; duplicateDetail?: boolean; config?: Record<string, string>;
} = {}) {
  const calls: { url: URL; init: RequestInit }[] = [];
  const transport: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    calls.push({ url, init });
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.ok(init.signal);
    if (url.origin === authOrigin) {
      assert.equal(init.method, "GET");
      assert.equal(new Headers(init.headers).get("Authorization"), "Bearer mock-token");
      if (url.pathname.endsWith("/user")) {
        return Response.json({ id: options.userId ?? admin, role: "authenticated", is_anonymous: options.anonymous ?? false },
          { status: options.userStatus ?? 200 });
      }
      assert.equal(url.searchParams.get("id"), "eq." + admin);
      return Response.json(options.missingProfile ? [] : [{ role: options.role ?? "administrator", is_active: options.active ?? true }]);
    }
    if (url.hostname === "login.microsoftonline.com") {
      assert.equal(init.method, "POST");
      return Response.json({ access_token: "backend-token" });
    }
    assert.equal(url.hostname, "graph.microsoft.com");
    assert.equal(init.method, "GET");
    assert.equal(new Headers(init.headers).get("Authorization"), "Bearer backend-token");
    assert.equal(new Headers(init.headers).has("Prefer"), false);
    if (url.pathname.includes("/columns/")) {
      return Response.json({ name: "Title", indexed: options.indexed ?? true });
    }
    if (url.pathname.endsWith("/items/157")) return Response.json({ id: "157", fields: { Title: title, cliente: "Cliente QA", Estado_venta: "Confirmado" } });
    assert.equal(url.searchParams.get("$filter"), "fields/Title eq 'PV O''Connor '");
    if (url.pathname.includes(header)) {
      assert.equal(url.searchParams.get("$top"), "2");
      const candidates = [{ id: "157", fields: { Title: title } }];
      if (options.duplicate) candidates.push({ id: "158", fields: { Title: title } });
      return Response.json({ value: candidates, ...(options.headerNext && { "@odata.nextLink": "ignored" }) });
    }
    assert.ok(url.pathname.includes(detail));
    assert.equal(url.searchParams.get("$top"), "20");
    if (options.timeout) throw new DOMException("private upstream detail", "TimeoutError");
    if (options.detailStatus) return Response.json({ upstream_private: "must not return" }, { status: options.detailStatus });
    if (options.brokenEnvelope) return Response.json({ value: [{ id: "201" }] });
    if (options.duplicateDetail) return Response.json({ value: [detailItem, detailItem] });
    if (options.detailCount !== undefined) {
      return Response.json({ value: Array.from({ length: options.detailCount }, (_, index) => ({
        ...detailItem, id: String(201 + index),
      })) });
    }
    const item = options.malformed ? { ...detailItem, fields: { ...detailItem.fields, cantidad: "0" } } : detailItem;
    return Response.json({
      value: [item, { id: "202", fields: { ...detailItem.fields, Title: title.toLowerCase(), cliente: unaccreditedCustomer } }],
      ...(options.detailNext && { "@odata.nextLink": "https://never-follow.example.test/private" }),
    });
  };
  const handler = createQaReadHandler((key) => ({ ...env, ...options.config })[key], transport);
  return { calls, request: (method = "GET", token: string | null = "mock-token", requestOrigin = origin, path = "") => handler(
    new Request("https://edge.example.test/read" + path, { method, headers: { Origin: requestOrigin, ...(token && { Authorization: "Bearer " + token }) } }),
  ) };
}

test("CORS y métodos, sin ninguna llamada upstream", async () => {
  const { request, calls } = harness();
  const preflight = await request("OPTIONS", null);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), origin);
  assert.equal(preflight.headers.get("Cache-Control"), "no-store");
  for (const method of ["POST", "PUT", "PATCH", "DELETE", "HEAD"]) {
    const response = await request(method);
    assert.equal(response.status, 405);
    assert.equal(response.headers.get("Allow"), "GET, OPTIONS");
  }
  assert.equal((await request("GET", null)).status, 401);
  const wrongOrigin = await request("GET", null, "https://public.example.test");
  assert.equal(wrongOrigin.status, 403);
  assert.equal(wrongOrigin.headers.has("Access-Control-Allow-Origin"), false);
  assert.equal(calls.length, 0);
});

test("JWT inválido, vencido o anónimo y acceso denegado por identidad, rol o perfil", async () => {
  for (const [options, status] of [
    [{ userStatus: 401 }, 401], [{ anonymous: true }, 401], [{ userId: detail }, 403],
    [{ missingProfile: true }, 403], [{ active: false }, 403], [{ role: "qa_viewer" }, 403],
  ] as const) {
    const { request, calls } = harness(options);
    const response = await request();
    assert.equal(response.status, status);
    assert.equal((await response.json()).snapshot, undefined);
    assert.ok(calls.every(({ url }) => url.origin === authOrigin));
  }
});

test("Lectura acotada con asociación literal y seis cantidades independientes", async () => {
  const { request, calls } = harness();
  const reply = await request();
  assert.equal(reply.status, 200);
  assert.equal(reply.headers.get("Cache-Control"), "no-store");
  const { snapshot } = await reply.json();
  assert.equal(snapshot.source, "sharepoint");
  assert.equal(snapshot.coverage, "partial");
  assert.ok(snapshot.diagnostics.some(issue => issue.code === "unaccredited_detail_association"));
  assert.ok(!JSON.stringify(snapshot).includes('"202"'));
  assert.ok(!JSON.stringify(snapshot).includes(unaccreditedCustomer));
  assert.equal(snapshot.orders.length, 1);
  const [order] = snapshot.orders;
  assert.equal(order.externalId, "157");
  assert.equal(order.displayLabel, title);
  assert.equal(order.salesStatus, "Confirmado");
  assert.equal(order.lines.length, 1);
  const [line] = order.lines;
  assert.equal(line.externalLineId, "201");
  assert.deepEqual([line.quantity, line.femaleQuantity, line.maleQuantity,
    line.presaleQuantity, line.presaleFemaleQuantity, line.presaleMaleQuantity], [0, null, 11, 7, 2, 3]);
  assert.equal(snapshot.diagnostics[0].code, "customer_mismatch");
  assert.equal(calls.filter(({ url }) => url.hostname === "graph.microsoft.com").length, 5);
  const detailQuery = calls.find(({ url }) => url.pathname.endsWith(detail + "/items"))?.url;
  // The current projection requests commercial fields before the literal check.
  assert.match(detailQuery?.searchParams.get("$expand") ?? "", /Title,cliente,Producto0/);
  assert.doesNotMatch(JSON.stringify(snapshot), /backend-token|test-secret|mock-token/);
});

test("Acepta 20 detalles y rechaza exceso o IDs repetidos sin deduplicar", async () => {
  const fullPage = await harness({ detailCount: 20 }).request();
  assert.equal(fullPage.status, 200);
  assert.equal((await fullPage.json()).snapshot.orders[0].lines.length, 20);
  for (const options of [{ detailCount: 21 }, { duplicateDetail: true }]) {
    const { calls, request } = harness(options);
    const response = await request();
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { code: "incomplete_data" });
    assert.equal(calls.filter(({ url }) => url.pathname.endsWith(detail + "/items")).length, 1);
  }
});

test("Diagnostica Title duplicado o unicidad incerta, sin consultar detalle", async () => {
  for (const [options, code] of [[{ duplicate: true }, "duplicate_header_title"], [{ headerNext: true }, "unverified_header_title"]] as const) {
    const { request, calls } = harness(options);
    const { snapshot } = await (await request()).json();
    assert.equal(snapshot.coverage, "partial");
    assert.equal(snapshot.orders[0].lines.length, 0);
    assert.equal(snapshot.diagnostics[0].code, code);
    assert.ok(!calls.some(({ url }) => url.pathname.includes(detail + "/items")));
  }
});

test("La primera página de detalle se marca parcial y no se sigue el cursor", async () => {
  const { request, calls } = harness({ detailNext: true });
  const { snapshot } = await (await request()).json();
  assert.equal(snapshot.coverage, "partial");
  assert.ok(snapshot.diagnostics.some((issue: { code: string }) => issue.code === "partial_detail_page"));
  assert.ok(!calls.some(({ url }) => url.hostname === "never-follow.example.test"));
});

test("Falla sin mostrar datos ante falta de índice, permisos, timeout y payload incompleto", async () => {
  for (const [options, status, code] of [
    [{ indexed: false }, 503, "title_index_unverified"], [{ detailStatus: 403 }, 503, "microsoft_forbidden"],
    [{ detailStatus: 429 }, 503, "rate_limited"], [{ timeout: true }, 504, "timeout"],
    [{ brokenEnvelope: true }, 502, "incomplete_data"],
  ] as const) {
    const { request, calls } = harness(options);
    const response = await request();
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { code });
    if (options.indexed === false) assert.ok(!calls.some(({ url }) => url.pathname.includes("/items")));
  }
});

test("Expone el tipo inválido literal sin sustituirlo por cero ni perder la línea", async () => {
  const { request } = harness({ malformed: true });
  const response = await request();
  assert.equal(response.status, 200);
  const { snapshot } = await response.json();
  const [line] = snapshot.orders[0].lines;
  assert.equal(line.invalidFields.cantidad, '"0"');
  assert.equal(line.femaleQuantity, null);
  assert.ok(snapshot.diagnostics.some(issue => issue.detailExternalId === "201" && issue.code === "invalid_graph_field_type"));
});

test("Sólo acepta los IDs configurados en backend y exige su configuración", async () => {
  const withoutConfig = harness({ config: { WAREHOUSE_T2_QA_HEADER_ITEM_IDS: "1,2,3,4" } });
  assert.equal((await withoutConfig.request()).status, 503);
  assert.ok(withoutConfig.calls.every(({ url }) => url.origin === authOrigin));
  const withQuery = harness();
  assert.equal((await withQuery.request("GET", "mock-token", origin, "?id=9999")).status, 400);
  assert.ok(withQuery.calls.every(({ url }) => url.origin === authOrigin));
});
