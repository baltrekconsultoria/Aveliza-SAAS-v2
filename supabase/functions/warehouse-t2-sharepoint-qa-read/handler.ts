import {
  toWarehouseT2RawHeader, toWarehouseT2RawLine,
  type WarehouseT2GraphListItem,
} from "../../../src/features/warehouseT2/warehouseT2SalesRecordAdapter.ts";
import { mapWarehouseT2SalesOrders } from "../../../src/features/warehouseT2/warehouseT2SalesOrderMapping.ts";
import type { QaDiagnostic, QaSalesOrder, QaSnapshot } from "../../../src/qaSharePoint/snapshot.ts";
import {
  classifyMicrosoftHttpStatus,
  classifyMicrosoftRequestFailure,
  WAREHOUSE_T2_GRAPH_ORIGIN,
  WAREHOUSE_T2_GRAPH_REQUEST_TIMEOUT_MS,
} from "../_shared/warehouseT2SharePointSpike.ts";

const MAX_DETAIL_CANDIDATES = 20;
const MAX_PILOT_LINES = 5;
const MAX_TITLE_CANDIDATES = 2;
const MAX_GRAPH_GETS = 6 + MAX_PILOT_LINES;
const TOTAL_BUDGET_MS = 18_000;
const HEADER_FIELDS = "Title,cliente,Estado_venta";
const DETAIL_FIELDS = "Title,cliente,Producto0,Ave,Proveedor,unidades,cantidad,cantidadhembra,cantidadmacho,Cantidad_confirmada,Hembra_Confirmado,Macho_confirmado";
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const ITEM_ID = /^[1-9]\d{0,9}$/;
const ODATA_ITEM_KEYS = ["@odata.context", "@odata.etag", "eTag", "id"];
const PROJECTED_ITEM_KEYS = [...ODATA_ITEM_KEYS, "fields", "fields@odata.context", "fields@odata.navigationLink"];
const STRING_ANNOTATIONS = new Set([
  "@odata.context", "@odata.etag", "@odata.nextLink", "eTag", "fields@odata.context", "fields@odata.navigationLink",
]);

type Env = (name: string) => string | undefined;
type JsonRecord = Record<string, unknown>;
type List = { id: string; titleColumnId: string };
type GraphItem = Required<WarehouseT2GraphListItem> & { id: string };
function invalidOriginFields(item: WarehouseT2GraphListItem, fields: readonly string[]) {
  return fields.length ? Object.fromEntries(fields.map(field => [field, JSON.stringify(item.fields?.[field])])) : undefined;
}

type ReadOrder = { order: QaSalesOrder; diagnostics: QaDiagnostic[]; partial: boolean };

class QaReadError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

class GraphNotFound extends QaReadError {
  constructor() {
    super(502, "incomplete_data");
  }
}

function asRecord(value: unknown): JsonRecord | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : null;
}

async function readJson(response: Response, errorCode: string): Promise<JsonRecord> {
  const parsed = await response.json().catch((error: unknown) => {
    if (error instanceof Error && /^(AbortError|TimeoutError)$/.test(error.name)) throw error;
    throw new QaReadError(502, errorCode);
  });
  const record = asRecord(parsed);
  if (!record) throw new QaReadError(502, errorCode);
  return record;
}

function requireValue(env: Env, name: string, pattern?: RegExp): string {
  const value = env(name)?.trim();
  if (!value || (pattern && !pattern.test(value))) throw new QaReadError(503, "configuration_error");
  return value;
}

function listValues(value: string): string[] {
  return value.split(",").map((entry) => entry.trim());
}

function makeList(env: Env, prefix: "HEADER" | "DETAIL"): List {
  return {
    id: requireValue(env, "WAREHOUSE_T2_QA_" + prefix + "_LIST_ID", UUID),
    titleColumnId: requireValue(env, "WAREHOUSE_T2_QA_" + prefix + "_TITLE_COLUMN_ID", UUID),
  };
}

function validItem(value: unknown): value is GraphItem {
  const item = asRecord(value);
  return !!item && typeof item.id === "string" && ITEM_ID.test(item.id) && asRecord(item.fields) !== null;
}

function requireProjection(value: JsonRecord, allowed: readonly string[]) {
  if (Object.entries(value).some(([key, entry]) =>
    !allowed.includes(key) || (STRING_ANNOTATIONS.has(key) && typeof entry !== "string"))) {
    throw new QaReadError(502, "graph_projection_violation");
  }
}

function projectedItem(value: unknown, fields: string): GraphItem {
  if (!validItem(value)) throw new QaReadError(502, "incomplete_data");
  requireProjection(value, PROJECTED_ITEM_KEYS);
  requireProjection(value.fields, [...ODATA_ITEM_KEYS, ...fields.split(",")]);
  if (value.fields.id !== undefined && value.fields.id !== value.id) throw new QaReadError(502, "incomplete_data");
  return value;
}

function itemProjection(fields: string) {
  return { $select: "id", $expand: "fields(select=" + fields + ")" };
}

export function createQaReadHandler(env: Env, requestFetch: typeof fetch = fetch) {
  return async (request: Request): Promise<Response> => {
    const allowedOrigin = env("WAREHOUSE_T2_QA_ALLOWED_ORIGIN")?.trim();
    const origin = request.headers.get("Origin");
    const headers = new Headers({ "Cache-Control": "no-store", Vary: "Origin" });
    if (origin && origin === allowedOrigin && /^https?:\/\/[^/?#]+$/i.test(origin) && origin !== "null") {
      headers.set("Access-Control-Allow-Origin", origin);
      headers.set("Access-Control-Allow-Headers", "authorization, apikey");
      headers.set("Access-Control-Allow-Methods", "GET, OPTIONS");
    }
    const reply = (status: number, body: JsonRecord) => new Response(JSON.stringify(body), {
      status, headers: { ...Object.fromEntries(headers), "Content-Type": "application/json" },
    });

    if (origin && !headers.has("Access-Control-Allow-Origin")) return reply(403, { code: "origin_forbidden" });
    if (request.method === "OPTIONS" && origin) return new Response(null, { status: 204, headers });
    if (request.method !== "GET") {
      headers.set("Allow", "GET, OPTIONS");
      return reply(405, { code: "method_not_allowed" });
    }
    const authorization = request.headers.get("Authorization");
    if (!authorization || !/^Bearer [^\s]+$/.test(authorization)) return reply(401, { code: "unauthorized" });
    if (!origin) return reply(403, { code: "origin_forbidden" });

    const deadline = performance.now() + TOTAL_BUDGET_MS;
    const budgetedFetch = (url: string | URL, init: RequestInit) => {
      const ms = Math.floor(Math.min(WAREHOUSE_T2_GRAPH_REQUEST_TIMEOUT_MS, deadline - performance.now()));
      if (ms <= 0) throw new DOMException("Read timeout.", "TimeoutError");
      return requestFetch(url, {
        ...init, redirect: "error", cache: "no-store",
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(ms)]),
      });
    };

    try {
      const supabase = requireValue(env, "SUPABASE_URL").replace(/\/+$/, "");
      const apikey = requireValue(env, "SUPABASE_ANON_KEY");
      const authHeaders = { Authorization: authorization, apikey };
      // Supabase Auth verifies the user token remotely, including JWT integrity, expiry and project.
      const authResponse = await budgetedFetch(supabase + "/auth/v1/user", { method: "GET", headers: authHeaders });
      if ([400, 401, 403].includes(authResponse.status)) throw new QaReadError(401, "unauthorized");
      if (!authResponse.ok) throw new QaReadError(503, "authorization_unavailable");
      const user = await readJson(authResponse, "authorization_unavailable");
      if (typeof user.id !== "string" || !UUID.test(user.id) || user.role !== "authenticated" || user.is_anonymous === true) {
        throw new QaReadError(401, "unauthorized");
      }

      const users = listValues(requireValue(env, "WAREHOUSE_T2_QA_ALLOWED_USER_IDS"));
      if (!users.every((id) => UUID.test(id))) throw new QaReadError(503, "configuration_error");
      if (!users.includes(user.id)) throw new QaReadError(403, "forbidden");
      const profileUrl = new URL(supabase + "/rest/v1/profiles");
      profileUrl.search = new URLSearchParams({ select: "role,is_active", id: "eq." + user.id, limit: "1" }).toString();
      const profileResponse = await budgetedFetch(profileUrl, { method: "GET", headers: authHeaders });
      if (profileResponse.status === 401) throw new QaReadError(401, "unauthorized");
      if (profileResponse.status === 403) throw new QaReadError(403, "forbidden");
      if (!profileResponse.ok) throw new QaReadError(503, "authorization_unavailable");
      const profiles = await profileResponse.json();
      if (!Array.isArray(profiles)) throw new QaReadError(502, "authorization_unavailable");
      if (profiles.length !== 1 || profiles[0]?.role !== "administrator" || profiles[0]?.is_active !== true) {
        throw new QaReadError(403, "forbidden");
      }
      if (new URL(request.url).search) throw new QaReadError(400, "invalid_input");

      const headerId = requireValue(env, "WAREHOUSE_T2_QA_HEADER_ITEM_IDS", ITEM_ID);
      const header = makeList(env, "HEADER");
      const detail = makeList(env, "DETAIL");
      if (header.id === detail.id) throw new QaReadError(503, "configuration_error");
      const siteId = requireValue(env, "WAREHOUSE_T2_QA_MS_SITE_ID");
      const tenant = requireValue(env, "WAREHOUSE_T2_QA_MS_TENANT_ID", UUID);
      const client = requireValue(env, "WAREHOUSE_T2_QA_MS_CLIENT_ID", UUID);
      const secret = requireValue(env, "WAREHOUSE_T2_QA_MS_CLIENT_SECRET");
      const tokenResponse = await budgetedFetch("https://login.microsoftonline.com/" + tenant + "/oauth2/v2.0/token", {
        method: "POST", // OAuth only. Every Microsoft Graph operation below is GET.
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "client_credentials", scope: WAREHOUSE_T2_GRAPH_ORIGIN + "/.default",
          client_id: client, client_secret: secret,
        }),
      });
      if (!tokenResponse.ok) {
        throw new QaReadError(503, tokenResponse.status === 400 ? "microsoft_unauthorized" : classifyMicrosoftHttpStatus(tokenResponse.status));
      }
      const token = (await readJson(tokenResponse, "microsoft_unauthorized")).access_token;
      if (typeof token !== "string" || !token || /\s/.test(token)) throw new QaReadError(502, "microsoft_unauthorized");

      let graphGets = 0;
      const graph = async (list: List, resource: string, parameters: Record<string, string>) => {
        if (++graphGets > MAX_GRAPH_GETS) throw new QaReadError(502, "graph_request_budget_exceeded");
        const url = new URL("/v1.0/sites/" + encodeURIComponent(siteId) + "/lists/" + list.id + resource, WAREHOUSE_T2_GRAPH_ORIGIN);
        url.search = new URLSearchParams(parameters).toString();
        const response = await budgetedFetch(url, { method: "GET", headers: { Authorization: "Bearer " + token } });
        if (!response.ok) {
          if (response.status === 404) throw new GraphNotFound();
          if (response.status === 400) throw new QaReadError(502, "incomplete_data");
          throw new QaReadError(503, classifyMicrosoftHttpStatus(response.status));
        }
        return readJson(response, "incomplete_data");
      };

      for (const list of [header, detail]) {
        const column = await graph(list, "/columns/" + list.titleColumnId, { $select: "name,indexed" });
        if (column.name !== "Title" || column.indexed !== true) throw new QaReadError(503, "title_index_unverified");
      }

      const queryTitle = async (list: List, title: string, cap: number) => {
        const result = await graph(list, "/items", {
          ...itemProjection("Title"),
          $filter: "fields/Title eq '" + title.replaceAll("'", "''") + "'",
          $top: String(cap),
        });
        requireProjection(result, ["@odata.context", "@odata.nextLink", "value"]);
        const values = result.value;
        const continuation = result["@odata.nextLink"];
        if (!Array.isArray(values) ||
          (continuation !== undefined && (typeof continuation !== "string" || continuation.length === 0))) {
          throw new QaReadError(502, "incomplete_data");
        }
        if (values.length > cap) throw new QaReadError(502, "graph_candidate_limit_exceeded");
        const candidates = values.map(value => projectedItem(value, "Title"));
        if (new Set(candidates.map(item => item.id)).size !== candidates.length ||
          candidates.some(item => item.fields.Title != null && typeof item.fields.Title !== "string")) {
          throw new QaReadError(502, "incomplete_data");
        }
        const exact = candidates.filter((item) => item.fields.Title === title);
        return { exact, unmatched: values.length - exact.length, partial: continuation !== undefined };
      };

      const getItem = async (list: List, id: string, fields: string) => {
        const item = projectedItem(await graph(list, "/items/" + id, itemProjection(fields)), fields);
        if (item.id !== id) throw new QaReadError(502, "incomplete_data");
        return item;
      };

      const readOrder = async (id: string): Promise<ReadOrder> => {
        const item = await getItem(header, id, HEADER_FIELDS);
        const status = item.fields.Estado_venta ?? null;
        const adaptedHeader = toWarehouseT2RawHeader(item);
        if (!adaptedHeader.raw) throw new QaReadError(502, "incomplete_data");
        const fields = adaptedHeader.issues.map(issue => issue.field);
        if (status !== null && typeof status !== "string") fields.push("Estado_venta");
        const rawHeader = adaptedHeader.raw;
        const order: QaSalesOrder = {
          ...rawHeader, salesStatus: typeof status === "string" ? status : null,
          invalidFields: invalidOriginFields(item, fields), lines: [],
        };
        const diagnostics: QaDiagnostic[] = fields.map(field => ({
          code: "invalid_header_field", headerId: id, message: "Campo de cabecera inválido: " + field,
        }));
        const title = rawHeader.displayLabel;
        if (title === null || title.trim().length === 0) {
          return { order, partial: true, diagnostics: [...diagnostics, { code: "blank_header_title", headerId: id, message: "Sin asociación acreditada. Title vacío o inválido." }] };
        }

        // Check competing headers across all statuses, both before reading lines and before returning them.
        const checkHeader = async (): Promise<QaDiagnostic | null> => {
          const result = await queryTitle(header, title, MAX_TITLE_CANDIDATES);
          if (result.exact.length > 1) {
            return { code: "duplicate_header_title", headerId: id, message: "Sin asociación acreditada. Más de una cabecera tiene el mismo Title." };
          }
          if (result.partial || result.exact[0]?.id !== id) {
            return { code: "unverified_header_title", headerId: id, message: "Sin asociación acreditada. La búsqueda acotada no pudo verificar una cabecera única." };
          }
          return null;
        };
        const initialIssue = await checkHeader();
        if (initialIssue) return { order, partial: true, diagnostics: [...diagnostics, initialIssue] };

        const candidates = await queryTitle(detail, title, MAX_DETAIL_CANDIDATES);
        const selected = candidates.exact.slice(0, MAX_PILOT_LINES);
        const verifiedLines: GraphItem[] = [];
        let changed = 0;
        let missing = 0;
        for (const candidate of selected) {
          try {
            const line = await getItem(detail, candidate.id, DETAIL_FIELDS);
            if (line.fields.Title === title) verifiedLines.push(line);
            else changed++;
          } catch (error) {
            if (!(error instanceof GraphNotFound)) throw error;
            missing++;
          }
        }

        if (candidates.unmatched) {
          diagnostics.push({ code: "unaccredited_detail_association", headerId: id,
            message: `Sin asociación acreditada. Graph devolvió ${candidates.unmatched} candidatos con Title distinto del literal autorizado.` });
        }
        if (candidates.partial) {
          diagnostics.push({ code: "partial_detail_page", headerId: id,
            message: "Graph devolvió una continuación. Solo se examina la primera página de candidatos." });
        }
        const truncated = candidates.exact.length > selected.length;
        if (truncated) {
          diagnostics.push({ code: "pilot_detail_limit", headerId: id,
            message: `Lectura parcial. El piloto permite leer hasta ${MAX_PILOT_LINES} líneas acreditadas.` });
        }
        if (changed) {
          diagnostics.push({ code: "detail_title_changed", headerId: id,
            message: `Se omitieron ${changed} líneas cuyo Title no conservó la asociación literal en la lectura por ID.` });
        }
        if (missing) {
          diagnostics.push({ code: "detail_disappeared", headerId: id,
            message: `Se omitieron ${missing} líneas que Graph ya no encontraba en la lectura por ID.` });
        }
        if (verifiedLines.length) {
          const finalIssue = await checkHeader();
          if (finalIssue) return { order, partial: true, diagnostics: [...diagnostics, finalIssue] };
        }

        const detailDiagnostics: QaDiagnostic[] = [];
        const lines = verifiedLines.map(item => {
          const adapted = toWarehouseT2RawLine(item);
          if (!adapted.raw) throw new QaReadError(502, "incomplete_data");
          detailDiagnostics.push(...adapted.issues.map(issue => ({
            code: issue.code, headerId: id, detailExternalId: item.id,
            message: "Campo de detalle inválido: " + issue.field,
          })));
          return { ...adapted.raw, invalidFields: invalidOriginFields(item, adapted.issues.map(issue => issue.field)) };
        });
        const mapped = mapWarehouseT2SalesOrders([rawHeader], lines);
        const lineIds = new Set(mapped.orders[0].lines.map((line) => line.externalLineId));
        return {
          order: { ...order, lines: lines.filter((line) => lineIds.has(line.externalLineId)) },
          partial: candidates.partial || candidates.unmatched > 0 || truncated || changed > 0 || missing > 0,
          diagnostics: [...detailDiagnostics, ...mapped.issues.map(issue => ({ ...issue, headerId: id })), ...diagnostics],
        };
      };

      const { order, partial, diagnostics } = await readOrder(headerId);
      if (performance.now() >= deadline) throw new DOMException("Read timeout.", "TimeoutError");
      const snapshot: QaSnapshot = {
        source: "sharepoint",
        queriedAt: new Date().toISOString(),
        coverage: partial ? "partial" : "complete",
        orders: [order],
        diagnostics,
      };
      return reply(200, { snapshot });
    } catch (error) {
      // Neither upstream bodies nor business values are returned or logged on failure.
      if (error instanceof QaReadError) return reply(error.status, { code: error.code });
      const code = classifyMicrosoftRequestFailure(error);
      return reply(code === "timeout" ? 504 : 503, { code });
    }
  };
}
