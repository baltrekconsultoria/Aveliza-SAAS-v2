import { createClient } from "npm:@supabase/supabase-js@2.110.8";
import {
  classifyMicrosoftHttpStatus, classifyMicrosoftRequestFailure, readGraphListPages,
  readWarehouseT2SharePointSpikeConfig, WAREHOUSE_T2_DETAIL_LIST_ID,
  WAREHOUSE_T2_GRAPH_ORIGIN, WAREHOUSE_T2_GRAPH_REQUEST_TIMEOUT_MS,
  WAREHOUSE_T2_GRAPH_TOTAL_BUDGET_MS, WAREHOUSE_T2_HEADER_LIST_ID,
  type WarehouseT2GraphListDiagnostic, WarehouseT2GraphReadError,
  type WarehouseT2SharePointSpikeStatus, WarehouseT2SharePointSpikeConfigurationError,
} from "../_shared/warehouseT2SharePointSpike.ts";
import {
  toWarehouseT2RawHeader,
  toWarehouseT2RawLine,
  type WarehouseT2GraphAdapterIssueCode,
} from "../../../src/features/warehouseT2/warehouseT2SharePointSalesOrderAdapter.ts";
import type { WarehouseT2RawSalesOrderHeader, WarehouseT2RawSalesOrderLine } from "../../../src/features/warehouseT2/warehouseT2SalesOrderMapping.ts";
import { emptyMappingMetrics, mappingDiagnostic, type MappingMetrics } from "./mappingDiagnostic.ts";

const json = (body: Record<string, unknown>, status: number, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
interface ListLogMetrics { header?: WarehouseT2GraphListDiagnostic; detail?: WarehouseT2GraphListDiagnostic; }
interface AdapterMetrics { header_raw_ok: number; detail_raw_ok: number; issue_counts: Record<WarehouseT2GraphAdapterIssueCode, number>; }
const emptyAdapterMetrics = (): AdapterMetrics => ({ header_raw_ok: 0, detail_raw_ok: 0, issue_counts: { missing_graph_item_id: 0, invalid_graph_item_id_type: 0, invalid_graph_field_type: 0 } });

// Excludes tokens, secrets, Authorization, item values, Graph URLs and response bodies.
function logSpikeEvent(correlationId: string, category: WarehouseT2SharePointSpikeStatus, httpStatus: number | null, latencyMs: number, metrics: ListLogMetrics = {}, adapter: AdapterMetrics = emptyAdapterMetrics(), mapping: MappingMetrics = emptyMappingMetrics(), readError?: WarehouseT2GraphReadError) {
  const failedHeader = readError?.context.list === "header" ? readError.context : undefined;
  const failedDetail = readError?.context.list === "detail" ? readError.context : undefined;
  console.log(JSON.stringify({
    fn: "warehouse-t2-sharepoint-spike", correlation_id: correlationId, category, http_status: httpStatus,
    total_latency_ms: Math.round(latencyMs),
    header_pages: metrics.header?.pages ?? failedHeader?.pages ?? 0, header_items: metrics.header?.items ?? failedHeader?.items ?? 0, header_complete: metrics.header?.complete ?? false, header_has_more: metrics.header?.has_more ?? false, header_latency_ms: metrics.header?.latency_ms ?? failedHeader?.latencyMs ?? 0,
    detail_pages: metrics.detail?.pages ?? failedDetail?.pages ?? 0, detail_items: metrics.detail?.items ?? failedDetail?.items ?? 0, detail_complete: metrics.detail?.complete ?? false, detail_has_more: metrics.detail?.has_more ?? false, detail_latency_ms: metrics.detail?.latency_ms ?? failedDetail?.latencyMs ?? 0,
    header_raw_ok: adapter.header_raw_ok, detail_raw_ok: adapter.detail_raw_ok, adapter_issue_counts: adapter.issue_counts,
    mapping_orders: mapping.orders, mapping_issues: mapping.issues, mapping_issue_counts: mapping.issue_counts,
    ...(readError ? { list: readError.context.list, page: readError.context.page, retry_after: readError.context.retryAfter } : {}),
  }));
}
function responseStatus(category: WarehouseT2SharePointSpikeStatus): number {
  if (category === "diagnostic_read" || category === "connected") return 200;
  if (category === "configuration_error" || category === "unexpected") return 500;
  if (category === "timeout") return 504;
  return 503;
}
function listItemsUrl(siteId: string, listId: string): string {
  const fields = listId === WAREHOUSE_T2_HEADER_LIST_ID
    ? "Title,cliente"
    : "Title,cliente,Producto0,Ave,Proveedor,unidades";
  return `${WAREHOUSE_T2_GRAPH_ORIGIN}/v1.0/sites/${encodeURIComponent(siteId)}/lists/${listId}/items?$expand=fields($select=${fields})`;
}

Deno.serve(async (request) => {
  const functionStartedAt = performance.now();
  const allowedOrigins = (Deno.env.get("AVELIZA_ALLOWED_ORIGINS") ?? "http://localhost:3000").split(",").map((origin) => origin.trim()).filter(Boolean);
  const origin = request.headers.get("Origin");
  const cors = origin && allowedOrigins.includes(origin)
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "GET, OPTIONS", Vary: "Origin" } : {};
  if (request.method === "OPTIONS") return origin && !allowedOrigins.includes(origin) ? json({ ok: false, status: "forbidden" }, 403) : new Response(null, { status: 204, headers: cors });
  if (origin && !allowedOrigins.includes(origin)) return json({ ok: false, status: "forbidden" }, 403);
  if (request.method !== "GET") return json({ ok: false, status: "invalid_input" }, 405, cors);
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ ok: false, status: "unauthorized" }, 401, cors);
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !supabaseAnonKey) return json({ ok: false, status: "unexpected" }, 500, cors);
  const caller = createClient(supabaseUrl, supabaseAnonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  const jwt = authorization.slice("Bearer ".length);
  const { data: userData, error: userError } = await caller.auth.getUser(jwt);
  if (userError || !userData.user) return json({ ok: false, status: "unauthorized" }, 401, cors);
  const { data: callerProfile, error: callerProfileError } = await caller.from("profiles").select("role, is_active").eq("id", userData.user.id).maybeSingle();
  if (callerProfileError || !callerProfile || callerProfile.role !== "administrator" || callerProfile.is_active !== true) return json({ ok: false, status: "forbidden" }, 403, cors);

  const correlationId = crypto.randomUUID();
  const startedAt = functionStartedAt;
  const deadlineAt = startedAt + WAREHOUSE_T2_GRAPH_TOTAL_BUDGET_MS;
  const metrics: ListLogMetrics = {};
  const adapter = emptyAdapterMetrics();
  const headers: WarehouseT2RawSalesOrderHeader[] = [];
  const details: WarehouseT2RawSalesOrderLine[] = [];
  try {
    const config = readWarehouseT2SharePointSpikeConfig((name) => Deno.env.get(name));
    const remainingForTokenMs = deadlineAt - performance.now();
    if (remainingForTokenMs <= 0) throw new DOMException("Spike budget exhausted.", "TimeoutError");
    const tokenResponse = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(config.tenantId)}/oauth2/v2.0/token`, {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, grant_type: "client_credentials", scope: "https://graph.microsoft.com/.default" }),
      signal: AbortSignal.timeout(Math.min(WAREHOUSE_T2_GRAPH_REQUEST_TIMEOUT_MS, remainingForTokenMs)),
    });
    if (!tokenResponse.ok) {
      const category = tokenResponse.status === 400 ? "configuration_error" : classifyMicrosoftHttpStatus(tokenResponse.status);
      logSpikeEvent(correlationId, category, tokenResponse.status, performance.now() - startedAt, metrics, adapter);
      return json({ ok: false, status: category, correlation_id: correlationId, latency_ms: Math.round(performance.now() - startedAt) }, responseStatus(category), cors);
    }
    const tokenPayload = await tokenResponse.json() as { access_token?: unknown };
    if (typeof tokenPayload.access_token !== "string" || tokenPayload.access_token.length === 0) {
      logSpikeEvent(correlationId, "unexpected", tokenResponse.status, performance.now() - startedAt, metrics, adapter);
      return json({ ok: false, status: "unexpected", correlation_id: correlationId, latency_ms: Math.round(performance.now() - startedAt) }, 500, cors);
    }
    metrics.header = await readGraphListPages({ list: "header", firstPageUrl: listItemsUrl(config.siteId, WAREHOUSE_T2_HEADER_LIST_ID), accessToken: tokenPayload.access_token, deadlineAt, onItem: (item) => {
      const result = toWarehouseT2RawHeader(item);
      if (result.raw) { adapter.header_raw_ok += 1; headers.push(result.raw); }
      for (const issue of result.issues) adapter.issue_counts[issue.code] += 1;
    } });
    metrics.detail = await readGraphListPages({ list: "detail", firstPageUrl: listItemsUrl(config.siteId, WAREHOUSE_T2_DETAIL_LIST_ID), accessToken: tokenPayload.access_token, deadlineAt, onItem: (item) => {
      const result = toWarehouseT2RawLine(item);
      if (result.raw) { adapter.detail_raw_ok += 1; details.push(result.raw); }
      for (const issue of result.issues) adapter.issue_counts[issue.code] += 1;
    } });
    // Only real raws from this bounded diagnostic sample reach the mapper.
    const mapping = mappingDiagnostic(headers, details);
    const latencyMs = performance.now() - startedAt;
    logSpikeEvent(correlationId, "diagnostic_read", 200, latencyMs, metrics, adapter, mapping);
    return json({ ok: true, status: "mapping_diagnostic", correlation_id: correlationId, latency_ms: Math.round(latencyMs), sample_scope: { max_pages_per_list: 3, complete: metrics.header.complete && metrics.detail.complete }, adapter: { header_items_seen: metrics.header.items, detail_items_seen: metrics.detail.items, header_raw_ok: adapter.header_raw_ok, detail_raw_ok: adapter.detail_raw_ok, issue_counts: adapter.issue_counts }, mapping }, 200, cors);
  } catch (error) {
    const latencyMs = performance.now() - startedAt;
    const readError = error instanceof WarehouseT2GraphReadError ? error : undefined;
    const category = error instanceof WarehouseT2SharePointSpikeConfigurationError ? "configuration_error" : readError?.category ?? classifyMicrosoftRequestFailure(error);
    logSpikeEvent(correlationId, category, readError?.context.httpStatus ?? null, latencyMs, metrics, adapter, emptyMappingMetrics(), readError);
    return json({ ok: false, status: category, correlation_id: correlationId, latency_ms: Math.round(latencyMs) }, responseStatus(category), cors);
  }
});
