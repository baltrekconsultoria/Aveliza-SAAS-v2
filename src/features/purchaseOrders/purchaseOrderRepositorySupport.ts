import type {
  CommercialPurchaseOrder,
  OperationalPurchaseOrder,
  PurchaseOrderItem,
  PurchaseOrderItemCoverage,
  PurchaseOrderLatestSupplierProductPrice,
  PurchaseOrderOperationalStatus,
  PurchaseOrderSyncStatus,
} from "../../types/purchaseOrdersCloud";

export type PurchaseOrderRepositoryErrorCode =
  | "invalid_response" | "invalid_id" | "invalid_dispatch_date"
  | "purchasing_company_already_assigned"
  | "invalid_supplier" | "invalid_purchasing_company" | "invalid_farm" | "farm_supplier_mismatch"
  | "invalid_carrier" | "invalid_destination" | "invalid_currency"
  | "invalid_operational_status" | "invalid_items" | "empty_items"
  | "duplicate_product" | "invalid_product" | "inactive_product"
  | "missing_product_weight_range" | "invalid_crates"
  | "invalid_birds_per_crate" | "invalid_requested_weight"
  | "requested_weight_out_of_range" | "invalid_price_per_kg"
  | "invalid_commercial_version" | "commercial_version_conflict"
  | "logistics_version_conflict" | "already_completed"
  | "already_cancelled" | "locked_by_route_programming"
  | "item_removal_route_immutable"
  | "unauthenticated" | "forbidden"
  | "no_result" | "code_sequence_exhausted" | "connection"
  | "unavailable" | "unknown";

export class PurchaseOrderRepositoryError extends Error {
  constructor(
    public readonly code: PurchaseOrderRepositoryErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "PurchaseOrderRepositoryError";
  }
}

const DOMAIN_CODES: ReadonlySet<string> = new Set<PurchaseOrderRepositoryErrorCode>([
  "invalid_id", "invalid_dispatch_date", "invalid_supplier", "invalid_purchasing_company", "invalid_farm",
  "purchasing_company_already_assigned",
  "farm_supplier_mismatch", "invalid_carrier", "invalid_destination",
  "invalid_currency", "invalid_operational_status", "invalid_items",
  "empty_items", "duplicate_product", "invalid_product", "inactive_product",
  "missing_product_weight_range", "invalid_crates", "invalid_birds_per_crate",
  "invalid_requested_weight", "requested_weight_out_of_range",
  "invalid_price_per_kg", "invalid_commercial_version",
  "commercial_version_conflict", "logistics_version_conflict",
  "already_completed", "already_cancelled", "locked_by_route_programming",
  "item_removal_route_immutable",
  "unauthenticated", "forbidden",
  "no_result", "code_sequence_exhausted",
]);
const OPERATIONAL_STATUSES: ReadonlySet<string> = new Set([
  "unrouted", "scheduled", "partial", "completed", "cancelled",
]);
const SYNC_STATUSES: ReadonlySet<string> = new Set([
  "pending", "synchronized", "resync_required",
]);
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalidResponse(): never {
  throw new PurchaseOrderRepositoryError(
    "invalid_response",
    "Pedidos devolvió una respuesta con formato inválido.",
  );
}

function stringValue(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== "string") invalidResponse();
  return value;
}

function nullableString(
  record: Record<string, unknown>,
  key: string,
): string | null {
  const value = record[key];
  if (value === null) return null;
  if (typeof value === "string") return value;
  return invalidResponse();
}

function purchasingCompanyTuple(record: Record<string, unknown>): {
  id: string | null;
  code: string | null;
  name: string | null;
} {
  const id = nullableString(record, "purchasing_company_id");
  const code = nullableString(record, "purchasing_company_code");
  const name = nullableString(record, "purchasing_company_name");
  const isHistorical = id === null && code === null && name === null;
  const isComplete =
    typeof id === "string" && id.trim() !== "" &&
    typeof code === "string" && code.trim() !== "" &&
    typeof name === "string" && name.trim() !== "";
  if (!isHistorical && !isComplete) invalidResponse();
  return { id, code, name };
}

function cancellationReasonValue(value: string): string {
  const characterCount = Array.from(value).length;
  if (
    characterCount < 1 ||
    characterCount > 500 ||
    value.startsWith(" ") ||
    value.endsWith(" ")
  ) {
    invalidResponse();
  }
  return value;
}

function numberValue(record: Record<string, unknown>, key: string): number {
  const value = record[key];
  if (typeof value !== "number" || !Number.isFinite(value)) invalidResponse();
  return value;
}

function integerValue(record: Record<string, unknown>, key: string): number {
  const value = numberValue(record, key);
  if (!Number.isInteger(value)) invalidResponse();
  return value;
}

function positiveFiniteNumber(
  record: Record<string, unknown>,
  key: string,
): number {
  const value = numberValue(record, key);
  if (value <= 0) invalidResponse();
  return value;
}

function nullablePositiveFiniteNumber(
  record: Record<string, unknown>,
  key: string,
): number | null {
  const value = record[key];
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    invalidResponse();
  }
  return value;
}

function nullableNonNegativeFiniteNumber(
  record: Record<string, unknown>,
  key: string,
): number | null {
  const value = record[key];
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    invalidResponse();
  }
  return value;
}

function booleanValue(record: Record<string, unknown>, key: string): boolean {
  const value = record[key];
  if (typeof value !== "boolean") invalidResponse();
  return value;
}

function positiveInteger(
  record: Record<string, unknown>,
  key: string,
): number {
  const value = integerValue(record, key);
  if (value <= 0) invalidResponse();
  return value;
}

function nonNegativeInteger(
  record: Record<string, unknown>,
  key: string,
): number {
  const value = integerValue(record, key);
  if (value < 0) invalidResponse();
  return value;
}

function birdsPerCrateValue(
  record: Record<string, unknown>,
  key: string,
): number {
  const value = integerValue(record, key);
  if (value < 1 || value > 15) invalidResponse();
  return value;
}

function operationalStatus(
  record: Record<string, unknown>,
): PurchaseOrderOperationalStatus {
  const value = stringValue(record, "operational_status");
  if (!OPERATIONAL_STATUSES.has(value)) invalidResponse();
  return value as PurchaseOrderOperationalStatus;
}

function syncStatus(record: Record<string, unknown>): PurchaseOrderSyncStatus {
  const value = stringValue(record, "sync_status");
  if (!SYNC_STATUSES.has(value)) invalidResponse();
  return value as PurchaseOrderSyncStatus;
}

function parseItem(value: unknown): PurchaseOrderItem {
  if (!isRecord(value)) invalidResponse();
  const configuredMinWeight = positiveFiniteNumber(
    value,
    "configured_min_weight",
  );
  const configuredMaxWeight = positiveFiniteNumber(
    value,
    "configured_max_weight",
  );
  const requestedMinWeight = positiveFiniteNumber(
    value,
    "requested_min_weight",
  );
  const requestedMaxWeight = positiveFiniteNumber(
    value,
    "requested_max_weight",
  );
  if (
    configuredMinWeight > configuredMaxWeight ||
    requestedMinWeight > requestedMaxWeight ||
    requestedMinWeight < configuredMinWeight ||
    requestedMaxWeight > configuredMaxWeight
  ) {
    invalidResponse();
  }
  return {
    id: stringValue(value, "id"),
    productId: stringValue(value, "product_id"),
    productCode: stringValue(value, "product_code"),
    productName: stringValue(value, "product_name"),
    configuredMinWeight,
    configuredMaxWeight,
    crates: positiveInteger(value, "crates"),
    birdsPerCrate: birdsPerCrateValue(value, "birds_per_crate"),
    requestedMinWeight,
    requestedMaxWeight,
    pricePerKg: nullablePositiveFiniteNumber(value, "price_per_kg"),
    referenceAmount: nullableNonNegativeFiniteNumber(value, "reference_amount"),
    displayOrder: nonNegativeInteger(value, "display_order"),
  };
}

function parseItems(value: unknown): PurchaseOrderItem[] {
  if (!Array.isArray(value)) invalidResponse();
  const items = value.map(parseItem);
  for (let index = 1; index < items.length; index += 1) {
    if (items[index - 1].displayOrder >= items[index].displayOrder) {
      invalidResponse();
    }
  }
  return items;
}

export function parseCommercialPurchaseOrder(
  value: unknown,
): CommercialPurchaseOrder {
  if (!isRecord(value)) invalidResponse();
  const currencyCode = stringValue(value, "currency_code");
  if (currencyCode !== "PEN") invalidResponse();
  const items = parseItems(value.items);
  const itemCount = nonNegativeInteger(value, "item_count");
  if (itemCount !== items.length) invalidResponse();
  const currentOperationalStatus = operationalStatus(value);
  const commercialVersion = positiveInteger(value, "commercial_version");
  const syncedCommercialVersion = nonNegativeInteger(
    value,
    "synced_commercial_version",
  );
  const currentSyncStatus = syncStatus(value);
  if (
    syncedCommercialVersion > commercialVersion ||
    (currentSyncStatus === "pending" && syncedCommercialVersion !== 0) ||
    (
      currentSyncStatus === "synchronized" &&
      syncedCommercialVersion !== commercialVersion
    ) ||
    (
      currentSyncStatus === "resync_required" &&
      (
        syncedCommercialVersion === 0 ||
        syncedCommercialVersion >= commercialVersion
      )
    )
  ) {
    invalidResponse();
  }
  const cancellationReason = nullableString(value, "cancellation_reason");
  const purchasingCompany = purchasingCompanyTuple(value);
  const cancelledAt = nullableString(value, "cancelled_at");
  if (currentOperationalStatus === "cancelled") {
    if (cancelledAt === null || cancellationReason === null) invalidResponse();
    cancellationReasonValue(cancellationReason);
  } else if (cancelledAt !== null || cancellationReason !== null) {
    invalidResponse();
  }
  return {
    supabaseId: stringValue(value, "id"),
    code: stringValue(value, "code"),
    dispatchDate: stringValue(value, "dispatch_date"),
    supplierId: stringValue(value, "supplier_id"),
    supplierCode: stringValue(value, "supplier_code"),
    supplierName: stringValue(value, "supplier_name"),
    purchasingCompanyId: purchasingCompany.id,
    purchasingCompanyCode: purchasingCompany.code,
    purchasingCompanyName: purchasingCompany.name,
    currencyCode,
    operationalStatus: currentOperationalStatus,
    commercialVersion,
    syncedCommercialVersion,
    syncStatus: currentSyncStatus,
    cancellationReason,
    cancelledAt,
    createdAt: stringValue(value, "created_at"),
    createdBy: nullableString(value, "created_by"),
    updatedAt: stringValue(value, "updated_at"),
    updatedBy: nullableString(value, "updated_by"),
    items,
    totalCrates: nonNegativeInteger(value, "total_crates"),
    referenceTotal: nullableNonNegativeFiniteNumber(value, "reference_total"),
    itemCount,
    hasRoutes: booleanValue(value, "has_routes"),
  };
}

function parseItemCoverage(value: unknown): PurchaseOrderItemCoverage {
  if (!isRecord(value)) invalidResponse();
  return {
    purchaseOrderItemId: stringValue(value, "purchase_order_item_id"),
    orderedCrates: nonNegativeInteger(value, "ordered_crates"),
    effectiveCoveredCrates: nonNegativeInteger(value, "effective_covered_crates"),
    pendingEffectiveCrates: nonNegativeInteger(value, "pending_effective_crates"),
    confirmedAssignedCrates: nonNegativeInteger(value, "confirmed_assigned_crates"),
    confirmedActualCrates: nonNegativeInteger(value, "confirmed_actual_crates"),
    collectionVarianceCrates: integerValue(value, "collection_variance_crates"),
  };
}

function parseItemCoverageList(value: unknown): PurchaseOrderItemCoverage[] {
  if (!Array.isArray(value)) invalidResponse();
  return value.map(parseItemCoverage);
}

export function parseOperationalPurchaseOrder(
  value: unknown,
): OperationalPurchaseOrder {
  if (!isRecord(value)) invalidResponse();
  const commercialOrder = parseCommercialPurchaseOrder(value);
  const synchronizedAt = nullableString(value, "synchronized_at");
  const synchronizedBy = nullableString(value, "synchronized_by");
  const cancelledBy = nullableString(value, "cancelled_by");
  if (
    (
      commercialOrder.syncedCommercialVersion === 0 &&
      (synchronizedAt !== null || synchronizedBy !== null)
    ) ||
    (
      commercialOrder.syncedCommercialVersion > 0 &&
      (synchronizedAt === null || synchronizedBy === null)
    ) ||
    (
      commercialOrder.operationalStatus === "cancelled" &&
      cancelledBy === null
    ) ||
    (
      commercialOrder.operationalStatus !== "cancelled" &&
      cancelledBy !== null
    )
  ) {
    invalidResponse();
  }
  return {
    ...commercialOrder,
    farmId: nullableString(value, "farm_id"),
    farmCode: nullableString(value, "farm_code"),
    farmName: nullableString(value, "farm_name"),
    farmZone: nullableString(value, "farm_zone"),
    carrierId: nullableString(value, "carrier_id"),
    carrierCode: nullableString(value, "carrier_code"),
    carrierName: nullableString(value, "carrier_name"),
    destination: nullableString(value, "destination"),
    synchronizedAt,
    synchronizedBy,
    cancelledBy,
    itemCoverage: parseItemCoverageList(value.item_coverage),
    effectiveCoveredCratesTotal: nonNegativeInteger(value, "effective_covered_crates_total"),
    pendingEffectiveCratesTotal: nonNegativeInteger(value, "pending_effective_crates_total"),
    confirmedAssignedCratesTotal: nonNegativeInteger(value, "confirmed_assigned_crates_total"),
    confirmedActualCratesTotal: nonNegativeInteger(value, "confirmed_actual_crates_total"),
    collectionVarianceCratesTotal: integerValue(value, "collection_variance_crates_total"),
  };
}

export function parseCommercialPurchaseOrderList(
  value: unknown,
): CommercialPurchaseOrder[] {
  if (!Array.isArray(value)) invalidResponse();
  return value.map(parseCommercialPurchaseOrder);
}

export function parseOperationalPurchaseOrderList(
  value: unknown,
): OperationalPurchaseOrder[] {
  if (!Array.isArray(value)) invalidResponse();
  return value.map(parseOperationalPurchaseOrder);
}

export function parseLatestSupplierProductPrice(
  value: unknown,
): PurchaseOrderLatestSupplierProductPrice | null {
  if (value === null) return null;
  if (!isRecord(value)) invalidResponse();
  return {
    supplierId: stringValue(value, "supplier_id"),
    productId: stringValue(value, "product_id"),
    lastPricePerKg: positiveFiniteNumber(value, "last_price_per_kg"),
    sourcePurchaseOrderId: stringValue(value, "source_purchase_order_id"),
    sourcePurchaseOrderCode: stringValue(value, "source_purchase_order_code"),
    sourceDate: stringValue(value, "source_date"),
  };
}

export function normalizePurchaseOrderId(value: string): string {
  const normalized = value.trim();
  if (!UUID_PATTERN.test(normalized)) {
    throw new PurchaseOrderRepositoryError(
      "invalid_id",
      "El identificador técnico del pedido no es válido.",
    );
  }
  return normalized;
}

export function normalizePurchaseOrderRepositoryError(
  error: unknown,
): PurchaseOrderRepositoryError {
  if (error instanceof PurchaseOrderRepositoryError) return error;
  const record = isRecord(error) ? error : null;
  const message = record && typeof record.message === "string"
    ? record.message
    : "";
  const databaseCode = record && typeof record.code === "string"
    ? record.code
    : "";
  const status = record && typeof record.status === "number"
    ? record.status
    : undefined;
  const match = /^purchase_order\.([a-z_]+)$/.exec(message);
  if (match && DOMAIN_CODES.has(match[1])) {
    const code = match[1] as PurchaseOrderRepositoryErrorCode;
    return new PurchaseOrderRepositoryError(
      code,
      "No fue posible completar la operación de Pedidos.",
    );
  }
  if (status === 401 || /^PGRST30[1-3]$/.test(databaseCode)) {
    return new PurchaseOrderRepositoryError(
      "unauthenticated",
      "Tu sesión no es válida o ha expirado.",
    );
  }
  if (databaseCode === "42501" || status === 403) {
    return new PurchaseOrderRepositoryError(
      "forbidden",
      "No tienes permisos para realizar esta operación.",
    );
  }
  if (databaseCode === "PGRST202") {
    return new PurchaseOrderRepositoryError(
      "unavailable",
      "La operación de Pedidos no está disponible.",
    );
  }
  if (
    /^PGRST00[0-3]$/.test(databaseCode) ||
    /^(?:failed to fetch|fetch failed|network request failed|load failed)$/i.test(
      message,
    ) ||
    /^networkerror(?:\b|:)/i.test(message)
  ) {
    return new PurchaseOrderRepositoryError(
      "connection",
      "No fue posible conectar con Pedidos.",
    );
  }
  return new PurchaseOrderRepositoryError(
    "unknown",
    "No fue posible completar la operación de Pedidos.",
  );
}

export function isPurchaseOrdersSupabaseMode(): boolean {
  return (
    import.meta.env.VITE_AUTH_MODE === "supabase" &&
    Boolean(import.meta.env.VITE_SUPABASE_URL) &&
    Boolean(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
  );
}
