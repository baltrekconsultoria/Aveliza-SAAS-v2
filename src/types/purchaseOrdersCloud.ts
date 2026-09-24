export type PurchaseOrderOperationalStatus =
  | "unrouted"
  | "scheduled"
  | "partial"
  | "completed"
  | "cancelled";

export type PurchaseOrderSyncStatus =
  | "pending"
  | "synchronized"
  | "resync_required";

export type PurchaseOrderCurrencyCode = "PEN";

export interface PurchaseOrderItem {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  configuredMinWeight: number;
  configuredMaxWeight: number;
  crates: number;
  birdsPerCrate: number;
  requestedMinWeight: number;
  requestedMaxWeight: number;
  pricePerKg: number | null;
  referenceAmount: number | null;
  displayOrder: number;
}

export interface CommercialPurchaseOrder {
  supabaseId: string;
  code: string;
  dispatchDate: string;
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  purchasingCompanyId: string | null;
  purchasingCompanyCode: string | null;
  purchasingCompanyName: string | null;
  currencyCode: PurchaseOrderCurrencyCode;
  operationalStatus: PurchaseOrderOperationalStatus;
  commercialVersion: number;
  syncedCommercialVersion: number;
  syncStatus: PurchaseOrderSyncStatus;
  cancellationReason: string | null;
  cancelledAt: string | null;
  createdAt: string;
  createdBy: string | null;
  updatedAt: string;
  updatedBy: string | null;
  items: PurchaseOrderItem[];
  totalCrates: number;
  referenceTotal: number | null;
  itemCount: number;
  hasRoutes: boolean;
}

export interface PurchaseOrderItemCoverage {
  purchaseOrderItemId: string;
  orderedCrates: number;
  effectiveCoveredCrates: number;
  pendingEffectiveCrates: number;
  confirmedAssignedCrates: number;
  confirmedActualCrates: number;
  collectionVarianceCrates: number;
}

export interface OperationalPurchaseOrder extends CommercialPurchaseOrder {
  farmId: string | null;
  farmCode: string | null;
  farmName: string | null;
  farmZone: string | null;
  carrierId: string | null;
  carrierCode: string | null;
  carrierName: string | null;
  destination: string | null;
  synchronizedAt: string | null;
  synchronizedBy: string | null;
  cancelledBy: string | null;
  itemCoverage: PurchaseOrderItemCoverage[];
  effectiveCoveredCratesTotal: number;
  pendingEffectiveCratesTotal: number;
  confirmedAssignedCratesTotal: number;
  confirmedActualCratesTotal: number;
  collectionVarianceCratesTotal: number;
}

export interface CreatePurchaseOrderItemInput {
  productId: string;
  crates: number;
  birdsPerCrate: number;
  requestedMinWeight: number;
  requestedMaxWeight: number;
  pricePerKg: number;
  displayOrder: number;
}

export interface UpdatePurchaseOrderItemInput
  extends CreatePurchaseOrderItemInput {
  id?: string;
}

export interface CreatePurchaseOrderCommercialInput {
  dispatchDate: string;
  supplierId: string;
  purchasingCompanyId: string;
  items: CreatePurchaseOrderItemInput[];
}

export interface UpdatePurchaseOrderCommercialInput {
  purchaseOrderId: string;
  expectedCommercialVersion: number;
  dispatchDate: string;
  supplierId: string;
  items: UpdatePurchaseOrderItemInput[];
}

export interface AssignPurchaseOrderPurchasingCompanyInput {
  purchaseOrderId: string;
  purchasingCompanyId: string;
}

export interface UpdatePurchaseOrderLogisticsInput {
  purchaseOrderId: string;
  expectedCommercialVersion: number;
  farmId: string | null;
  carrierId: string | null;
  destination: string | null;
}

/** Reference-only: the last price_per_kg negotiated with a supplier for a product. Never a validation rule. */
export interface PurchaseOrderLatestSupplierProductPrice {
  supplierId: string;
  productId: string;
  lastPricePerKg: number;
  sourcePurchaseOrderId: string;
  sourcePurchaseOrderCode: string;
  sourceDate: string;
}
