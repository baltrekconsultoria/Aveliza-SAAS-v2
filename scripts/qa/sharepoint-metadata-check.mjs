import { createClient } from "@supabase/supabase-js";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { Writable } from "node:stream";
import { pathToFileURL } from "node:url";

const project = "https://tvwjtuotawpamkgtiote.supabase.co";
const functionPath = "/functions/v1/warehouse-t2-sharepoint-metadata-qa";
const listNames = ["TBR_CLIENTES", "TBR_CLIENTES_DETALLE"];
const quantityFields = ["cantidad", "cantidadhembra", "cantidadmacho", "Cantidad_confirmada", "Hembra_Confirmado", "Macho_confirmado"];
const fieldNames = new Set([
  "Title", "cliente", "vendedor", "zona", "tipo", "Estado_venta", "fecha_registro_pedido",
  "Fecha_Entrega", "FechaEntrega", "Producto0", "Ave", "Proveedor", "unidades",
  ...quantityFields,
]);
const fieldTypes = new Set([
  "text", "number", "dateTime", "choice", "boolean", "currency", "lookup", "personOrGroup",
  "calculated", "hyperlinkOrPicture", "geolocation", "term", "thumbnail", "contentApprovalStatus",
  "location", "rating", "color", "unknown",
]);
const diagnosticCodes = new Set([
  "internal_name_mismatch", "expected_field_missing", "unexpected_type", "date_facet_unconfirmed",
]);
const functionErrors = new Set([
  "invalid_request", "configuration_error", "upstream_unauthorized", "upstream_forbidden",
  "rate_limited", "upstream_error", "invalid_metadata", "request_budget_exceeded",
  "site_out_of_scope", "list_out_of_scope", "invalid_continuation", "unexpected",
]);
const functionHttpErrors = { 401: "unauthorized", 403: "forbidden", 504: "timeout" };
const userIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const metadataBudget = { graph_gets: 12, microsoft_token_posts: 1, function_timeout_ms: 60_000 };
const sharePointChoiceEvidence = {
  site: "AVELIZA_APPS",
  list: "TBR_CLIENTES_DETALLE",
  listId: "35088a16-5626-4254-b71e-39babfbf7281",
  fields: ["Producto0", "Ave"],
};
const readerFields = {
  TBR_CLIENTES: { text: ["Title", "cliente", "Estado_venta"], number: [] },
  TBR_CLIENTES_DETALLE: {
    text: ["Title", "cliente", "Producto0", "Ave", "Proveedor", "unidades"],
    number: quantityFields,
  },
};

export async function readCredentials(signal, input = stdin, output = stdout) {
  if (!input.isTTY || !output.isTTY) throw new Error("interactive_terminal_required");
  let muted = false;
  const terminalOutput = new Writable({
    write(chunk, encoding, callback) {
      if (muted) callback();
      else output.write(chunk, encoding, callback);
    },
  });
  terminalOutput.columns = output.columns;
  terminalOutput.on("error", () => {});
  const terminal = createInterface({ input, output: terminalOutput, terminal: true, historySize: 0 });
  const prompt = new AbortController();
  terminal.on("SIGINT", () => prompt.abort());
  terminal.once("close", () => prompt.abort());
  const promptSignal = AbortSignal.any([signal, prompt.signal]);
  try {
    const email = (await terminal.question("Correo: ", { signal: promptSignal })).trim();
    output.write("Contraseña (oculta): ");
    muted = true;
    const password = await terminal.question("", { signal: promptSignal });
    return { email, password };
  } finally {
    terminal.close();
    if (muted) output.write("\n");
  }
}

function boundedCount(value, max) {
  return Number.isInteger(value) && value >= 0 && value <= max ? value : null;
}

function requestCounts(body) {
  return {
    graph_gets: boundedCount(body?.requests?.graph_gets, metadataBudget.graph_gets),
    microsoft_token_posts: boundedCount(body?.requests?.microsoft_token_posts, metadataBudget.microsoft_token_posts),
  };
}

function isExpectedField(value) {
  return fieldNames.has(value) || value === "delivery_date_unresolved";
}

function formatError(reason, location = {}) {
  return { status: "metadata_format_error", reason, ...location };
}

function assessList(name, columns, singleChoiceFields) {
  const byName = new Map(columns.map(column => [column.name, column]));
  const title = byName.get("Title");
  const titleIndexed = title?.indexed ?? null;
  const titleIndexState = !title ? "column_missing" : titleIndexed === null ? "index_unconfirmed"
    : titleIndexed ? "indexed" : "not_indexed";
  const issues = [];
  const choiceEvidence = [];
  for (const [expectedType, names] of Object.entries(readerFields[name])) {
    for (const field of names) {
      const column = byName.get(field);
      if (!column) issues.push({ name: field, code: "required_column_missing", severity: "no_go" });
      else if (column.type === null || column.type === "unknown") {
        issues.push({ name: field, code: "type_unconfirmed", severity: "indeterminate" });
      } else if (column.type === "choice" && expectedType === "text" && field !== "Title") {
        if (singleChoiceFields.includes(field)) {
          choiceEvidence.push({
            name: field, source: "operator_sharepoint_column_configuration",
            presentation: "drop_down_menu", multiple_selections: false,
          });
        } else {
          issues.push({ name: field, code: "choice_cardinality_unconfirmed", severity: "indeterminate" });
        }
      } else if (column.type !== expectedType) {
        issues.push({ name: field, code: "incompatible_type", severity: "no_go" });
      }
    }
  }
  if (title && titleIndexed !== true) {
    issues.push({ name: "Title", code: titleIndexState, severity: titleIndexed === null ? "indeterminate" : "no_go" });
  }
  return {
    title_indexed: titleIndexed, title_index_state: titleIndexState,
    schema_issues: issues, choice_cardinality_evidence: choiceEvidence,
  };
}

function safeMetadata(body, requests) {
  if (body?.ok !== true || body.status !== "metadata_only") return formatError("invalid_envelope");
  if (typeof body.metadata_complete !== "boolean") return formatError("invalid_metadata_complete");
  if (typeof body.contract_verified !== "boolean") return formatError("invalid_contract_verified");
  if (!body.metadata_complete) return { status: "metadata_incomplete" };
  if (requests.graph_gets === null || requests.graph_gets < 5 || requests.microsoft_token_posts !== 1) {
    return { status: "metadata_budget_unconfirmed" };
  }
  if (body.site != null && typeof body.site.name !== "string") return formatError("invalid_site");
  if (body.site && body.site.name !== "AVELIZA_APPS") return { status: "metadata_scope_mismatch", reason: "unexpected_site" };
  if (!Array.isArray(body.lists)) return formatError("invalid_lists");
  if (body.lists.length !== listNames.length || listNames.some(name =>
    body.lists.filter(list => list?.name === name).length !== 1)) return formatError("invalid_list_names");

  const lists = [];
  for (const name of listNames) {
    const list = body.lists.find(entry => entry.name === name);
    const location = { list: name };
    if (!Array.isArray(list.columns)) return formatError("invalid_columns", location);
    if (!Array.isArray(list.missing) || list.missing.some(field => typeof field !== "string")) {
      return formatError("invalid_missing", location);
    }
    if (!Array.isArray(list.diagnostics) || list.diagnostics.some(entry =>
      typeof entry?.code !== "string" || typeof entry.name !== "string")) {
      return formatError("invalid_diagnostics", location);
    }

    const columns = [];
    const seen = new Set();
    for (const column of list.columns) {
      if (typeof column?.name !== "string" || !column.name) return formatError("invalid_column_name", location);
      if (!fieldNames.has(column.name)) continue;
      const fieldLocation = { ...location, column: column.name };
      if (seen.has(column.name)) return formatError("duplicate_column_name", fieldLocation);
      if (column.type != null && typeof column.type !== "string") return formatError("invalid_column_type", fieldLocation);
      if (column.indexed != null && typeof column.indexed !== "boolean") return formatError("invalid_column_index", fieldLocation);
      seen.add(column.name);
      columns.push({
        name: column.name, type: fieldTypes.has(column.type) ? column.type : null, indexed: column.indexed ?? null,
      });
    }
    // The inventory supplies the type. The operator's configuration evidence supplies cardinality only for this list.
    const evidence = sharePointChoiceEvidence;
    const singleChoiceFields = body.site?.name === evidence.site && name === evidence.list && list.id === evidence.listId
      ? evidence.fields : [];
    lists.push({
      name,
      ...assessList(name, columns, singleChoiceFields),
      columns,
      missing: list.missing.filter(isExpectedField),
      diagnostics: list.diagnostics.filter(entry => diagnosticCodes.has(entry.code) && isExpectedField(entry.name))
        .map(({ code, name }) => ({ code, name })),
    });
  }
  const issues = lists.flatMap(list => list.schema_issues);
  const site = body.site?.name ?? null;
  const schemaCheck = issues.some(issue => issue.severity === "no_go") ? "no_go"
    : !site || issues.length ? "indeterminate" : "go";
  return {
    status: "metadata_only", site, metadata_complete: true, contract_verified: body.contract_verified,
    schema_check: schemaCheck, lists,
  };
}

export async function checkSharePointMetadata({
  env = process.env, prompt = readCredentials, fetchImpl = fetch, signal = new AbortController().signal,
} = {}) {
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (![project, project + "/"].includes(env.VITE_SUPABASE_URL) ||
    typeof key !== "string" || !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key)) {
    return { phase: "configuration", status: "invalid_public_configuration" };
  }

  let phase = "input";
  let httpStatus = null;
  let client;
  let signedIn = false;
  let sessionClose = "not_applicable";
  let report;
  const send = (url, init, timeout, cancel = true) => {
    const deadline = AbortSignal.timeout(timeout);
    const requestSignal = cancel ? AbortSignal.any([deadline, signal]) : deadline;
    return fetchImpl(url, { ...init, redirect: "error", cache: "no-store", signal: requestSignal });
  };

  try {
    const credentials = await prompt(signal);
    signal.throwIfAborted();
    if (!credentials.email || !credentials.password) throw new Error("missing_input");
    phase = "authentication";
    client = createClient(project, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, debug: false },
      global: {
        fetch: (input, init) => {
          const url = new URL(input);
          const login = url.href === project + "/auth/v1/token?grant_type=password";
          const logout = url.href === project + "/auth/v1/logout?scope=local";
          if (init?.method !== "POST" || (!login && !logout)) throw new Error("auth_route_not_allowed");
          return send(url, init, 10_000, !logout);
        },
      },
    });
    const login = client.auth.signInWithPassword({ email: credentials.email, password: credentials.password });
    credentials.password = "";
    const { data, error } = await login;
    const { session, user } = data;
    signedIn = Boolean(session);
    signal.throwIfAborted();
    if (error || !session || !user || !userIdPattern.test(user.id) || session.user?.id !== user.id ||
      user.is_anonymous === true || typeof session.access_token !== "string" || !session.access_token) {
      report = { phase, status: "authentication_failed", http_status: error?.status || null };
    } else {
      const headers = { Authorization: "Bearer " + session.access_token, apikey: key };
      phase = "profile";
      const profileUrl = new URL("/rest/v1/profiles", project);
      profileUrl.search = new URLSearchParams({ select: "id,role,is_active", id: "eq." + user.id, limit: "1" }).toString();
      const profileResponse = await send(profileUrl, { method: "GET", headers }, 10_000);
      httpStatus = profileResponse.status;
      const profiles = profileResponse.ok ? await profileResponse.json() : null;
      signal.throwIfAborted();
      if (!profileResponse.ok) report = { phase, status: "profile_unavailable", http_status: httpStatus };
      else if (!Array.isArray(profiles) || profiles.length !== 1 || profiles[0]?.id !== user.id ||
        profiles[0].role !== "administrator" || profiles[0].is_active !== true) {
        report = { phase, status: "active_administrator_required", http_status: httpStatus };
      } else if (!(session.expires_at * 1000 > Date.now())) {
        report = { phase: "authentication", status: "session_expired", http_status: null };
      } else {
        phase = "metadata";
        httpStatus = null;
        const response = await send(new URL(functionPath, project), { method: "GET", headers }, 70_000);
        httpStatus = response.status;
        let validJson = true;
        const body = await response.json().catch(error => {
          if (error?.name === "AbortError" || error?.name === "TimeoutError") throw error;
          validJson = false;
          return null;
        });
        signal.throwIfAborted();
        const requests = requestCounts(body);
        const functionError = functionErrors.has(body?.status) ? body.status : "function_error";
        let outcome;
        if (httpStatus === 200) outcome = validJson ? safeMetadata(body, requests) : formatError("invalid_json");
        else if (response.ok) outcome = formatError("unexpected_success_status");
        else outcome = { status: functionHttpErrors[httpStatus] ?? functionError };
        report = { phase, http_status: httpStatus, requests, budget: metadataBudget, ...outcome };
      }
    }
  } catch (error) {
    const cancelled = signal.aborted || error?.name === "AbortError";
    const status = cancelled ? "cancelled" : error?.name === "TimeoutError" ? "timeout"
      : phase === "input" ? "input_unavailable" : "request_failed";
    report = { phase, status, http_status: httpStatus };
    if (phase === "metadata") {
      report.requests = requestCounts(null);
      report.budget = metadataBudget;
    }
  } finally {
    if (signedIn) {
      sessionClose = "unconfirmed";
      try {
        const { error } = await client.auth.signOut({ scope: "local" });
        if (!error) sessionClose = "signed_out";
      } catch {
        // The process still discards the memory-only session.
      }
    }
  }
  return { ...report, session_close: sessionClose };
}

async function main() {
  if (process.argv.length !== 2 || !stdin.isTTY || !stdout.isTTY) {
    console.log(JSON.stringify({ phase: "input", status: "interactive_terminal_without_arguments_required" }));
    process.exitCode = 1;
    return;
  }
  const controller = new AbortController();
  const cancel = () => controller.abort();
  process.on("SIGINT", cancel);
  try {
    const report = await checkSharePointMetadata({ signal: controller.signal });
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.status === "metadata_only" && report.session_close === "signed_out" ? 0 : 1;
  } finally {
    process.off("SIGINT", cancel);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await main().catch(() => {
    console.log(JSON.stringify({ phase: "process", status: "unexpected_error" }));
    process.exitCode = 1;
  });
}
