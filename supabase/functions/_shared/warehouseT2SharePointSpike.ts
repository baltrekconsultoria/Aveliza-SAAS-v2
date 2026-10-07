export type WarehouseT2SharePointSpikeStatus =
  | "connected"
  | "diagnostic_read"
  | "configuration_error"
  | "microsoft_unauthorized"
  | "microsoft_forbidden"
  | "rate_limited"
  | "timeout"
  | "unreachable"
  | "unexpected";

export interface WarehouseT2SharePointSpikeConfig {
  tenantId: string;
  clientId: string;
  clientSecret: string;
  siteId: string;
}

export interface WarehouseT2GraphListDiagnostic {
  complete: boolean;
  pages: number;
  items: number;
  has_more: boolean;
  stop_reason: "end_of_collection" | "diagnostic_page_cap";
  latency_ms: number;
  sample: Array<{ id: string; Title: string }>;
}

export interface WarehouseT2GraphReadFailureContext {
  list: "header" | "detail";
  page: number;
  pages: number;
  items: number;
  httpStatus: number | null;
  retryAfter: string | null;
  latencyMs: number;
}

export class WarehouseT2SharePointSpikeConfigurationError extends Error {}

export class WarehouseT2GraphReadError extends Error {
  constructor(
    readonly category: WarehouseT2SharePointSpikeStatus,
    readonly context: WarehouseT2GraphReadFailureContext,
  ) {
    super("Warehouse T2 Graph list read failed.");
  }
}

const requiredEnvNames = [
  "WAREHOUSE_T2_MS_TENANT_ID",
  "WAREHOUSE_T2_MS_CLIENT_ID",
  "WAREHOUSE_T2_MS_CLIENT_SECRET",
  "WAREHOUSE_T2_MS_SITE_ID",
] as const;

export const WAREHOUSE_T2_HEADER_LIST_ID = "aad2d504-bf05-4cef-a14b-17dc69068aa5";
export const WAREHOUSE_T2_DETAIL_LIST_ID = "35088a16-5626-4254-b71e-39babfbf7281";
export const WAREHOUSE_T2_GRAPH_ORIGIN = "https://graph.microsoft.com";
// Diagnostic spike cap, not a production throughput policy. It leaves 30 seconds
// before the platform's 150-second limit for auth and a safe response.
export const WAREHOUSE_T2_GRAPH_TOTAL_BUDGET_MS = 120_000;
export const WAREHOUSE_T2_GRAPH_REQUEST_TIMEOUT_MS = 8_000;
export const WAREHOUSE_T2_GRAPH_MAX_PAGES = 500;
// This deliberately bounds the spike, independently of the hard safety cap.
export const DIAGNOSTIC_MAX_PAGES_PER_LIST = 3;
export const WAREHOUSE_T2_GRAPH_SAMPLE_LIMIT = 3;

export function readWarehouseT2SharePointSpikeConfig(
  readEnv: (name: string) => string | undefined,
): WarehouseT2SharePointSpikeConfig {
  const values = Object.fromEntries(requiredEnvNames.map((name) => [name, readEnv(name)?.trim() ?? ""]));
  if (requiredEnvNames.some((name) => !values[name])) {
    throw new WarehouseT2SharePointSpikeConfigurationError("Missing Warehouse T2 Microsoft configuration.");
  }
  return {
    tenantId: values.WAREHOUSE_T2_MS_TENANT_ID,
    clientId: values.WAREHOUSE_T2_MS_CLIENT_ID,
    clientSecret: values.WAREHOUSE_T2_MS_CLIENT_SECRET,
    siteId: values.WAREHOUSE_T2_MS_SITE_ID,
  };
}

export function classifyMicrosoftHttpStatus(httpStatus: number): WarehouseT2SharePointSpikeStatus {
  if (httpStatus === 401) return "microsoft_unauthorized";
  if (httpStatus === 403) return "microsoft_forbidden";
  if (httpStatus === 429) return "rate_limited";
  return "unexpected";
}

export function classifyMicrosoftRequestFailure(error: unknown): WarehouseT2SharePointSpikeStatus {
  if (error instanceof DOMException && error.name === "TimeoutError") return "timeout";
  if (error instanceof Error && error.name === "AbortError") return "timeout";
  if (error instanceof TypeError) return "unreachable";
  return "unexpected";
}

/** Keeps Retry-After useful for diagnosis without logging an arbitrary header value. */
export function sanitizeRetryAfter(value: string | null): string | null {
  if (value === null) return null;
  const trimmed = value.trim();
  return /^\d{1,6}$/.test(trimmed) ? trimmed : "present";
}

export function graphEffectiveRequestTimeoutMs(remainingGlobalBudgetMs: number): number {
  return Math.min(WAREHOUSE_T2_GRAPH_REQUEST_TIMEOUT_MS, remainingGlobalBudgetMs);
}

function failure(category: WarehouseT2SharePointSpikeStatus, list: "header" | "detail", page: number, pages: number, items: number, latencyMs: number, httpStatus: number | null = null, retryAfter: string | null = null): WarehouseT2GraphReadError {
  return new WarehouseT2GraphReadError(category, { list, page, pages, items, httpStatus, retryAfter, latencyMs });
}

/** Validates a Graph continuation without logging or exposing its opaque value. */
export function isSafeGraphNextLink(nextLink: string): boolean {
  try {
    const url = new URL(nextLink);
    return url.protocol === "https:" && url.origin === WAREHOUSE_T2_GRAPH_ORIGIN;
  } catch {
    return false;
  }
}

interface GraphListPage {
  value?: unknown;
  "@odata.nextLink"?: unknown;
}

export interface ReadGraphListPagesOptions {
  list: "header" | "detail";
  firstPageUrl: string;
  accessToken: string;
  deadlineAt: number;
  fetchFn?: typeof fetch;
  now?: () => number;
}

/**
 * Reads one list page-by-page. It retains only counters and the first three
 * opaque id/Title pairs, never the complete Graph dataset.
 */
export async function readGraphListPages(options: ReadGraphListPagesOptions): Promise<WarehouseT2GraphListDiagnostic> {
  const fetchFn = options.fetchFn ?? fetch;
  const now = options.now ?? performance.now.bind(performance);
  const startedAt = now();
  let pageUrl = options.firstPageUrl;
  let pages = 0;
  let items = 0;
  const sample: Array<{ id: string; Title: string }> = [];
  const seenNextLinks = new Set<string>([options.firstPageUrl]);
  const fail = (category: WarehouseT2SharePointSpikeStatus, page: number, httpStatus: number | null = null, retryAfter: string | null = null) =>
    failure(category, options.list, page, pages, items, Math.round(now() - startedAt), httpStatus, retryAfter);

  while (true) {
    const page = pages + 1;
    const remainingMs = options.deadlineAt - now();
    if (remainingMs <= 0) throw fail("timeout", page);
    if (pages >= WAREHOUSE_T2_GRAPH_MAX_PAGES) throw fail("unexpected", page);
    let response: Response;
    try {
      response = await fetchFn(pageUrl, {
        method: "GET",
        headers: { Authorization: `Bearer ${options.accessToken}` },
        signal: AbortSignal.timeout(graphEffectiveRequestTimeoutMs(remainingMs)),
      });
    } catch (error) {
      throw fail(classifyMicrosoftRequestFailure(error), page);
    }
    if (options.deadlineAt - now() <= 0) throw fail("timeout", page, response.status);
    if (!response.ok) {
      throw fail(classifyMicrosoftHttpStatus(response.status), page, response.status, response.status === 429 ? sanitizeRetryAfter(response.headers.get("Retry-After")) : null);
    }
    let payload: GraphListPage;
    try {
      payload = await response.json() as GraphListPage;
    } catch {
      throw fail("unexpected", page, response.status);
    }
    if (options.deadlineAt - now() <= 0) throw fail("timeout", page, response.status);
    if (!Array.isArray(payload.value)) throw fail("unexpected", page, response.status);
    for (const item of payload.value) {
      if (options.deadlineAt - now() <= 0) throw fail("timeout", page, response.status);
      if (!item || typeof item !== "object") throw fail("unexpected", page, response.status);
      const record = item as { id?: unknown; fields?: { Title?: unknown } };
      // These are opaque external strings. Do not parse, rebuild, or infer Title.
      if (typeof record.id !== "string" || typeof record.fields?.Title !== "string") {
        throw fail("unexpected", page, response.status);
      }
      items += 1;
      if (sample.length < WAREHOUSE_T2_GRAPH_SAMPLE_LIMIT) sample.push({ id: record.id, Title: record.fields.Title });
    }
    pages += 1;
    if (options.deadlineAt - now() <= 0) throw fail("timeout", page, response.status);
    const nextLink = payload["@odata.nextLink"];
    if (nextLink === undefined) {
      return { complete: true, pages, items, has_more: false, stop_reason: "end_of_collection", latency_ms: Math.round(now() - startedAt), sample };
    }
    if (typeof nextLink !== "string" || !isSafeGraphNextLink(nextLink) || seenNextLinks.has(nextLink)) {
      throw fail("unexpected", page, response.status);
    }
    if (pages >= DIAGNOSTIC_MAX_PAGES_PER_LIST) {
      return { complete: false, pages, items, has_more: true, stop_reason: "diagnostic_page_cap", latency_ms: Math.round(now() - startedAt), sample };
    }
    seenNextLinks.add(nextLink);
    // Graph owns its cursor and query; follow the complete opaque URL unchanged.
    pageUrl = nextLink;
  }
}
