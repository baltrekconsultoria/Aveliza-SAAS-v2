import type { Json } from "../../types/database";
import type {
  CommercialPurchaseOrder,
  AssignPurchaseOrderPurchasingCompanyInput,
  CreatePurchaseOrderCommercialInput,
  CreatePurchaseOrderItemInput,
  OperationalPurchaseOrder,
  PurchaseOrderLatestSupplierProductPrice,
  UpdatePurchaseOrderCommercialInput,
  UpdatePurchaseOrderItemInput,
  UpdatePurchaseOrderLogisticsInput,
} from "../../types/purchaseOrdersCloud";
import {
  isPurchaseOrdersSupabaseMode,
  normalizePurchaseOrderId,
  normalizePurchaseOrderRepositoryError,
  parseCommercialPurchaseOrder,
  parseCommercialPurchaseOrderList,
  parseLatestSupplierProductPrice,
  parseOperationalPurchaseOrder,
  parseOperationalPurchaseOrderList,
  PurchaseOrderRepositoryError,
} from "./purchaseOrderRepositorySupport";

type SupabaseClient = typeof import("../../lib/supabase").supabase;

let clientPromise: Promise<SupabaseClient> | null = null;

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!isPurchaseOrdersSupabaseMode()) {
    throw new PurchaseOrderRepositoryError(
      "unavailable",
      "Pedidos Cloud solo está disponible en modo Supabase.",
    );
  }
  if (!clientPromise) {
    clientPromise = import("../../lib/supabase")
      .then(({ supabase }) => supabase)
      .catch((error: unknown) => {
        clientPromise = null;
        throw error;
      });
  }
  return clientPromise;
}

function trimmed(value: string): string {
  return value.trim();
}

function createItemPayload(item: CreatePurchaseOrderItemInput): Json {
  return {
    product_id: trimmed(item.productId),
    crates: item.crates,
    birds_per_crate: item.birdsPerCrate,
    requested_min_weight: item.requestedMinWeight,
    requested_max_weight: item.requestedMaxWeight,
    price_per_kg: item.pricePerKg,
    display_order: item.displayOrder,
  };
}

function updateItemPayload(item: UpdatePurchaseOrderItemInput): Json {
  const payload: Record<string, Json | undefined> = {
    product_id: trimmed(item.productId),
    crates: item.crates,
    birds_per_crate: item.birdsPerCrate,
    requested_min_weight: item.requestedMinWeight,
    requested_max_weight: item.requestedMaxWeight,
    price_per_kg: item.pricePerKg,
    display_order: item.displayOrder,
  };
  if (item.id !== undefined) payload.id = trimmed(item.id);
  return payload;
}

function createCommercialPayload(
  input: CreatePurchaseOrderCommercialInput,
): Json {
  return {
    dispatch_date: trimmed(input.dispatchDate),
    supplier_id: trimmed(input.supplierId),
    purchasing_company_id: trimmed(input.purchasingCompanyId),
    currency_code: "PEN",
    items: input.items.map(createItemPayload),
  };
}

function updateCommercialPayload(
  input: UpdatePurchaseOrderCommercialInput,
): Json {
  return {
    purchase_order_id: normalizePurchaseOrderId(input.purchaseOrderId),
    expected_commercial_version: input.expectedCommercialVersion,
    dispatch_date: trimmed(input.dispatchDate),
    supplier_id: trimmed(input.supplierId),
    items: input.items.map(updateItemPayload),
  };
}

function assignPurchasingCompanyPayload(
  input: AssignPurchaseOrderPurchasingCompanyInput,
): Json {
  return {
    purchase_order_id: normalizePurchaseOrderId(input.purchaseOrderId),
    purchasing_company_id: trimmed(input.purchasingCompanyId),
  };
}

function updateLogisticsPayload(
  input: UpdatePurchaseOrderLogisticsInput,
): Json {
  const destination = input.destination?.trim() || null;
  return {
    purchase_order_id: normalizePurchaseOrderId(input.purchaseOrderId),
    expected_commercial_version: input.expectedCommercialVersion,
    farm_id: input.farmId === null ? null : trimmed(input.farmId),
    carrier_id: input.carrierId === null ? null : trimmed(input.carrierId),
    destination,
  };
}

function noDetailResult(): never {
  throw new PurchaseOrderRepositoryError(
    "no_result",
    "El pedido solicitado no existe.",
  );
}

export async function listCommercialPurchaseOrders(): Promise<
  CommercialPurchaseOrder[]
> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc(
      "purchase_order_commercial_list",
    );
    if (error) throw error;
    return parseCommercialPurchaseOrderList(data);
  } catch (error) {
    throw normalizePurchaseOrderRepositoryError(error);
  }
}

export async function getCommercialPurchaseOrder(
  purchaseOrderId: string,
): Promise<CommercialPurchaseOrder> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc(
      "purchase_order_commercial_detail",
      { p_purchase_order_id: normalizePurchaseOrderId(purchaseOrderId) },
    );
    if (error) throw error;
    if (data === null) noDetailResult();
    return parseCommercialPurchaseOrder(data);
  } catch (error) {
    throw normalizePurchaseOrderRepositoryError(error);
  }
}

export async function listOperationalPurchaseOrders(): Promise<
  OperationalPurchaseOrder[]
> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc(
      "purchase_order_operational_list",
    );
    if (error) throw error;
    return parseOperationalPurchaseOrderList(data);
  } catch (error) {
    throw normalizePurchaseOrderRepositoryError(error);
  }
}

export async function getOperationalPurchaseOrder(
  purchaseOrderId: string,
): Promise<OperationalPurchaseOrder> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc(
      "purchase_order_operational_detail",
      { p_purchase_order_id: normalizePurchaseOrderId(purchaseOrderId) },
    );
    if (error) throw error;
    if (data === null) noDetailResult();
    return parseOperationalPurchaseOrder(data);
  } catch (error) {
    throw normalizePurchaseOrderRepositoryError(error);
  }
}

export async function createCommercialPurchaseOrder(
  input: CreatePurchaseOrderCommercialInput,
): Promise<CommercialPurchaseOrder> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc(
      "create_purchase_order_commercial",
      { p_payload: createCommercialPayload(input) },
    );
    if (error) throw error;
    return parseCommercialPurchaseOrder(data);
  } catch (error) {
    throw normalizePurchaseOrderRepositoryError(error);
  }
}

export async function updateCommercialPurchaseOrder(
  input: UpdatePurchaseOrderCommercialInput,
): Promise<CommercialPurchaseOrder> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc(
      "update_purchase_order_commercial",
      { p_payload: updateCommercialPayload(input) },
    );
    if (error) throw error;
    return parseCommercialPurchaseOrder(data);
  } catch (error) {
    throw normalizePurchaseOrderRepositoryError(error);
  }
}

/** One-way remediation for legacy orders whose purchasing-company tuple is NULL. */
export async function assignPurchaseOrderPurchasingCompany(
  input: AssignPurchaseOrderPurchasingCompanyInput,
): Promise<CommercialPurchaseOrder> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc(
      "assign_purchase_order_purchasing_company",
      { p_payload: assignPurchasingCompanyPayload(input) },
    );
    if (error) throw error;
    return parseCommercialPurchaseOrder(data);
  } catch (error) {
    throw normalizePurchaseOrderRepositoryError(error);
  }
}

export async function updatePurchaseOrderLogistics(
  input: UpdatePurchaseOrderLogisticsInput,
): Promise<OperationalPurchaseOrder> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc(
      "update_purchase_order_logistics",
      { p_payload: updateLogisticsPayload(input) },
    );
    if (error) throw error;
    return parseOperationalPurchaseOrder(data);
  } catch (error) {
    throw normalizePurchaseOrderRepositoryError(error);
  }
}

/**
 * Reference only for the commercial form (Administrator/Buyer): the last
 * price_per_kg negotiated with `supplierId` for `productId`, or null when
 * there is no history. Never throws for a merely-missing combination; the
 * RPC itself enforces the administrator/buyer role gate.
 */
export async function getLatestSupplierProductPrice(
  supplierId: string,
  productId: string,
): Promise<PurchaseOrderLatestSupplierProductPrice | null> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc(
      "purchase_order_latest_supplier_product_price",
      { p_supplier_id: trimmed(supplierId), p_product_id: trimmed(productId) },
    );
    if (error) throw error;
    return parseLatestSupplierProductPrice(data);
  } catch (error) {
    throw normalizePurchaseOrderRepositoryError(error);
  }
}
