import type { WarehouseT2GraphDeltaChange } from "../../../supabase/functions/_shared/warehouseT2SharePointDelta.ts";
import {
  adaptWarehouseT2GraphPayload,
  type WarehouseT2GraphListItem,
} from "./warehouseT2SalesRecordAdapter";
import {
  mapWarehouseT2SalesOrders,
  type WarehouseT2SalesOrderMappingIssue,
  type WarehouseT2SalesOrderMappingIssueCode,
} from "./warehouseT2SalesOrderMapping";
import type {
  WarehouseT2RawSalesOrderHeader,
  WarehouseT2RawSalesOrderLine,
} from "./warehouseT2SalesOrderMapping";
import type { WarehouseT2SalesOrder } from "./warehouseT2SalesOrderSource";

export type WarehouseT2SalesOrderSourceList = "TBR_CLIENTES" | "TBR_CLIENTES_DETALLE";
export type WarehouseT2SalesOrderSourceChange = "snapshot" | "added" | "modified" | "deleted";
export type WarehouseT2SalesOrderIssueSeverity = "blocking" | "review";

export interface WarehouseT2SalesOrderSourceSnapshot {
  sourceSystem: "SHAREPOINT";
  sourceList: WarehouseT2SalesOrderSourceList;
  externalId: string;
  sourceChange: WarehouseT2SalesOrderSourceChange;
  sourceRevision: string | null;
  sourceModifiedAt: string | null;
  observedAt: string;
  deletedAtSource: boolean;
  rawPayload: WarehouseT2GraphListItem;
}

export type WarehouseT2SalesOrderReplicationIssueCode =
  | WarehouseT2SalesOrderMappingIssueCode
  | "missing_source_revision"
  | "invalid_source_revision"
  | "missing_graph_item_id"
  | "invalid_graph_item_id_type"
  | "invalid_graph_field_type";

export interface WarehouseT2SalesOrderReplicationIssue {
  sourceSystem: "SHAREPOINT";
  sourceList: WarehouseT2SalesOrderSourceList | "CROSS_LIST";
  externalId: string | null;
  externalLineId: string | null;
  code: WarehouseT2SalesOrderReplicationIssueCode;
  severity: WarehouseT2SalesOrderIssueSeverity;
  displayLabel: string | null;
}

export interface WarehouseT2SalesOrderSourceDeletion {
  sourceSystem: "SHAREPOINT";
  sourceList: WarehouseT2SalesOrderSourceList;
  externalId: string;
  observedAt: string;
  tombstone: WarehouseT2GraphDeltaChange["item"];
}

export interface WarehouseT2SalesOrderReplicationBatch {
  sourceSystem: "SHAREPOINT";
  observedAt: string;
  headers: WarehouseT2SalesOrderSourceSnapshot[];
  details: WarehouseT2SalesOrderSourceSnapshot[];
  deletions: WarehouseT2SalesOrderSourceDeletion[];
  orders: WarehouseT2SalesOrder[];
  issues: WarehouseT2SalesOrderReplicationIssue[];
  counts: {
    headers: number;
    details: number;
    orders: number;
    sourceDeletes: number;
    issues: number;
    blockingIssues: number;
    reviewIssues: number;
  };
}

export interface BuildWarehouseT2SalesOrderReplicationBatchOptions {
  headerChanges: readonly WarehouseT2GraphDeltaChange[];
  detailChanges: readonly WarehouseT2GraphDeltaChange[];
  observedAt: string;
}

/**
 * Converts Graph Delta changes into a source-preserving persistence batch.
 * It performs no I/O, writes, cursor storage, eligibility decision or repair.
 */
export function buildWarehouseT2SalesOrderReplicationBatch(
  options: BuildWarehouseT2SalesOrderReplicationBatchOptions,
): WarehouseT2SalesOrderReplicationBatch {
  if (!isIsoTimestamp(options.observedAt)) {
    throw new TypeError("observedAt must be a valid ISO timestamp.");
  }

  if (options.headerChanges.some((change) => change.list !== "header")
    || options.detailChanges.some((change) => change.list !== "detail")) {
    throw new TypeError("Delta changes must be passed to their matching source list.");
  }
  const headerItems = options.headerChanges.filter((change) => change.kind !== "deleted");
  const detailItems = options.detailChanges.filter((change) => change.kind !== "deleted");
  const headerRawItems = headerItems.map((change) => change.item as WarehouseT2GraphListItem);
  const detailRawItems = detailItems.map((change) => change.item as WarehouseT2GraphListItem);
  const adapted = adaptWarehouseT2GraphPayload(headerRawItems, detailRawItems);
  const mapped = mapWarehouseT2SalesOrders(adapted.headers, adapted.details);

  const issues: WarehouseT2SalesOrderReplicationIssue[] = [];
  for (const issue of adapted.adapterIssues) {
    issues.push({
      sourceSystem: "SHAREPOINT",
      sourceList: issue.field === "id" || issue.field.startsWith("header.")
        ? "TBR_CLIENTES"
        : "TBR_CLIENTES_DETALLE",
      externalId: null,
      externalLineId: null,
      code: issue.code,
      severity: "blocking",
      displayLabel: null,
    });
  }

  for (const issue of mapped.issues) {
    issues.push(toReplicationIssue(issue));
  }

  const headers = headerItems.map((change) =>
    toSourceSnapshot("TBR_CLIENTES", change, options.observedAt)
  );
  const details = detailItems.map((change) =>
    toSourceSnapshot("TBR_CLIENTES_DETALLE", change, options.observedAt)
  );

  for (const snapshot of [...headers, ...details]) {
    if (snapshot.sourceRevision === null) {
      issues.push({
        sourceSystem: "SHAREPOINT",
        sourceList: snapshot.sourceList,
        externalId: snapshot.sourceList === "TBR_CLIENTES" ? snapshot.externalId : null,
        externalLineId: snapshot.sourceList === "TBR_CLIENTES_DETALLE" ? snapshot.externalId : null,
        code: "missing_source_revision",
        severity: "blocking",
        displayLabel: readString(snapshot.rawPayload.fields?.Title),
      });
    }
  }

  const deletions: WarehouseT2SalesOrderSourceDeletion[] = [
    ...options.headerChanges.filter((change) => change.kind === "deleted").map((change) => ({
      sourceSystem: "SHAREPOINT" as const,
      sourceList: "TBR_CLIENTES" as const,
      externalId: change.itemId,
      observedAt: options.observedAt,
      tombstone: change.item,
    })),
    ...options.detailChanges.filter((change) => change.kind === "deleted").map((change) => ({
      sourceSystem: "SHAREPOINT" as const,
      sourceList: "TBR_CLIENTES_DETALLE" as const,
      externalId: change.itemId,
      observedAt: options.observedAt,
      tombstone: change.item,
    })),
  ];
  const sourceDeletes = deletions.length;

  const blockingIssues = issues.filter((issue) => issue.severity === "blocking").length;
  return {
    sourceSystem: "SHAREPOINT",
    observedAt: options.observedAt,
    headers,
    details,
    deletions,
    orders: mapped.orders,
    issues,
    counts: {
      headers: headers.length,
      details: details.length,
      orders: mapped.orders.length,
      sourceDeletes,
      issues: issues.length,
      blockingIssues,
      reviewIssues: issues.length - blockingIssues,
    },
  };
}

/** The cursor is never part of this payload; persistence must advance it separately and atomically. */
export function isReplicationBatchPublishable(batch: WarehouseT2SalesOrderReplicationBatch): boolean {
  return batch.counts.blockingIssues === 0
    && batch.headers.every((snapshot) => snapshot.sourceRevision !== null)
    && batch.details.every((snapshot) => snapshot.sourceRevision !== null);
}

function toSourceSnapshot(
  sourceList: WarehouseT2SalesOrderSourceList,
  change: WarehouseT2GraphDeltaChange,
  observedAt: string,
): WarehouseT2SalesOrderSourceSnapshot {
  const item = change.item as WarehouseT2GraphListItem & {
    eTag?: unknown;
    cTag?: unknown;
    lastModifiedDateTime?: unknown;
  };
  return {
    sourceSystem: "SHAREPOINT",
    sourceList,
    externalId: change.itemId,
    sourceChange: change.kind,
    sourceRevision: readString(item.eTag) ?? readString(item.cTag),
    sourceModifiedAt: readString(item.lastModifiedDateTime),
    observedAt,
    deletedAtSource: false,
    rawPayload: item,
  };
}

function toReplicationIssue(issue: WarehouseT2SalesOrderMappingIssue): WarehouseT2SalesOrderReplicationIssue {
  const blocking = issue.code === "duplicate_header_title"
    || issue.code === "customer_mismatch"
    || issue.code === "orphan_detail_title"
    || issue.code === "blank_header_title"
    || issue.code === "blank_detail_title"
    || issue.code === "blank_header_customer";
  return {
    sourceSystem: "SHAREPOINT",
    sourceList: issue.detailExternalId ? "TBR_CLIENTES_DETALLE" : issue.headerExternalId ? "TBR_CLIENTES" : "CROSS_LIST",
    externalId: issue.headerExternalId ?? null,
    externalLineId: issue.detailExternalId ?? null,
    code: issue.code,
    severity: blocking ? "blocking" : "review",
    displayLabel: issue.displayLabel ?? null,
  };
}

function readString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function isIsoTimestamp(value: string): boolean {
  return Number.isFinite(Date.parse(value)) && value.includes("T");
}
