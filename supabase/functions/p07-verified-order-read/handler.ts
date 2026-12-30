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
const MAX_SITE_DATE_PAGES = 20;
const SITE_PAGE_RESERVE_MS = 4_000;
const MAX_PILOT_LINES = 20;
const MAX_TITLE_CANDIDATES = 2;
const MAX_GRAPH_GETS = 10 + MAX_PILOT_LINES;
const TOTAL_BUDGET_MS = 18_000;
const HEADER_FIELDS = "Title,cliente,Estado_venta,FechaEntrega,zona";
// Maestro de clientes (solo lectura): unicamente se consulta el telefono del cliente de un pedido ya autorizado.
const CLIENT_MASTER_LIST: List = { id: "a2f5db8b-4c58-493e-bdda-03522a22e038", titleColumnId: "" };
const PHONE = /^[0-9+()\s-]{6,20}$/;
const DETAIL_FIELDS = "Title,cliente,Producto0,Ave,Proveedor,unidades,cantidad,cantidadhembra,cantidadmacho,Cantidad_confirmada,Hembra_Confirmado,Macho_confirmado";
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const ITEM_ID = /^[1-9]\d{0,9}$/;
const ODATA_ITEM_KEYS = ["@odata.context", "@odata.etag", "eTag", "id"];
const PROJECTED_ITEM_KEYS = [...ODATA_ITEM_KEYS, "fields", "fields@odata.context", "fields@odata.navigationLink", "createdDateTime", "lastModifiedDateTime", "webUrl", "createdBy", "lastModifiedBy", "parentReference", "contentType"];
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

type Delivery = { delivery_date: string | null; delivery_date_status: "available" | "missing" | "invalid" | "ambiguous" };
type ReadOrder = { order: QaSalesOrder & Delivery; diagnostics: QaDiagnostic[]; partial: boolean };

class QaReadError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

class GraphNotFound extends QaReadError {
  constructor() {
    super(502, "graph_not_found");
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

/** Retry-After como segundos enteros o fecha HTTP. Ausente, invalido, cero o pasado -> null (el cliente usa su espera progresiva). Sin tope de 60 s: se respeta lo que pida Microsoft (maximo 1 dia por sanidad). */
export function parseRetryAfter(value: string | null, now = Date.now()): number | null {
  const text = value?.trim();
  if (!text) return null;
  if (/^\d{1,7}$/.test(text)) { const seconds = Number(text); return seconds > 0 && seconds <= 86_400 ? seconds : null; }
  if (!/^[A-Za-z]{3}, /.test(text)) return null;
  const at = Date.parse(text);
  if (!Number.isFinite(at)) return null;
  const seconds = Math.ceil((at - now) / 1000);
  return seconds > 0 && seconds <= 86_400 ? seconds : null;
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
  if (!validItem(value)) throw new QaReadError(502, "item_shape_invalid");
  requireProjection(value, PROJECTED_ITEM_KEYS);
  requireProjection(value.fields, [...ODATA_ITEM_KEYS, ...fields.split(",")]);
  if (value.fields.id !== undefined && value.fields.id !== value.id) throw new QaReadError(502, "item_id_mismatch");
  return value;
}

function itemProjection(fields: string, compact = true): Record<string, string> {
  return compact ? { $select: "id,eTag", $expand: "fields(select=" + fields + ")" } : { $expand: "fields(select=" + fields + ")" };
}
function itemVersion(item: GraphItem): string | null {
  const value = (item as unknown as JsonRecord).eTag ?? (item as unknown as JsonRecord)["@odata.etag"];
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function conservativeDeliveryDate(value: unknown): Delivery {
  const unavailable = (delivery_date_status: Delivery["delivery_date_status"]): Delivery => ({ delivery_date: null, delivery_date_status });
  if (value == null) return unavailable("missing");
  if (typeof value !== "string") return unavailable("invalid");
  const match = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,7})?(Z|[+-]\d{2}:\d{2}))?$/.exec(value);
  if (!match) return unavailable("invalid");
  const date = new Date(match[1] + "T00:00:00Z");
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== match[1]) return unavailable("invalid");
  if (!match[2]) return { delivery_date: match[1], delivery_date_status: "available" };
  if (Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4]) > 59) return unavailable("invalid");
  const instant = new Date(value);
  if (!Number.isFinite(instant.valueOf())) return unavailable("invalid");
  const utc = instant.toISOString().slice(0, 10);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(instant);
  const peru = ["year", "month", "day"].map(part => parts.find(entry => entry.type === part)?.value).join("-");
  return utc === peru ? { delivery_date: utc, delivery_date_status: "available" } : unavailable("ambiguous");
}

// This candidate is inert unless a server-owned, independently certified scope
// provider is injected. It must enforce identity, session, module, dates and all
// applicable object restrictions; null object means permission for the full list.
type ScopeCheck = (context: { actor: string; authorization: string; module: 'sales'; day: string; headerId: string | null; signal?:AbortSignal }) => Promise<boolean>;
type GrantedIds = (context:{authorization:string;day:string;cursor:string|null;signal?:AbortSignal})=>Promise<{ids:string[];has_more:boolean;next_cursor:string|null}>;
type DayListCheck = (context:{authorization:string;day:string;signal?:AbortSignal})=>Promise<boolean>;
type CommercialSiteScope = (context:{authorization:string;day:string;signal?:AbortSignal})=>Promise<{day:string;siteId:string;zones:string[]}|null>;
export function createQaReadHandler(env: Env, requestFetch: typeof fetch = fetch, scopeCheck?: ScopeCheck, grantedIds?:GrantedIds, canListDay?:DayListCheck, commercialSiteScope?:CommercialSiteScope) {
  // Por instancia: credencial de aplicacion y columnas ya verificadas. El acceso del usuario y cada pedido
  // se siguen comprobando en cada solicitud; aqui no se guarda ningun dato comercial.
  let appToken: { value: string; until: number } | null = null;
  const verifiedColumns = new Map<string, number>();
  return async (request: Request): Promise<Response> => {
    const allowedOrigins = new Set(["https://avelizafase2.netlify.app", "https://avelizafase2.vercel.app", "https://avelizafase2-evaluacion-alexiscasasrs-projects.vercel.app"]);
    const origin = request.headers.get("Origin");
    const headers = new Headers({ "Cache-Control": "no-store", Vary: "Origin" });
    if (origin && allowedOrigins.has(origin)) {
      headers.set("Access-Control-Allow-Origin", origin);
      headers.set("Access-Control-Allow-Headers", "authorization, apikey, content-type, x-client-info");
      headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    }
    const reply = (status: number, body: JsonRecord) => new Response(JSON.stringify(body), {
      status, headers: { ...Object.fromEntries(headers), "Content-Type": "application/json" },
    });
    let stage = "authorization";
    let upstreamStatus: number | null = null;
    let upstreamCode: string | null = null;
    let upstreamFlags: string[] = [];
    // Segundos que Microsoft pide esperar (429/503); null si falta o no es valido.
    let retryAfter: number | null = null;

    if (origin && !headers.has("Access-Control-Allow-Origin")) return reply(403, { code: "origin_forbidden" });
    if (request.method === "OPTIONS" && origin) return new Response(null, { status: 204, headers });
    if (request.method !== "POST") {
      headers.set("Allow", "POST, OPTIONS");
      return reply(405, { code: "method_not_allowed" });
    }
    const authorization = request.headers.get("Authorization");
    if (!authorization || !/^Bearer [^\s]+$/.test(authorization)) return reply(401, { code: "unauthorized" });
    if (!origin) return reply(403, { code: "origin_forbidden" });

    const deadline = performance.now() + TOTAL_BUDGET_MS;
    const requestDeadlineSignal = AbortSignal.any([request.signal,AbortSignal.timeout(TOTAL_BUDGET_MS)]);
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

      // The old general-order RPC returned an arbitrary order as an auth probe.
      // Do not read business rows merely to decide whether access is allowed.
      if (new URL(request.url).search) throw new QaReadError(400, "invalid_input");
      const inputText = await request.text();
      if (inputText.length > 256) throw new QaReadError(400, "invalid_input");
      let input: JsonRecord | null = null;
      try { input = asRecord(JSON.parse(inputText)); } catch { throw new QaReadError(400, "invalid_input"); }
      if (!input || Object.keys(input).some(key => key !== 'header_id' && key !== 'delivery_date' && key !== 'cursor' && key !== 'list' && key !== 'scope')) throw new QaReadError(400, "invalid_input");
      const headerId = typeof input.header_id === "string" && ITEM_ID.test(input.header_id) ? input.header_id : null;
      const dateInput = typeof input.delivery_date === "string" ? input.delivery_date : null;
      const dateCheck = dateInput === null ? null : conservativeDeliveryDate(dateInput);
      const day = dateInput && /^(?:19\d{2}|20\d{2})-\d{2}-\d{2}$/.test(dateInput) && dateCheck?.delivery_date_status === "available" ? dateInput : null;
      if (!day || (Object.hasOwn(input, 'header_id') && !headerId)) throw new QaReadError(400, 'invalid_input');
      // list:'day' pide los numeros de pedido de una fecha; solo lo concede la base al nivel superior con lectura del listado.
      const siteOrder = input.scope === 'site';
      if(input.scope!==undefined&&(!siteOrder||!headerId||input.list!==undefined))throw new QaReadError(400,'invalid_input');
      let zoneChecked=false,verifiedZone='';
      const siteDay = input.list === 'site-day';
      const listDay = input.list === 'day' || siteDay;
      let siteScope:{day:string;siteId:string;zones:string[]}|null=null;
      if (input.list !== undefined && (!listDay || headerId || input.cursor !== undefined)) throw new QaReadError(400, 'invalid_input');
      const cursor=input.cursor===undefined?null:typeof input.cursor==='string'&&ITEM_ID.test(input.cursor)?input.cursor:null;
      if ((input.cursor!==undefined&&cursor===null)||(headerId&&cursor!==null)) throw new QaReadError(400,'invalid_input');
      const scope = { actor: user.id as string, authorization, module: 'sales' as const, day, headerId,signal:requestDeadlineSignal };
      const requireScope = async () => {
        // The database is the only authority on which delivery dates and orders are readable.
        if (siteDay || siteOrder) {
          const next=commercialSiteScope?await commercialSiteScope({authorization,day,signal:requestDeadlineSignal}):null;
          if(!next||(siteScope&&JSON.stringify(siteScope)!==JSON.stringify(next))||(siteOrder&&zoneChecked&&(!verifiedZone||!next.zones.includes(verifiedZone))))throw new QaReadError(403,'forbidden');
          siteScope=next;return;
        }
        if (listDay) {
          if (!canListDay || await canListDay({authorization,day,signal:requestDeadlineSignal}) !== true) throw new QaReadError(403, 'forbidden');
          return;
        }
        if (!scopeCheck || await scopeCheck(scope) !== true) throw new QaReadError(403, 'forbidden');
      };
      if (!headerId && !listDay) {
        if (!scopeCheck||!grantedIds) throw new QaReadError(403,'forbidden');
        const list=await grantedIds({authorization,day,cursor,signal:requestDeadlineSignal}).catch((error:unknown)=>{
          throw (error as Error)?.name==='ScopeForbidden'?new QaReadError(403,'forbidden'):error;
        });
        // Revalidate every ID, but avoid serial network latency exhausting the
        // request budget. Never return a partial list after a denial.
        const checkScope=scopeCheck;
        let next=0,denied=false,failed=false;
        let failure:unknown;
        await Promise.all(Array.from({length:Math.min(8,list.ids.length)},async()=>{
          while(!denied&&!failed){
            const index=next++;
            if(index>=list.ids.length)return;
            try{
              if(await checkScope({...scope,headerId:list.ids[index]})!==true){denied=true;return;}
            }catch(error){failed=true;failure=error;return;}
          }
        }));
        if(denied)throw new QaReadError(403,'forbidden');
        if(failed)throw failure;
        if(performance.now()>=deadline)throw new DOMException('Read timeout.','TimeoutError');
        return reply(200,{source:'authorized_order_ids',delivery_date:day,complete_orders:false,coverage:list.has_more?'partial':'unverified',pages:1,excluded_dates:0,next_cursor:list.next_cursor,candidates:list.ids.map(id=>({header_id:id,sales_status:'unknown'}))});
      }
      await requireScope();
      const searchDate = listDay ? day : null;
      const header = { id: "aad2d504-bf05-4cef-a14b-17dc69068aa5", titleColumnId: "" };
      const detail = { id: "35088a16-5626-4254-b71e-39babfbf7281", titleColumnId: "" };
      if (header.id === detail.id) throw new QaReadError(503, "configuration_error");
      const siteId = requireValue(env, "WAREHOUSE_T2_MS_SITE_ID");
      if (siteId !== "baltrek.sharepoint.com,98f47bfa-d1d6-41d1-8a79-fe8289f7b6c9,84397a7c-45fd-49e7-92d8-baa51abf699f") throw new QaReadError(503, "configuration_error");
      const tenant = requireValue(env, "WAREHOUSE_T2_MS_TENANT_ID", UUID);
      const client = requireValue(env, "WAREHOUSE_T2_MS_CLIENT_ID", UUID);
      if (tenant !== "e23d103f-a1b0-4e29-bde4-49d1d7547022" || client !== "a96b3a8e-be15-402e-841b-716d7ac18f56") throw new QaReadError(503, "configuration_error");
      const secret = requireValue(env, "WAREHOUSE_T2_MS_CLIENT_SECRET");
      let token = appToken && appToken.until > Date.now() ? appToken.value : "";
      if (!token) {
        const tokenResponse = await budgetedFetch("https://login.microsoftonline.com/" + tenant + "/oauth2/v2.0/token", {
          method: "POST", // OAuth only. Every Microsoft Graph operation below is GET.
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type: "client_credentials", scope: WAREHOUSE_T2_GRAPH_ORIGIN + "/.default",
            client_id: client, client_secret: secret,
          }),
        });
        if (!tokenResponse.ok) {
          if (tokenResponse.status === 429 || tokenResponse.status === 503) retryAfter = parseRetryAfter(tokenResponse.headers.get("Retry-After"));
          throw new QaReadError(503, tokenResponse.status === 400 ? "microsoft_unauthorized" : classifyMicrosoftHttpStatus(tokenResponse.status));
        }
        const granted = await readJson(tokenResponse, "microsoft_unauthorized");
        if (typeof granted.access_token !== "string" || !granted.access_token || /\s/.test(granted.access_token)) throw new QaReadError(502, "microsoft_unauthorized");
        token = granted.access_token;
        const seconds = Number(granted.expires_in);
        if (Number.isFinite(seconds) && seconds > 120) appToken = { value: token, until: Date.now() + (Math.min(seconds, 3600) - 60) * 1000 };
      }

      let graphGets = 0;
      const graph = async (list: List, resource: string, parameters: Record<string, string>) => {
        if (++graphGets > MAX_GRAPH_GETS) throw new QaReadError(502, "graph_request_budget_exceeded");
        stage = (list.id === header.id ? "header_" : "detail_") +
          (resource === "/columns" ? "columns" : resource === "/items" ? "title_query" : "item_read");
        upstreamStatus = null;
        upstreamCode = null;
        upstreamFlags = [];
        retryAfter = null;
        const url = new URL("/v1.0/sites/" + encodeURIComponent(siteId) + "/lists/" + list.id + resource, WAREHOUSE_T2_GRAPH_ORIGIN);
        url.search = new URLSearchParams(parameters).toString();
        const response = await budgetedFetch(url, { method: "GET", headers: { Authorization: "Bearer " + token } });
        upstreamStatus = response.status;
        if (response.status === 401) appToken = null;
        if (!response.ok) {
          if (response.status === 429 || response.status === 503) retryAfter = parseRetryAfter(response.headers.get("Retry-After"));
          const errorBody: unknown = await response.json().catch((): null => null);
          const errorRecord = asRecord(asRecord(errorBody)?.error);
          const candidateCode = errorRecord?.code;
          if (typeof candidateCode === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(candidateCode)) upstreamCode = candidateCode;
          const message = typeof errorRecord?.message === "string" ? errorRecord.message.toLowerCase() : "";
          upstreamFlags = ["select", "expand", "field", "filter", "column", "list", "site", "item", "path", "url", "unsupported", "invalid", "format", "version"].filter(word => message.includes(word));
          if (response.status === 404) throw new GraphNotFound();
          if (response.status === 400) throw new QaReadError(502, "graph_bad_request");
          throw new QaReadError(503, classifyMicrosoftHttpStatus(response.status));
        }
        return readJson(response, "incomplete_data");
      };

      await Promise.all((searchDate ? [header] : [header, detail]).map(async (list) => {
        const key = list.id + (searchDate ? ":date" : ":title");
        if ((verifiedColumns.get(key) ?? 0) > Date.now()) return;
        const columns = await graph(list, "/columns", { $select: "id,name,indexed", $top: "100" });
        if (!Array.isArray(columns.value) || columns["@odata.nextLink"]) throw new QaReadError(503, "columns_unverified");
        if (!searchDate && !columns.value.some((column: unknown) => {
          const c = asRecord(column); return c?.name === "Title" && c?.indexed === true;
        })) throw new QaReadError(503, "title_index_unverified");
        if (searchDate && list.id === header.id && !columns.value.some((column: unknown) => {
          const c = asRecord(column); return c?.name === "FechaEntrega" && c?.indexed === true;
        })) throw new QaReadError(503, "date_index_unverified");
        verifiedColumns.set(key, Date.now() + 600_000);
      }));

      let projectionMode = 0;
      const projectedGraph = async (list: List, resource: string, fields: string, extra: Record<string, string> = {}) => {
        for (;;) {
          const mode = projectionMode;
          const projection = mode === 2 ? { $expand: "fields($select=" + fields + ")" } : itemProjection(fields, mode === 0);
          try { return await graph(list, resource, { ...projection, ...extra }); }
          catch (error) {
            if (!(error instanceof QaReadError) || error.code !== "graph_bad_request" || mode >= 2) throw error;
            // Varias lecturas simultaneas pueden fallar a la vez: se avanza un solo modo.
            if (projectionMode === mode) projectionMode++;
          }
        }
      };

      if (searchDate) {
        const nextDay = new Date(searchDate + "T00:00:00Z");
        nextDay.setUTCDate(nextDay.getUTCDate() + 1);
        const end = nextDay.toISOString().slice(0, 10);
        const filter = "fields/FechaEntrega ge '" + searchDate + "T00:00:00Z' and fields/FechaEntrega lt '" + end + "T00:00:00Z'";
        const candidateFields=siteDay?"FechaEntrega,Estado_venta,zona":"FechaEntrega,Estado_venta";
        let result = await projectedGraph(header, "/items", candidateFields, { $filter: filter, $top: "100" });
        const expectedPath = new URL("/v1.0/sites/" + encodeURIComponent(siteId) + "/lists/" + header.id + "/items", WAREHOUSE_T2_GRAPH_ORIGIN).pathname;
        const candidates: { header_id: string; sales_status: "confirmed" | "presale" | "unknown" }[] = [];
        const seen = new Set<string>();
        let pages = 0, rejected = 0, unknownSite = 0, continuation: string | null = null;
        // The site listing follows every page of the day. What cannot be read is reported as partial coverage, never as complete.
        const pageLimit = siteDay ? MAX_SITE_DATE_PAGES : 3;
        for (;;) {
          pages++;
          requireProjection(result, ["@odata.context", "@odata.nextLink", "value"]);
          if (!Array.isArray(result.value) || result.value.length > 100) throw new QaReadError(502, "query_shape_invalid");
          for (const value of result.value) {
            const row = projectedItem(value, candidateFields);
            if (seen.has(row.id)) throw new QaReadError(409, "candidate_changed");
            seen.add(row.id);
            const parsed = conservativeDeliveryDate(row.fields.FechaEntrega);
            if (parsed.delivery_date_status === "available" && parsed.delivery_date === searchDate) {
              if(siteDay){const zone=typeof row.fields.zona==="string"?row.fields.zona.trim().toUpperCase():"";if(!zone){unknownSite++;continue;}if(!siteScope?.zones.includes(zone))continue;}
              const s = typeof row.fields.Estado_venta === "string" ? row.fields.Estado_venta.trim().toLowerCase() : "";
              candidates.push({ header_id: row.id, sales_status: s === "confirmado" ? "confirmed" : s === "pre-venta" ? "presale" : "unknown" });
            }
            else rejected++;
          }
          const next = result["@odata.nextLink"];
          if (next === undefined) { continuation = null; break; }
          if (typeof next !== "string" || !next) throw new QaReadError(502, "invalid_continuation");
          if (pages >= pageLimit || (siteDay && performance.now() >= deadline - SITE_PAGE_RESERVE_MS)) { continuation = "pending"; break; }
          let url: URL;
          try { url = new URL(next); } catch { throw new QaReadError(502, "invalid_continuation"); }
          let samePath = false;
          try { samePath = decodeURIComponent(url.pathname) === decodeURIComponent(expectedPath); } catch { throw new QaReadError(502, "invalid_continuation"); }
          if (url.origin !== WAREHOUSE_T2_GRAPH_ORIGIN || !samePath || url.username || url.password || url.hash) throw new QaReadError(502, "invalid_continuation");
          if (!siteDay && ++graphGets > MAX_GRAPH_GETS) throw new QaReadError(502, "graph_request_budget_exceeded");
          stage = "header_date_page";
          try {
            const response = await budgetedFetch(url, { method: "GET", headers: { Authorization: "Bearer " + token } });
            if (!response.ok) {
              if (response.status === 429 || response.status === 503) retryAfter = parseRetryAfter(response.headers.get("Retry-After"));
              throw new QaReadError(503, "graph_page_unavailable");
            }
            result = await readJson(response, "incomplete_data");
          } catch (error) {
            if (!siteDay) throw error;
            continuation = "pending"; break;
          }
        }
        await requireScope();
        return reply(200, { source: siteDay ? "sharepoint_site_date_candidates" : "sharepoint_date_candidates", ...(siteDay?{site_id:siteScope?.siteId,unknown_site_count:unknownSite}:{}), delivery_date: searchDate, complete_orders: false,
          coverage: continuation ? "partial" : "unverified", pages, excluded_dates: rejected, candidates });
      }

      const queryTitle = async (list: List, title: string, cap: number) => {
        const result = await projectedGraph(list, "/items", "Title", {
          $filter: "fields/Title eq '" + title.replaceAll("'", "''") + "'",
          $top: String(cap),
        });
        requireProjection(result, ["@odata.context", "@odata.nextLink", "value"]);
        const values = result.value;
        const continuation = result["@odata.nextLink"];
        if (!Array.isArray(values) ||
          (continuation !== undefined && (typeof continuation !== "string" || continuation.length === 0))) {
          throw new QaReadError(502, "query_shape_invalid");
        }
        if (values.length > cap) throw new QaReadError(502, "graph_candidate_limit_exceeded");
        const candidates = values.map(value => projectedItem(value, "Title"));
        if (new Set(candidates.map(item => item.id)).size !== candidates.length ||
          candidates.some(item => item.fields.Title != null && typeof item.fields.Title !== "string")) {
          throw new QaReadError(502, "query_items_invalid");
        }
        const exact = candidates.filter((item) => item.fields.Title === title);
        return { exact, unmatched: values.length - exact.length, partial: continuation !== undefined };
      };

      const getItem = async (list: List, id: string, fields: string) => {
        const item = projectedItem(await projectedGraph(list, "/items/" + id, fields), fields);
        if (item.id !== id) throw new QaReadError(502, "item_id_mismatch");
        return item;
      };

      let zoneValue: unknown = null;
      const readPhone = async (customer: string | null): Promise<string | null> => {
        const name = customer?.trim();
        if (!name) return null;
        try {
          const result = await projectedGraph(CLIENT_MASTER_LIST, "/items", "Title,CELULAR", {
            $filter: "fields/Title eq '" + name.replaceAll("'", "''") + "'", $top: "2",
          });
          requireProjection(result, ["@odata.context", "@odata.nextLink", "value"]);
          if (!Array.isArray(result.value) || result.value.length !== 1 || result.value.length > 2) return null;
          const row = projectedItem(result.value[0], "Title,CELULAR");
          const title = row.fields.Title, phone = row.fields.CELULAR;
          if (typeof title !== "string" || title.trim().toUpperCase() !== name.toUpperCase()) return null;
          return typeof phone === "string" && PHONE.test(phone.trim()) ? phone.trim() : null;
        } catch (error) {
          if ((error as Error)?.name === "TimeoutError" || (error as Error)?.name === "AbortError") throw error;
          return null;
        }
      };

      const readOrder = async (id: string): Promise<ReadOrder> => {
        const item = await getItem(header, id, HEADER_FIELDS);
        zoneValue = item.fields.zona;
        if(siteOrder){verifiedZone=typeof zoneValue==='string'?zoneValue.trim().toUpperCase():'';zoneChecked=true;}
        const headerDay = conservativeDeliveryDate(item.fields.FechaEntrega);
        if (headerDay.delivery_date_status !== 'available' || headerDay.delivery_date !== day) throw new QaReadError(403, 'forbidden');
        await requireScope();
        const initialHeaderVersion = itemVersion(item);
        if (!initialHeaderVersion) throw new QaReadError(502, "version_unavailable");
        const status = item.fields.Estado_venta ?? null;
        const adaptedHeader = toWarehouseT2RawHeader(item);
        if (!adaptedHeader.raw) throw new QaReadError(502, "header_adapter_invalid");
        const fields = adaptedHeader.issues.map(issue => issue.field);
        if (status !== null && typeof status !== "string") fields.push("Estado_venta");
        const rawHeader = adaptedHeader.raw;
        const order: ReadOrder["order"] = {
          ...rawHeader, salesStatus: typeof status === "string" ? status : null,
          ...conservativeDeliveryDate(item.fields.FechaEntrega),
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
        const [initialIssue, candidates] = await Promise.all([checkHeader(), queryTitle(detail, title, MAX_DETAIL_CANDIDATES)]);
        if (initialIssue) return { order, partial: true, diagnostics: [...diagnostics, initialIssue] };

        const selected = candidates.exact.slice(0, MAX_PILOT_LINES);
        const verifiedLines: GraphItem[] = [];
        let changed = 0;
        let missing = 0;
        for (let start = 0; start < selected.length; start += 4) {
          const batch = await Promise.all(selected.slice(start, start + 4).map(async (candidate) => {
            try { return await getItem(detail, candidate.id, DETAIL_FIELDS); }
            catch (error) { if (error instanceof GraphNotFound) return null; throw error; }
          }));
          for (const line of batch) {
            if (!line) missing++;
            else if (line.fields.Title === title) verifiedLines.push(line);
            else changed++;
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
        const [finalIssue, finalCandidates, finalHeader] = await Promise.all([checkHeader(), queryTitle(detail, title, MAX_DETAIL_CANDIDATES), getItem(header, id, HEADER_FIELDS)]);
        if (finalIssue) return { order, partial: true, diagnostics: [...diagnostics, finalIssue] };
        const sameVersion = (a: GraphItem, b: GraphItem | undefined) => !!b && !!itemVersion(a) && itemVersion(a) === itemVersion(b);
        const finalById = new Map(finalCandidates.exact.map(line => [line.id, line]));
        const stable = !finalCandidates.partial && finalCandidates.unmatched === 0 &&
          candidates.exact.length === finalCandidates.exact.length &&
          candidates.exact.every(line => sameVersion(line, finalById.get(line.id))) &&
          verifiedLines.every(line => sameVersion(line, finalById.get(line.id))) &&
          itemVersion(finalHeader) === initialHeaderVersion;
        if (!stable) return { order, partial: true, diagnostics: [...diagnostics, { code: "source_changed", headerId: id, message: "Fuente cambiada durante lectura." }] };

        const detailDiagnostics: QaDiagnostic[] = [];
        const lines = verifiedLines.map(item => {
          const adapted = toWarehouseT2RawLine(item);
          if (!adapted.raw) throw new QaReadError(502, "detail_adapter_invalid");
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

      const { order, partial, diagnostics } = await readOrder(headerId!);
      await requireScope();
      if (performance.now() >= deadline) throw new DOMException("Read timeout.", "TimeoutError");
      if (partial || diagnostics.length > 0 || order.lines.length === 0) {
        const safeReasons = new Set(["invalid_header_field", "blank_header_title", "duplicate_header_title", "unverified_header_title", "unaccredited_detail_association", "partial_detail_page", "pilot_detail_limit", "detail_title_changed", "detail_disappeared", "source_changed", "customer_mismatch", "blank_detail_title", "orphan_detail_title", "duplicate_header_title"]);
        const reasons = [...new Set(diagnostics.map(issue => safeReasons.has(issue.code) ? issue.code : "other_validation_issue"))];
        if (order.lines.length === 0) reasons.push("no_verified_lines");
        if (partial && reasons.length === 0) reasons.push("partial_result");
        return reply(409, { code: "order_not_verified", stage, upstream_status: upstreamStatus, upstream_code: upstreamCode, upstream_flags: upstreamFlags, reasons });
      }
      // Zona comercial del pedido y telefono del cliente (solo con coincidencia exacta y unica por nombre). Un fallo aqui no invalida el pedido.
      const zone = typeof zoneValue === "string" && zoneValue.trim() ? zoneValue.trim().toUpperCase() : null;
      // The proof is written only by this trusted Edge Function, after identity, date, zone and all lines are verified.
      // It is not a client assertion and it expires; the database rechecks the actor's current site and duty on use.
      let logisticsProof:'recorded'|'unavailable'='unavailable';
      if(siteOrder){
        await requireScope();
        // A verified read remains available when logistics is not enabled for the day. Only the server may attest it.
        const service=env('SUPABASE_SERVICE_ROLE_KEY')?.trim();
        if(service){
          try{
            const proof=await budgetedFetch(supabase+'/rest/v1/rpc/f2_eval_attest_site_order',{method:'POST',headers:{Authorization:'Bearer '+service,apikey:service,'Content-Type':'application/json'},body:JSON.stringify({p_actor:user.id,p_day:day,p_order:headerId,p_site:siteScope?.siteId,p_zone:verifiedZone,p_snapshot:{id:order.externalId,deliveryDate:order.delivery_date,status:order.salesStatus,customer:order.customerName,label:order.displayLabel,lines:order.lines.map(line=>({id:line.externalLineId,quantity:line.quantity,male:line.maleQuantity,female:line.femaleQuantity,unit:line.unit,product:line.productName})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)}})});
            if(proof.ok)logisticsProof='recorded';
          }catch{/* The verified commercial read does not authorize logistics without a server proof. */}
        }
        await requireScope();
      }
      const customerPhone = await readPhone(order.customerName);
      return reply(200, { source: "sharepoint_live", ...(siteOrder?{logistics_proof:logisticsProof}:{}), consulted_at: new Date().toISOString(), complete: true,
        order: { id: order.externalId, display_label: order.displayLabel, customer_name: order.customerName, zone, customer_phone: customerPhone, sales_status: order.salesStatus, delivery_date: order.delivery_date, delivery_date_status: order.delivery_date_status,
          lines: order.lines.map(line => ({ id: line.externalLineId, product_name: line.productName, unit: line.unit,
            supplier_name: line.supplierName, bird_type: line.birdType, quantity: line.quantity, presale_quantity: line.presaleQuantity,
            female_quantity: line.femaleQuantity, male_quantity: line.maleQuantity })) } });
    } catch (error) {
      // Neither upstream bodies nor business values are returned or logged on failure.
      if (error instanceof QaReadError) {
        const wait = error.status === 503 && retryAfter !== null ? { retry_after_s: retryAfter } : {};
        if ("retry_after_s" in wait) { headers.set("Retry-After", String(retryAfter)); headers.set("Access-Control-Expose-Headers", "Retry-After"); }
        return reply(error.status, { code: error.code, stage, upstream_status: upstreamStatus, upstream_code: upstreamCode, upstream_flags: upstreamFlags, ...wait });
      }
      const code = classifyMicrosoftRequestFailure(error);
      return reply(code === "timeout" ? 504 : 503, { code });
    }
  };
}
