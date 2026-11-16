import type { DemoPurchase } from "./warehouseT2DemoSourcesModel";
import type { PurchaseOrderItem } from "../../types/purchaseOrdersCloud";

const item = (id: string, productName: string, crates: number, birdsPerCrate: number): PurchaseOrderItem => ({ id, productId: `product-${id}`, productCode: `code-${id}`, productName, crates, birdsPerCrate, configuredMinWeight: 0, configuredMaxWeight: 0, requestedMinWeight: 0, requestedMaxWeight: 0, pricePerKg: null, referenceAmount: null, displayOrder: 0 });
export const DEMO_PURCHASES: readonly DemoPurchase[] = [
  { supabaseId: "purchase-qa-01", code: "COMPRA-QA-01", supplierName: "Proveedor ficticio QA", operationalStatus: "partial", items: [item("purchase-line-01", "Producto ficticio A", 12, 10), item("purchase-line-02", "Producto ficticio B", 0, 0)], itemCoverage: [{ purchaseOrderItemId: "purchase-line-01", orderedCrates: 12, effectiveCoveredCrates: 0, pendingEffectiveCrates: 12, confirmedAssignedCrates: 0, confirmedActualCrates: 0, collectionVarianceCrates: 0 }] },
  { supabaseId: "purchase-qa-empty", code: "COMPRA-QA-VACIA", supplierName: "Proveedor ficticio vacío", operationalStatus: "unrouted", items: [], itemCoverage: [] },
];
