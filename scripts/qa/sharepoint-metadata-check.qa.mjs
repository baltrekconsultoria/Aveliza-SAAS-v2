import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";
import { checkSharePointMetadata, readCredentials } from "./sharepoint-metadata-check.mjs";

const env = {
  VITE_SUPABASE_URL: "https://tvwjtuotawpamkgtiote.supabase.co",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_synthetic_only",
};
const userId = "00000000-0000-0000-0000-000000000001";
const email = "example@qa.example.test";
const password = "mock-password";
const accessToken = "mock-access-token";
const privateValue = "untrusted-private-value";
const login = "/auth/v1/token?grant_type=password";
const logout = "/auth/v1/logout?scope=local";
const metadataPath = "/functions/v1/warehouse-t2-sharepoint-metadata-qa";
const metadata = {
  ok: true, status: "metadata_only", metadata_complete: true, contract_verified: false,
  site: { id: "mock-site-id", name: "AVELIZA_APPS" },
  requests: { graph_gets: 5, microsoft_token_posts: 1 },
  lists: [{
    name: "TBR_CLIENTES",
    id: "mock-header-list-id",
    columns: [{ id: "mock-column-id", name: "Title", type: "text", indexed: true, hidden: false, dateTime: null, unexpected: privateValue }],
    missing: [], diagnostics: [],
    additional_columns: 0,
    unexpected: privateValue,
  }, {
    name: "TBR_CLIENTES_DETALLE",
    id: "mock-detail-list-id",
    columns: [{ name: "Title", type: "text", indexed: null }, { name: "cantidad", type: "number", indexed: false }],
    missing: ["Proveedor"], diagnostics: [{ code: "expected_field_missing", name: "Proveedor", unexpected: privateValue }],
  }],
  unexpected: privateValue,
};
const column = (name, type = "text") => ({ name, type, indexed: name === "Title" ? true : null });
const quantityNames = ["cantidad", "cantidadhembra", "cantidadmacho", "Cantidad_confirmada", "Hembra_Confirmado", "Macho_confirmado"];
const completeMetadata = {
  ...metadata,
  lists: [
    { ...metadata.lists[0], columns: ["Title", "cliente", "Estado_venta"].map(name => column(name)) },
    {
      ...metadata.lists[1], missing: [], diagnostics: [],
      columns: [
        ...["Title", "cliente", "Producto0", "Ave", "Proveedor", "unidades"].map(name => column(name)),
        ...quantityNames.map(name => column(name, "number")),
      ],
    },
  ],
};
// Only column definitions. The two choice columns reproduce the evidence available from the real inventory.
const observedSchemaFixture = {
  ...completeMetadata,
  lists: [
    completeMetadata.lists[0],
    {
      ...completeMetadata.lists[1],
      columns: completeMetadata.lists[1].columns.map(entry => ["Producto0", "Ave"].includes(entry.name)
        ? { ...entry, type: "choice" } : entry),
    },
  ],
};

function run({
  config = env, loginStatus = 200, profileStatus = 200, profile = { id: userId, role: "administrator", is_active: true },
  metadataStatus = 200, metadataBody = metadata, logoutStatus = 204, metadataTimeout = false, rawMetadata = null,
} = {}) {
  const calls = [];
  const callDetails = [];
  let prompts = 0;
  const task = checkSharePointMetadata({
    env: config,
    prompt: async () => {
      prompts++;
      return { email, password };
    },
    fetchImpl: async (input, init) => {
      const url = new URL(input);
      const route = url.pathname + url.search;
      calls.push(url.pathname === "/rest/v1/profiles" ? url.pathname : route);
      callDetails.push({ url, init });
      if (route === login) {
        return loginStatus === 200 ? Response.json({
          access_token: accessToken, refresh_token: "mock-refresh-token", token_type: "bearer", expires_in: 600,
          user: { id: userId, email, role: "authenticated", aud: "authenticated" },
        }) : Response.json({ code: "invalid_credentials", msg: privateValue }, { status: loginStatus });
      }
      if (url.pathname === "/rest/v1/profiles") {
        return Response.json(profile ? [profile] : [], { status: profileStatus });
      }
      if (route === metadataPath) {
        if (metadataTimeout) throw new DOMException(privateValue, "TimeoutError");
        if (rawMetadata !== null) return new Response(rawMetadata, { status: metadataStatus });
        return Response.json(metadataBody, { status: metadataStatus });
      }
      if (route === logout) {
        return logoutStatus === 204 ? new Response(null, { status: 204 })
          : Response.json({ message: privateValue }, { status: logoutStatus });
      }
      throw new Error("Unexpected destination");
    },
  });
  return { task, calls, callDetails, get prompts() { return prompts; } };
}

function assertNoPrivateValues(report) {
  const output = JSON.stringify(report);
  for (const value of [email, password, accessToken, "mock-refresh-token", privateValue, env.VITE_SUPABASE_PUBLISHABLE_KEY]) {
    assert.equal(output.includes(value), false);
  }
}

test("una sola lectura de metadatos y cierre de la sesión local", async () => {
  const execution = run();
  const result = await execution.task;
  assert.equal(result.http_status, 200);
  assert.equal(result.status, "metadata_only");
  assert.equal(result.session_close, "signed_out");
  assert.equal(result.contract_verified, false);
  assert.equal(result.schema_check, "no_go");
  assert.deepEqual(result.lists.map(list => list.title_indexed), [true, null]);
  assert.deepEqual(result.lists[1].missing, ["Proveedor"]);
  assert.deepEqual(result.requests, { graph_gets: 5, microsoft_token_posts: 1 });
  assert.deepEqual(execution.calls, [login, "/rest/v1/profiles", metadataPath, logout]);
  assert.deepEqual(execution.callDetails.map(({ init }) => init.method), ["POST", "GET", "GET", "POST"]);
  for (const { url, init } of execution.callDetails) {
    assert.equal(url.origin, env.VITE_SUPABASE_URL);
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
  }
  const [loginCall, profileCall, metadataCall, logoutCall] = execution.callDetails;
  assert.equal(JSON.parse(loginCall.init.body).password, password);
  assert.equal(profileCall.url.searchParams.get("id"), "eq." + userId);
  assert.equal(metadataCall.init.body, undefined);
  for (const call of [profileCall, metadataCall, logoutCall]) {
    assert.equal(new Headers(call.init.headers).get("authorization"), "Bearer " + accessToken);
  }
  assertNoPrivateValues(result);
});

test("configuración inválida detiene la ejecución antes de pedir credenciales", async () => {
  for (const config of [{}, { ...env, VITE_SUPABASE_URL: "https://other.example.test" },
    { ...env, VITE_SUPABASE_PUBLISHABLE_KEY: "sb_secret_synthetic_only" }]) {
    const execution = run({ config });
    assert.equal((await execution.task).status, "invalid_public_configuration");
    assert.equal(execution.prompts, 0);
    assert.deepEqual(execution.calls, []);
  }
});

test("fallo de Auth y perfiles sin permiso detienen la consulta", async () => {
  const failedLogin = run({ loginStatus: 400 });
  const authentication = await failedLogin.task;
  assert.equal(authentication.status, "authentication_failed");
  assertNoPrivateValues(authentication);
  assert.deepEqual(failedLogin.calls, [login]);
  for (const profile of [null, { id: userId, role: "administrator", is_active: false },
    { id: userId, role: "qa_viewer", is_active: true }, { id: "other", role: "administrator", is_active: true }]) {
    const execution = run({ profile });
    const result = await execution.task;
    assert.equal(result.status, "active_administrator_required");
    assert.equal(result.session_close, "signed_out");
    assert.deepEqual(execution.calls, [login, "/rest/v1/profiles", logout]);
  }
});

test("401, 403, 504 y timeout local no reintentan la función ni imprimen su respuesta cruda", async () => {
  for (const [http, status] of [[401, "unauthorized"], [403, "forbidden"], [504, "timeout"], [502, "upstream_error"]]) {
    const execution = run({ metadataStatus: http, metadataBody: { status: "upstream_error", detail: privateValue } });
    const result = await execution.task;
    assert.equal(result.http_status, http);
    assert.equal(result.status, status);
    assert.equal(result.session_close, "signed_out");
    assertNoPrivateValues(result);
    assert.deepEqual(execution.calls, [login, "/rest/v1/profiles", metadataPath, logout]);
  }
  const execution = run({ metadataTimeout: true });
  const result = await execution.task;
  assert.equal(result.http_status, null);
  assert.equal(result.status, "timeout");
  assert.deepEqual(execution.calls, [login, "/rest/v1/profiles", metadataPath, logout]);
});

test("una respuesta fuera del contrato y el fallo de cierre se informan sin datos crudos", async () => {
  const execution = run({ metadataBody: { ...metadata, lists: [{ name: privateValue }] }, logoutStatus: 500 });
  const result = await execution.task;
  assert.equal(result.status, "metadata_format_error");
  assert.equal(result.reason, "invalid_list_names");
  assert.equal(result.session_close, "unconfirmed");
  assert.equal(result.lists, undefined);
  assertNoPrivateValues(result);
});

test("el contrato remoto deriva ambos índices de columns y conserva contract_verified=false", async () => {
  const body = structuredClone(completeMetadata);
  body.lists[0].title_indexed = false;
  const result = await run({ metadataBody: body }).task;
  assert.equal(result.status, "metadata_only");
  assert.equal(result.schema_check, "go");
  assert.equal(result.contract_verified, false);
  assert.deepEqual(result.lists.map(list => list.title_indexed), [true, true]);
});

test("la fixture del esquema real conserva las seis cantidades y deja las dos elecciones indeterminadas", async () => {
  const result = await run({ metadataBody: observedSchemaFixture }).task;
  assert.equal(result.http_status, 200);
  assert.equal(result.status, "metadata_only");
  assert.equal(result.metadata_complete, true);
  assert.equal(result.contract_verified, false);
  assert.deepEqual(result.requests, { graph_gets: 5, microsoft_token_posts: 1 });
  assert.deepEqual(result.lists.map(list => list.title_indexed), [true, true]);
  assert.equal(result.schema_check, "indeterminate");
  const detail = result.lists[1];
  assert.deepEqual(detail.columns.filter(entry => entry.type === "number").map(entry => entry.name), quantityNames);
  assert.deepEqual(detail.missing, []);
  assert.deepEqual(detail.diagnostics, []);
  assert.deepEqual(detail.schema_issues, ["Producto0", "Ave"].map(name => ({
    name, code: "choice_cardinality_unconfirmed", severity: "indeterminate",
  })));
});

test("la evidencia del operador acredita dos choices de la lista inspeccionada y conserva el contrato remoto", async () => {
  const body = structuredClone(observedSchemaFixture);
  body.lists[1].id = "35088a16-5626-4254-b71e-39babfbf7281";
  const result = await run({ metadataBody: body }).task;
  assert.equal(result.schema_check, "go");
  assert.equal(result.contract_verified, false);
  assert.deepEqual(result.lists[1].schema_issues, []);
  assert.deepEqual(result.lists[1].choice_cardinality_evidence, ["Producto0", "Ave"].map(name => ({
    name, source: "operator_sharepoint_column_configuration",
    presentation: "drop_down_menu", multiple_selections: false,
  })));
  assert.deepEqual(result.lists[1].columns.filter(entry => entry.type === "choice"), [
    { name: "Producto0", type: "choice", indexed: null },
    { name: "Ave", type: "choice", indexed: null },
  ]);
  assert.deepEqual(result.lists[1].diagnostics, body.lists[1].diagnostics);
  assert.deepEqual(result.lists[1].missing, body.lists[1].missing);

  body.lists[1].columns.find(entry => entry.name === "cliente").type = "choice";
  const otherChoice = await run({ metadataBody: body }).task;
  assert.equal(otherChoice.schema_check, "indeterminate");
  assert.deepEqual(otherChoice.lists[1].schema_issues, [
    { name: "cliente", code: "choice_cardinality_unconfirmed", severity: "indeterminate" },
  ]);

  body.lists[1].columns.find(entry => entry.name === "Ave").type = "lookup";
  const changedType = await run({ metadataBody: body }).task;
  assert.equal(changedType.schema_check, "no_go");
  assert.deepEqual(changedType.lists[1].choice_cardinality_evidence.map(entry => entry.name), ["Producto0"]);

  delete body.site;
  const unverifiedSite = await run({ metadataBody: body }).task;
  assert.deepEqual(unverifiedSite.lists[1].choice_cardinality_evidence, []);
});

test("las seis cantidades requieren coincidencia literal de mayúsculas y minúsculas", async () => {
  for (const name of quantityNames) {
    const body = structuredClone(completeMetadata);
    const wrongCase = name === "Macho_confirmado" ? "Macho_Confirmado" : name.toUpperCase();
    body.lists[1].columns.find(entry => entry.name === name).name = wrongCase;
    const result = await run({ metadataBody: body }).task;
    const detail = result.lists[1];
    assert.equal(result.status, "metadata_only");
    assert.equal(result.schema_check, "no_go");
    assert.equal(detail.columns.some(entry => entry.name === wrongCase), false);
    assert.deepEqual(detail.schema_issues, [{ name, code: "required_column_missing", severity: "no_go" }]);
  }
});

test("Title falso, indeterminado y ausente son hallazgos de esquema con HTTP 200", async () => {
  for (const [title, state, decision] of [
    [{ name: "Title", type: "text", indexed: false }, "not_indexed", "no_go"],
    [{ name: "Title", type: "text", indexed: null }, "index_unconfirmed", "indeterminate"],
    [{ name: "Title", type: "text" }, "index_unconfirmed", "indeterminate"],
    [{ name: "title", type: "text", indexed: true }, "column_missing", "no_go"],
  ]) {
    const body = structuredClone(completeMetadata);
    body.lists[1].columns[0] = title;
    body.lists[1].title_indexed = true;
    const result = await run({ metadataBody: body }).task;
    assert.equal(result.status, "metadata_only");
    assert.equal(result.schema_check, decision);
    assert.equal(result.lists[1].title_index_state, state);
    assert.equal(result.lists[1].title_indexed, title.name === "Title" ? title.indexed ?? null : null);
  }
});

test("los campos opcionales omitidos se conservan como evidencia indeterminada", async () => {
  const body = structuredClone(completeMetadata);
  delete body.site;
  delete body.lists[1].columns[0].type;
  body.lists[1].columns.push({ name: privateValue });
  body.lists[1].missing.push(privateValue);
  body.lists[1].diagnostics.push({ code: privateValue, name: privateValue });
  const result = await run({ metadataBody: body }).task;
  assert.equal(result.status, "metadata_only");
  assert.equal(result.schema_check, "indeterminate");
  assert.equal(result.site, null);
  assert.deepEqual(result.lists[1].columns[0], { name: "Title", type: null, indexed: true });
  assertNoPrivateValues(result);
});

test("un tipo incompatible se informa como esquema, incluso con ambos índices presentes", async () => {
  const body = structuredClone(completeMetadata);
  body.lists[1].columns.find(entry => entry.name === "cantidad").type = "text";
  const result = await run({ metadataBody: body }).task;
  assert.equal(result.status, "metadata_only");
  assert.equal(result.schema_check, "no_go");
  assert.deepEqual(result.lists[1].schema_issues, [{ name: "cantidad", code: "incompatible_type", severity: "no_go" }]);
});

test("la ausencia de Macho_confirmado bloquea el esquema sin fabricar una columna numérica", async () => {
  const body = structuredClone(observedSchemaFixture);
  body.lists[1].columns = body.lists[1].columns.filter(entry => entry.name !== "Macho_confirmado");
  const result = await run({ metadataBody: body }).task;
  assert.equal(result.status, "metadata_only");
  assert.equal(result.schema_check, "no_go");
  const detail = result.lists[1];
  assert.equal(detail.columns.some(entry => entry.name === "Macho_confirmado"), false);
  assert.ok(detail.schema_issues.some(issue =>
    issue.name === "Macho_confirmado" && issue.code === "required_column_missing"));
});

test("los errores de estructura informan una ubicación acotada y conservan las métricas", async () => {
  const cases = [
    [list => { list.columns = {}; }, "invalid_columns"],
    [list => { list.columns[0].indexed = "true"; }, "invalid_column_index"],
    [list => { list.columns.push(list.columns[0]); }, "duplicate_column_name"],
    [list => { list.missing = [123]; }, "invalid_missing"],
    [list => { list.diagnostics = [{ code: privateValue }]; }, "invalid_diagnostics"],
  ];
  for (const [mutate, reason] of cases) {
    const body = structuredClone(completeMetadata);
    mutate(body.lists[1]);
    const result = await run({ metadataBody: body }).task;
    assert.equal(result.status, "metadata_format_error");
    assert.equal(result.reason, reason);
    assert.equal(result.list, "TBR_CLIENTES_DETALLE");
    assert.deepEqual(result.requests, { graph_gets: 5, microsoft_token_posts: 1 });
    assert.equal(result.schema_check, undefined);
    assertNoPrivateValues(result);
  }
  const invalidJson = await run({ rawMetadata: privateValue }).task;
  assert.equal(invalidJson.reason, "invalid_json");
  assertNoPrivateValues(invalidJson);
});

test("una discrepancia de sitio o de presupuesto no acredita el esquema", async () => {
  const wrongSite = await run({ metadataBody: { ...completeMetadata, site: { name: privateValue } } }).task;
  assert.equal(wrongSite.status, "metadata_scope_mismatch");
  assertNoPrivateValues(wrongSite);
  const overBudget = await run({ metadataBody: {
    ...completeMetadata, requests: { graph_gets: 13, microsoft_token_posts: 1 },
  } }).task;
  assert.equal(overBudget.status, "metadata_budget_unconfirmed");
  assert.equal(overBudget.schema_check, undefined);
});

test("la contraseña no aparece en la salida del terminal ni se recorta", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  input.isTTY = output.isTTY = true;
  input.setRawMode = () => input;
  let text = "";
  output.on("data", chunk => { text += chunk.toString(); });
  const credentials = readCredentials(new AbortController().signal, input, output);
  input.write(email + "\r");
  await setImmediate();
  assert.match(text, /Contraseña \(oculta\)/);
  const typedPassword = " " + password + " ";
  input.write(typedPassword + "\r");
  assert.deepEqual(await credentials, { email, password: typedPassword });
  assert.doesNotMatch(text, /mock-password/);
});

test("Ctrl+C y el cierre de la entrada cancelan el aviso interactivo", async () => {
  for (const cancel of [input => input.write("\x03"), input => input.end()]) {
    const input = new PassThrough();
    const output = new PassThrough();
    input.isTTY = output.isTTY = true;
    input.setRawMode = () => input;
    const credentials = readCredentials(new AbortController().signal, input, output);
    const cancelled = assert.rejects(credentials, { name: "AbortError" });
    cancel(input);
    await cancelled;
  }
});
