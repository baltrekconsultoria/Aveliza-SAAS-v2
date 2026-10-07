import type {
  WarehouseT2RawSalesOrderHeader,
  WarehouseT2RawSalesOrderLine,
} from "./warehouseT2SalesOrderMapping";

/** Minimum Microsoft Graph list-item shape consumed by this transport adapter. */
export interface WarehouseT2GraphListItem {
  id?: unknown;
  fields?: Record<string, unknown>;
}

export type WarehouseT2GraphAdapterIssueCode =
  | "missing_graph_item_id"
  | "invalid_graph_item_id_type"
  | "invalid_graph_field_type";

export interface WarehouseT2GraphAdapterIssue {
  code: WarehouseT2GraphAdapterIssueCode;
  field: string;
}

export interface WarehouseT2GraphAdapterRecord<T> {
  raw: T | null;
  issues: WarehouseT2GraphAdapterIssue[];
}

export interface WarehouseT2GraphSalesOrderAdaptation {
  headers: WarehouseT2RawSalesOrderHeader[];
  details: WarehouseT2RawSalesOrderLine[];
  adapterIssues: WarehouseT2GraphAdapterIssue[];
}

function readItemId(item: WarehouseT2GraphListItem): WarehouseT2GraphAdapterRecord<string> {
  if (item.id === null || item.id === undefined) return { raw: null, issues: [{ code: "missing_graph_item_id", field: "id" }] };
  if (typeof item.id !== "string") return { raw: null, issues: [{ code: "invalid_graph_item_id_type", field: "id" }] };
  return { raw: item.id, issues: [] };
}

function readNullableString(item: WarehouseT2GraphListItem, field: string): WarehouseT2GraphAdapterRecord<string | null> {
  const value = item.fields?.[field];
  if (value === null || value === undefined) return { raw: null, issues: [] };
  if (typeof value !== "string") return { raw: null, issues: [{ code: "invalid_graph_field_type", field }] };
  return { raw: value, issues: [] };
}

/** Transport primitive retained for a later, evidence-backed quantity mapping. */
export function readGraphFiniteNumber(value: unknown, field: string): WarehouseT2GraphAdapterRecord<number> {
  if (value === null || value === undefined) return { raw: null, issues: [] };
  if (typeof value !== "number" || !Number.isFinite(value)) return { raw: null, issues: [{ code: "invalid_graph_field_type", field }] };
  return { raw: value, issues: [] };
}

/**
 * Converts only fields evidenced on the current Graph form. This is transport,
 * not a place to infer source semantics or repair historical records.
 */
export function toWarehouseT2RawHeader(item: WarehouseT2GraphListItem): WarehouseT2GraphAdapterRecord<WarehouseT2RawSalesOrderHeader> {
  const id = readItemId(item);
  const title = readNullableString(item, "Title");
  const customer = readNullableString(item, "cliente");
  if (id.raw === null) return { raw: null, issues: [...id.issues, ...title.issues, ...customer.issues] };
  return { raw: { externalId: id.raw, displayLabel: title.raw, customerName: customer.raw }, issues: [...id.issues, ...title.issues, ...customer.issues] };
}

export function toWarehouseT2RawLine(item: WarehouseT2GraphListItem): WarehouseT2GraphAdapterRecord<WarehouseT2RawSalesOrderLine> {
  const id = readItemId(item);
  const title = readNullableString(item, "Title");
  const customer = readNullableString(item, "cliente");
  const product = readNullableString(item, "Producto0");
  const birdType = readNullableString(item, "Ave");
  const supplier = readNullableString(item, "Proveedor");
  const unit = readNullableString(item, "unidades");
  if (id.raw === null) return { raw: null, issues: [...id.issues, ...title.issues, ...customer.issues, ...product.issues, ...birdType.issues, ...supplier.issues, ...unit.issues] };
  return {
    raw: {
      externalLineId: id.raw,
      displayLabel: title.raw,
      customerName: customer.raw,
      productName: product.raw,
      birdType: birdType.raw,
      supplierName: supplier.raw,
      unit: unit.raw,
      // Semantic quantity mapping is explicitly blocked pending 4A.7. Graph
      // fields exist, but their historical/internal naming is contradictory.
      quantity: null,
      femaleQuantity: null,
      maleQuantity: null,
      presaleQuantity: null,
      presaleFemaleQuantity: null,
      presaleMaleQuantity: null,
    },
    // Legacy producto/granja are deliberately not fallbacks for Producto0/Proveedor.
    issues: [...id.issues, ...title.issues, ...customer.issues, ...product.issues, ...birdType.issues, ...supplier.issues, ...unit.issues],
  };
}

export function adaptWarehouseT2GraphPayload(
  headers: readonly WarehouseT2GraphListItem[],
  details: readonly WarehouseT2GraphListItem[],
): WarehouseT2GraphSalesOrderAdaptation {
  const adaptation: WarehouseT2GraphSalesOrderAdaptation = { headers: [], details: [], adapterIssues: [] };
  for (const item of headers) {
    const result = toWarehouseT2RawHeader(item);
    if (result.raw) adaptation.headers.push(result.raw);
    adaptation.adapterIssues.push(...result.issues);
  }
  for (const item of details) {
    const result = toWarehouseT2RawLine(item);
    if (result.raw) adaptation.details.push(result.raw);
    adaptation.adapterIssues.push(...result.issues);
  }
  return adaptation;
}
