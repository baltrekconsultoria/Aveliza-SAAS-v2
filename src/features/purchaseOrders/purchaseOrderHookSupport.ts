import { PurchaseOrderRepositoryError } from "./purchaseOrderRepositorySupport";

export type PurchaseOrderLoadStatus =
  | "idle"
  | "loading"
  | "success"
  | "error";

export type PurchaseOrderMutationStatus =
  | "idle"
  | "loading"
  | "success"
  | "error";

export interface PurchaseOrderHookOptions {
  enabled?: boolean;
}

interface PurchaseOrderEntity {
  supabaseId: string;
}

export interface SequencedPurchaseOrder<T extends PurchaseOrderEntity> {
  order: T;
  sequence: number;
  listGeneration: number;
}

export function replacePurchaseOrderById<T extends PurchaseOrderEntity>(
  orders: T[],
  confirmedOrder: T,
): T[] {
  const existingIndex = orders.findIndex(
    (order) => order.supabaseId === confirmedOrder.supabaseId,
  );
  if (existingIndex < 0) return orders;

  const nextOrders = [...orders];
  nextOrders[existingIndex] = confirmedOrder;
  return nextOrders;
}

export function mergePurchaseOrderListWithConfirmedEntities<
  T extends PurchaseOrderEntity,
>(
  incomingOrders: T[],
  listStartSequence: number,
  listGeneration: number,
  latestConfirmedById: ReadonlyMap<string, SequencedPurchaseOrder<T>>,
): T[] {
  let mergedOrders: T[] | null = null;

  incomingOrders.forEach((incomingOrder, index) => {
    const confirmed = latestConfirmedById.get(incomingOrder.supabaseId);
    if (
      !confirmed ||
      confirmed.listGeneration !== listGeneration ||
      confirmed.sequence <= listStartSequence ||
      confirmed.order === incomingOrder
    ) {
      return;
    }
    if (!mergedOrders) mergedOrders = [...incomingOrders];
    mergedOrders[index] = confirmed.order;
  });

  return mergedOrders ?? incomingOrders;
}

export function normalizePurchaseOrderHookError(
  error: unknown,
): PurchaseOrderRepositoryError {
  if (error instanceof PurchaseOrderRepositoryError) return error;
  return new PurchaseOrderRepositoryError(
    "unknown",
    "No fue posible completar la operación de Pedidos.",
  );
}

export function purchaseOrderHookUnavailableError(): PurchaseOrderRepositoryError {
  return new PurchaseOrderRepositoryError(
    "unavailable",
    "Pedidos Cloud no está habilitado.",
  );
}

export function purchaseOrderMutationBusyError(): PurchaseOrderRepositoryError {
  return new PurchaseOrderRepositoryError(
    "unknown",
    "Ya hay una mutación de Pedidos en curso.",
  );
}
