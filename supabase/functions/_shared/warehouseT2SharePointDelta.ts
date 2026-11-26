import {
  WAREHOUSE_T2_DETAIL_LIST_ID,
  WAREHOUSE_T2_GRAPH_ORIGIN,
  WAREHOUSE_T2_HEADER_LIST_ID,
} from "./warehouseT2SharePointSpike.ts";

export type WarehouseT2GraphDeltaList = "header" | "detail";
export type WarehouseT2GraphDeltaChangeKind = "snapshot" | "added" | "modified" | "deleted";

export interface WarehouseT2GraphDeltaItem {
  id: string | number;
  [key: string]: unknown;
}

export interface WarehouseT2GraphDeltaChange {
  list: WarehouseT2GraphDeltaList;
  itemId: string;
  kind: WarehouseT2GraphDeltaChangeKind;
  item: WarehouseT2GraphDeltaItem;
  page: number;
}

export interface WarehouseT2GraphDeltaMetrics {
  requests: number;
  pages: number;
  items: number;
  uniqueItems: number;
  duplicateItems: number;
  snapshotItems: number;
  addedItems: number;
  modifiedItems: number;
  deletedItems: number;
  throttledResponses: number;
  retries: number;
  retryDelayMs: number;
  latencyMs: number;
  statusCounts: Record<string, number>;
}

export type WarehouseT2GraphDeltaErrorCategory =
  | "invalid_cursor"
  | "invalid_response"
  | "cursor_expired"
  | "unauthorized"
  | "forbidden"
  | "rate_limited"
  | "timeout"
  | "unreachable"
  | "upstream_error"
  | "page_limit";

export interface WarehouseT2GraphDeltaErrorContext {
  list: WarehouseT2GraphDeltaList;
  page: number;
  pages: number;
  items: number;
  httpStatus: number | null;
  retryAfterMs: number | null;
  restartLocationPresent: boolean;
  latencyMs: number;
}

export class WarehouseT2GraphDeltaError extends Error {
  constructor(
    readonly category: WarehouseT2GraphDeltaErrorCategory,
    readonly context: WarehouseT2GraphDeltaErrorContext,
    readonly metrics: WarehouseT2GraphDeltaMetrics,
  ) {
    super("Warehouse T2 Graph delta read failed: " + category);
    this.name = "WarehouseT2GraphDeltaError";
  }
}

export interface ReadWarehouseT2GraphDeltaOptions {
  list: WarehouseT2GraphDeltaList;
  startUrl: string;
  accessToken: string;
  deadlineAt: number;
  initialEnumeration?: boolean;
  knownItemIds?: ReadonlySet<string>;
  fetchFn?: typeof fetch;
  now?: () => number;
  nowEpochMs?: () => number;
  sleep?: (milliseconds: number) => Promise<void>;
  maxPages?: number;
  maxRetriesPerPage?: number;
  requestTimeoutMs?: number;
}

export interface WarehouseT2GraphDeltaResult {
  list: WarehouseT2GraphDeltaList;
  changes: WarehouseT2GraphDeltaChange[];
  deltaLink: string;
  metrics: WarehouseT2GraphDeltaMetrics;
}

interface GraphDeltaPage {
  value?: unknown;
  "@odata.nextLink"?: unknown;
  "@odata.deltaLink"?: unknown;
}

interface PendingChange {
  item: WarehouseT2GraphDeltaItem;
  page: number;
}

const HEADER_FIELDS = [
  "Title",
  "cliente",
  "vendedor",
  "zona",
  "tipo",
  "Estado_venta",
  "fecha_registro_pedido",
  "Fecha_Entrega",
  "FechaEntrega",
];

const DETAIL_FIELDS = [
  "Title",
  "cliente",
  "Producto0",
  "Ave",
  "Proveedor",
  "unidades",
  "cantidad",
  "cantidadhembra",
  "cantidadmacho",
  "Cantidad_confirmada",
  "Hembra_Confirmado",
  "Macho_confirmado",
  "fecha_registro_pedido",
];

const DELTA_PATH_PATTERN = /^\/v1\.0\/sites\/[^/]+\/lists\/[^/]+\/items\/delta$/;

function listConfiguration(list: WarehouseT2GraphDeltaList): { listId: string; fields: string[] } {
  if (list === "header") return { listId: WAREHOUSE_T2_HEADER_LIST_ID, fields: HEADER_FIELDS };
  return { listId: WAREHOUSE_T2_DETAIL_LIST_ID, fields: DETAIL_FIELDS };
}

/**
 * Builds the first Graph delta URL for one of the two approved sales-order lists.
 * The caller must keep the returned URL and all later cursors server-side.
 */
export function buildWarehouseT2GraphDeltaUrl(siteId: string, list: WarehouseT2GraphDeltaList): string {
  if (typeof siteId !== "string" || siteId.trim().length === 0) {
    throw new TypeError("A non-empty SharePoint site ID is required.");
  }
  const config = listConfiguration(list);
  const url = new URL(
    WAREHOUSE_T2_GRAPH_ORIGIN
      + "/v1.0/sites/" + encodeURIComponent(siteId.trim())
      + "/lists/" + encodeURIComponent(config.listId)
      + "/items/delta",
  );
  url.searchParams.set("$expand", "fields($select=" + config.fields.join(",") + ")");
  return url.toString();
}

/**
 * Validates a Graph delta cursor without decoding, logging, or rebuilding its
 * opaque query string. Cursors must stay on the exact listItem delta endpoint.
 */
export function isSafeWarehouseT2GraphDeltaCursor(cursor: string, expectedEndpoint?: string): boolean {
  try {
    const url = new URL(cursor);
    if (
      url.protocol !== "https:"
      || url.origin !== WAREHOUSE_T2_GRAPH_ORIGIN
      || url.username.length > 0
      || url.password.length > 0
      || url.port.length > 0
      || url.hash.length > 0
      || !DELTA_PATH_PATTERN.test(url.pathname)
    ) return false;

    if (expectedEndpoint) {
      const expected = new URL(expectedEndpoint);
      if (url.pathname !== expected.pathname || expected.origin !== WAREHOUSE_T2_GRAPH_ORIGIN) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function parseWarehouseT2RetryAfterMs(
  retryAfter: string | null,
  nowEpochMs = Date.now(),
): number | null {
  if (!retryAfter) return null;
  const value = retryAfter.trim();
  if (/^\d+(?:\.\d+)?$/.test(value)) {
    const seconds = Number(value);
    return Number.isFinite(seconds) && seconds >= 0 ? Math.ceil(seconds * 1000) : null;
  }
  const dateMs = Date.parse(value);
  return Number.isFinite(dateMs) ? Math.max(0, dateMs - nowEpochMs) : null;
}

function createMetrics(): WarehouseT2GraphDeltaMetrics {
  return {
    requests: 0,
    pages: 0,
    items: 0,
    uniqueItems: 0,
    duplicateItems: 0,
    snapshotItems: 0,
    addedItems: 0,
    modifiedItems: 0,
    deletedItems: 0,
    throttledResponses: 0,
    retries: 0,
    retryDelayMs: 0,
    latencyMs: 0,
    statusCounts: {},
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeItemId(value: unknown): string | null {
  if (typeof value === "string" && value.trim().length > 0) return value;
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return String(value);
  return null;
}

function hasDeletionFacet(item: Record<string, unknown>): boolean {
  const deleted = item.deleted;
  const removed = item["@removed"];
  return (deleted !== undefined && deleted !== null && deleted !== false)
    || (removed !== undefined && removed !== null && removed !== false);
}

function incrementStatus(metrics: WarehouseT2GraphDeltaMetrics, status: number): void {
  const key = String(status);
  metrics.statusCounts[key] = (metrics.statusCounts[key] ?? 0) + 1;
}

function classifyRequestFailure(error: unknown): WarehouseT2GraphDeltaErrorCategory {
  if (error instanceof DOMException && error.name === "TimeoutError") return "timeout";
  if (error instanceof Error && error.name === "AbortError") return "timeout";
  if (error instanceof TypeError) return "unreachable";
  return "upstream_error";
}

function defaultSleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function readWarehouseT2GraphDelta(
  options: ReadWarehouseT2GraphDeltaOptions,
): Promise<WarehouseT2GraphDeltaResult> {
  const fetchFn = options.fetchFn ?? fetch;
  const now = options.now ?? performance.now.bind(performance);
  const nowEpochMs = options.nowEpochMs ?? Date.now;
  const sleep = options.sleep ?? defaultSleep;
  const maxPages = options.maxPages ?? 500;
  const maxRetriesPerPage = options.maxRetriesPerPage ?? 3;
  const requestTimeoutMs = options.requestTimeoutMs ?? 8_000;
  const knownItemIds = options.knownItemIds ?? new Set<string>();
  const startedAt = now();
  const metrics = createMetrics();

  if (!isSafeWarehouseT2GraphDeltaCursor(options.startUrl)) {
    metrics.latencyMs = Math.max(0, Math.round(now() - startedAt));
    throw new WarehouseT2GraphDeltaError("invalid_cursor", {
      list: options.list, page: 1, pages: 0, items: 0, httpStatus: null,
      retryAfterMs: null, restartLocationPresent: false, latencyMs: metrics.latencyMs,
    }, metrics);
  }
  if (!options.accessToken || options.accessToken.trim().length === 0) {
    metrics.latencyMs = Math.max(0, Math.round(now() - startedAt));
    throw new WarehouseT2GraphDeltaError("unauthorized", {
      list: options.list, page: 1, pages: 0, items: 0, httpStatus: null,
      retryAfterMs: null, restartLocationPresent: false, latencyMs: metrics.latencyMs,
    }, metrics);
  }

  const endpoint = new URL(options.startUrl).pathname;
  let requestUrl = options.startUrl;
  const seenNextLinks = new Set<string>([requestUrl]);
  const latestById = new Map<string, PendingChange>();

  const fail = (
    category: WarehouseT2GraphDeltaErrorCategory,
    page: number,
    httpStatus: number | null = null,
    retryAfterMs: number | null = null,
    restartLocationPresent = false,
  ): WarehouseT2GraphDeltaError => {
    metrics.latencyMs = Math.max(0, Math.round(now() - startedAt));
    return new WarehouseT2GraphDeltaError(category, {
      list: options.list,
      page,
      pages: metrics.pages,
      items: metrics.items,
      httpStatus,
      retryAfterMs,
      restartLocationPresent,
      latencyMs: metrics.latencyMs,
    }, { ...metrics, statusCounts: { ...metrics.statusCounts } });
  };

  while (true) {
    const pageNumber = metrics.pages + 1;
    if (metrics.pages >= maxPages) throw fail("page_limit", pageNumber);
    const remainingMs = options.deadlineAt - now();
    if (remainingMs <= 0) throw fail("timeout", pageNumber);

    let response: Response | null = null;
    let retryAttempt = 0;

    while (response === null) {
      const attemptRemainingMs = options.deadlineAt - now();
      if (attemptRemainingMs <= 0) throw fail("timeout", pageNumber);
      metrics.requests += 1;

      try {
        response = await fetchFn(requestUrl, {
          method: "GET",
          headers: { Authorization: "Bearer " + options.accessToken },
          signal: AbortSignal.timeout(Math.max(1, Math.floor(Math.min(requestTimeoutMs, attemptRemainingMs)))),
          redirect: "manual",
        });
      } catch (error) {
        throw fail(classifyRequestFailure(error), pageNumber);
      }

      incrementStatus(metrics, response.status);

      if (response.status === 429) {
        metrics.throttledResponses += 1;
        const retryAfterMs = parseWarehouseT2RetryAfterMs(response.headers.get("Retry-After"), nowEpochMs());
        const fallbackDelayMs = Math.min(1_000 * (2 ** retryAttempt), 8_000);
        const delayMs = retryAfterMs ?? fallbackDelayMs;
        const retryBudgetMs = options.deadlineAt - now();

        if (retryAttempt >= maxRetriesPerPage || delayMs > retryBudgetMs) {
          throw fail("rate_limited", pageNumber, 429, delayMs);
        }

        metrics.retries += 1;
        metrics.retryDelayMs += delayMs;
        retryAttempt += 1;
        response = null;
        await sleep(delayMs);
        continue;
      }

      if (response.status === 410) {
        throw fail("cursor_expired", pageNumber, 410, null, response.headers.has("Location"));
      }
      if (response.status === 401) throw fail("unauthorized", pageNumber, 401);
      if (response.status === 403) throw fail("forbidden", pageNumber, 403);
      if (!response.ok) throw fail("upstream_error", pageNumber, response.status);
    }

    let payload: GraphDeltaPage;
    try {
      payload = await response.json() as GraphDeltaPage;
    } catch {
      throw fail("invalid_response", pageNumber, response.status);
    }

    if (!Array.isArray(payload.value)) throw fail("invalid_response", pageNumber, response.status);
    if (options.deadlineAt - now() <= 0) throw fail("timeout", pageNumber, response.status);

    for (const rawItem of payload.value) {
      if (!isRecord(rawItem)) throw fail("invalid_response", pageNumber, response.status);
      const itemId = normalizeItemId(rawItem.id);
      if (itemId === null) throw fail("invalid_response", pageNumber, response.status);
      const item = rawItem as WarehouseT2GraphDeltaItem;
      metrics.items += 1;
      if (latestById.has(itemId)) metrics.duplicateItems += 1;
      // Graph can repeat an item in a delta feed. The last occurrence is authoritative.
      latestById.set(itemId, { item, page: pageNumber });
    }

    metrics.pages += 1;
    const nextLink = payload["@odata.nextLink"];
    const deltaLink = payload["@odata.deltaLink"];

    if (nextLink !== undefined && deltaLink !== undefined) {
      throw fail("invalid_response", pageNumber, response.status);
    }

    if (nextLink !== undefined) {
      if (
        typeof nextLink !== "string"
        || !isSafeWarehouseT2GraphDeltaCursor(nextLink, options.startUrl)
        || seenNextLinks.has(nextLink)
      ) {
        throw fail("invalid_cursor", pageNumber, response.status);
      }
      seenNextLinks.add(nextLink);
      requestUrl = nextLink;
      continue;
    }

    if (typeof deltaLink !== "string" || !isSafeWarehouseT2GraphDeltaCursor(deltaLink, options.startUrl)) {
      throw fail("invalid_response", pageNumber, response.status);
    }

    const changes: WarehouseT2GraphDeltaChange[] = [];
    for (const [itemId, pending] of latestById) {
      const deleted = hasDeletionFacet(pending.item);
      const kind: WarehouseT2GraphDeltaChangeKind = deleted
        ? "deleted"
        : options.initialEnumeration
          ? "snapshot"
          : knownItemIds.has(itemId)
            ? "modified"
            : "added";

      if (kind === "snapshot") metrics.snapshotItems += 1;
      else if (kind === "added") metrics.addedItems += 1;
      else if (kind === "modified") metrics.modifiedItems += 1;
      else metrics.deletedItems += 1;

      changes.push({
        list: options.list,
        itemId,
        kind,
        item: pending.item,
        page: pending.page,
      });
    }

    metrics.uniqueItems = changes.length;
    metrics.latencyMs = Math.max(0, Math.round(now() - startedAt));
    return {
      list: options.list,
      changes,
      // Return the opaque cursor to the caller; this module never persists it.
      deltaLink,
      metrics: { ...metrics, statusCounts: { ...metrics.statusCounts } },
    };
  }
}
