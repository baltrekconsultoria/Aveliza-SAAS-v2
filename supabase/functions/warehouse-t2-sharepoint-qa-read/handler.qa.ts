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

type Call = { url: URL; init: RequestInit };
const detailReads = (calls: Call[]) => calls.filter(({ url }) => url.pathname.includes(detail + "/items/"));
const graphReads = (calls: Call[]) => calls.filter(({ url }) => url.hostname === "graph.microsoft.com");

function harness(options: {
  userStatus?: number; userId?: string; anonymous?: boolean;
  active?: boolean; role?: string; missingProfile?: boolean; indexed?: boolean; duplicate?: boolean; headerNext?: boolean; detailNext?: boolean;
  detailStatus?: number; brokenEnvelope?: boolean; malformed?: boolean; timeout?: boolean;
  detailCount?: number; duplicateDetail?: boolean; nonliteralOnly?: boolean; lateDuplicate?: boolean; lateHeaderChanged?: boolean;
  projectionViolation?: "fields" | "item" | "page" | "annotation" | "line";
  lineChanged?: boolean; lineIdMismatch?: boolean; lineStatus?: number; lineTimeout?: boolean;
  config?: Record<string, string>;
} = {}) {
  const calls: Call[] = [];
  let headerChecks = 0;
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
    assert.equal(url.searchParams.get("$select"), "id");
    if (url.pathname.endsWith(header + "/items/157")) {
      assert.equal(url.searchParams.get("$expand"), "fields(select=Title,cliente,Estado_venta)");
      return Response.json({ id: "157", fields: { Title: title, cliente: "Cliente QA", Estado_venta: "Confirmado" } });
    }
    if (url.pathname.includes(detail + "/items/")) {
      const id = url.pathname.split("/").at(-1);
      assert.ok(id);
      assert.notEqual(id, "901", "Nonliteral candidates must never receive a commercial GET");
      assert.match(url.searchParams.get("$expand") ?? "", /^fields\(select=Title,cliente,Producto0,/);
      assert.equal(url.searchParams.has("$filter"), false);
      if (options.lineTimeout) throw new DOMException("private upstream detail", "TimeoutError");
      if (options.lineStatus) return Response.json({ upstream_private: unaccreditedCustomer }, { status: options.lineStatus });
      const fields = { ...detailItem.fields, id };
      return Response.json({
        id: options.lineIdMismatch ? "999" : id,
        "@odata.etag": "opaque-test-etag",
        fields: {
          ...fields,
          ...(options.malformed && { cantidad: "0" }),
          ...(options.lineChanged && { Title: title.toLowerCase(), cliente: unaccreditedCustomer }),
          ...(options.projectionViolation === "line" && { unrequested: unaccreditedCustomer }),
        },
      });
    }
    assert.equal(url.searchParams.get("$expand"), "fields(select=Title)");
    assert.equal(url.searchParams.get("$filter"), "fields/Title eq 'PV O''Connor '");
    if (url.pathname.includes(header)) {
      assert.equal(url.searchParams.get("$top"), "2");
      headerChecks++;
      const candidates = [{ id: "157", fields: { Title: headerChecks > 1 && options.lateHeaderChanged ? title.toLowerCase() : title } }];
      if (options.duplicate || (headerChecks > 1 && options.lateDuplicate)) candidates.push({ id: "158", fields: { Title: title } });
      return Response.json({ value: candidates, ...(options.headerNext && { "@odata.nextLink": "ignored" }) });
    }
    assert.ok(url.pathname.includes(detail));
    assert.equal(url.searchParams.get("$top"), "20");
    if (options.timeout) throw new DOMException("private upstream detail", "TimeoutError");
    if (options.detailStatus) return Response.json({ upstream_private: "must not return" }, { status: options.detailStatus });
    if (options.brokenEnvelope) return Response.json({ value: [{ id: "201" }] });
    const candidates = Array.from({ length: options.detailCount ?? (options.nonliteralOnly ? 0 : 1) }, (_, index) => {
      const id = String(201 + index);
      return { id, fields: { Title: title, id } };
    });
    if (options.duplicateDetail) candidates.push(candidates[0]);
    const unrelated = {
      id: "901",
      ...(options.projectionViolation === "item" && { unrequested: unaccreditedCustomer }),
      fields: {
        Title: title.toLowerCase(),
        id: "901",
        ...(options.projectionViolation === "fields" && { cliente: unaccreditedCustomer }),
      },
    };
    return Response.json({
      value: options.detailCount === undefined || options.projectionViolation ? [...candidates, unrelated] : candidates,
      ...(options.detailNext && { "@odata.nextLink": "https://never-follow.example.test/private" }),
      ...(options.projectionViolation === "page" && { unrequested: unaccreditedCustomer }),
      ...(options.projectionViolation === "annotation" && { "@odata.context": { cliente: unaccreditedCustomer } }),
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
  assert.ok(!JSON.stringify(snapshot).includes('"901"'));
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
  assert.equal(graphReads(calls).length, 7);
  const detailQuery = calls.find(({ url }) => url.pathname.endsWith(detail + "/items"))?.url;
  assert.equal(detailQuery?.searchParams.get("$select"), "id");
  assert.equal(detailQuery?.searchParams.get("$expand"), "fields(select=Title)");
  assert.deepEqual(detailReads(calls).map(({ url }) => url.pathname.split("/").at(-1)), ["201"]);
  assert.doesNotMatch(JSON.stringify(snapshot), /backend-token|test-secret|mock-token/);
});

test("Los 20 candidatos se proyectan con ID y Title y solo se consultan cinco líneas", async () => {
  const { request, calls } = harness({ detailCount: 20 });
  const fullPage = await request();
  assert.equal(fullPage.status, 200);
  const { snapshot } = await fullPage.json();
  assert.equal(snapshot.coverage, "partial");
  assert.equal(snapshot.orders[0].lines.length, 5);
  assert.ok(snapshot.diagnostics.some(issue => issue.code === "pilot_detail_limit"));
  assert.equal(graphReads(calls).length, 11);
  assert.deepEqual(detailReads(calls).map(({ url }) => url.pathname.split("/").at(-1)), ["201", "202", "203", "204", "205"]);
});

test("Rechaza en bloque el exceso de candidatos o los IDs repetidos", async () => {
  for (const [options, code] of [
    [{ detailCount: 21 }, "graph_candidate_limit_exceeded"],
    [{ duplicateDetail: true }, "incomplete_data"],
  ] as const) {
    const { calls, request } = harness(options);
    const response = await request();
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { code });
    assert.equal(calls.filter(({ url }) => url.pathname.endsWith(detail + "/items")).length, 1);
    assert.equal(detailReads(calls).length, 0);
  }
});

test("Completa dentro del alcance solo con líneas acreditadas y sin continuación", async () => {
  const { request, calls } = harness({ detailCount: 2 });
  const { snapshot } = await (await request()).json();
  assert.equal(snapshot.coverage, "complete");
  assert.deepEqual(snapshot.orders[0].lines.map(line => line.externalLineId), ["201", "202"]);
  assert.equal(graphReads(calls).length, 8);
  assert.equal(graphReads(calls).at(-1)?.url.pathname.endsWith(header + "/items"), true);
});

test("Candidatos de otros pedidos no generan ninguna lectura comercial de detalle", async () => {
  const { request, calls } = harness({ nonliteralOnly: true });
  const { snapshot } = await (await request()).json();
  assert.equal(snapshot.coverage, "partial");
  assert.equal(snapshot.orders[0].lines.length, 0);
  assert.ok(snapshot.diagnostics.some(issue => issue.code === "unaccredited_detail_association"));
  assert.equal(detailReads(calls).length, 0);
});

test("Una proyección ignorada detiene la consulta y suprime valores upstream", async () => {
  for (const projectionViolation of ["fields", "item", "page", "annotation", "line"] as const) {
    const { calls, request } = harness({ projectionViolation });
    const response = await request();
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { code: "graph_projection_violation" });
    assert.equal(detailReads(calls).length, projectionViolation === "line" ? 1 : 0);
  }
});

test("Omite la línea que cambió de Title o desapareció después de acreditarla", async () => {
  for (const [options, code] of [
    [{ lineChanged: true }, "detail_title_changed"],
    [{ lineStatus: 404 }, "detail_disappeared"],
  ] as const) {
    const { calls, request } = harness({ ...options, detailCount: 1 });
    const response = await request();
    assert.equal(response.status, 200);
    const { snapshot } = await response.json();
    assert.equal(snapshot.coverage, "partial");
    assert.equal(snapshot.orders[0].lines.length, 0);
    assert.ok(snapshot.diagnostics.some(issue => issue.code === code));
    assert.ok(!JSON.stringify(snapshot).includes(unaccreditedCustomer));
    assert.equal(detailReads(calls).length, 1);
  }
});

test("Una respuesta por ID de un ítem distinto se bloquea", async () => {
  const response = await harness({ lineIdMismatch: true }).request();
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { code: "incomplete_data" });
});

test("Si la cabecera cambia o pasa a ser ambigua, suprime todas las líneas antes de responder", async () => {
  for (const [options, code] of [
    [{ lateDuplicate: true }, "duplicate_header_title"],
    [{ lateHeaderChanged: true }, "unverified_header_title"],
  ] as const) {
    const { calls, request } = harness({ ...options, detailCount: 2 });
    const { snapshot } = await (await request()).json();
    assert.equal(snapshot.coverage, "partial");
    assert.equal(snapshot.orders[0].lines.length, 0);
    assert.deepEqual(snapshot.diagnostics.map(issue => issue.code), [code]);
    assert.equal(detailReads(calls).length, 2);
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
  const { request, calls } = harness({ detailNext: true, detailCount: 1 });
  const { snapshot } = await (await request()).json();
  assert.equal(snapshot.coverage, "partial");
  assert.ok(snapshot.diagnostics.some((issue: { code: string }) => issue.code === "partial_detail_page"));
  assert.ok(!calls.some(({ url }) => url.hostname === "never-follow.example.test"));
});

test("401, 403, 429 y timeout de Graph detienen la lectura por ID sin reintentos", async () => {
  for (const [options, status, code] of [
    [{ lineStatus: 401 }, 503, "microsoft_unauthorized"],
    [{ lineStatus: 403 }, 503, "microsoft_forbidden"],
    [{ lineStatus: 429 }, 503, "rate_limited"],
    [{ lineTimeout: true }, 504, "timeout"],
  ] as const) {
    const { calls, request } = harness({ ...options, detailCount: 2 });
    const response = await request();
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { code });
    assert.equal(detailReads(calls).length, 1);
  }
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

test("Exige un solo ID de backend y rechaza IDs enviados por el navegador", async () => {
  for (const value of ["", "157,158", "157,157", "Title"]) {
    const incorrectConfig = harness({ config: { WAREHOUSE_T2_QA_HEADER_ITEM_IDS: value } });
    assert.equal((await incorrectConfig.request()).status, 503);
    assert.ok(incorrectConfig.calls.every(({ url }) => url.origin === authOrigin));
  }
  const withQuery = harness();
  assert.equal((await withQuery.request("GET", "mock-token", origin, "?id=9999")).status, 400);
  assert.ok(withQuery.calls.every(({ url }) => url.origin === authOrigin));
});
