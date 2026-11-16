import { listOperationalPurchaseOrders, getOperationalPurchaseOrder } from "../purchaseOrders/purchaseOrdersRepository";
import type { OperationalPurchaseOrder } from "../../types/purchaseOrdersCloud";
import type { PurchasesDemoSource } from "./warehouseT2DemoSourcesSource";

export interface PurchaseT1Repository {
  list(): Promise<OperationalPurchaseOrder[]>;
  detail(id: string): Promise<OperationalPurchaseOrder>;
}
export const purchaseT1Repository: PurchaseT1Repository = { list: listOperationalPurchaseOrders, detail: getOperationalPurchaseOrder };
/** T1 validates the entire response atomically. */
export function createPurchaseT1Source(repository: PurchaseT1Repository = purchaseT1Repository): PurchasesDemoSource {
  return { provenance: "real", system: "Compras T1", async read() {
    const orders = await repository.list();
    const diagnostics: string[] = [];
    for (const order of orders) {
      if (orders.filter(x => x.supabaseId === order.supabaseId).length > 1) diagnostics.push("ID de compra repetido");
      for (const item of order.items) {
        if (order.items.filter(x => x.id === item.id).length > 1) diagnostics.push("ID de línea repetido");
        if (!order.itemCoverage.some(x => x.purchaseOrderItemId === item.id)) diagnostics.push("Cobertura no disponible");
      }
    }
    return { data: orders, completeness: "complete", diagnostics };
  }};
}
