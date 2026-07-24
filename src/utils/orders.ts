import { PurchaseOrder, Route, ProductLine } from "../types";
import { getRouteTotalProgrammed } from "./routes";

export interface CalculateReferenceAmountParams {
  jabas?: number;
  density?: number;
  selectedWeightMin?: number;
  pricePerKg?: number;
}

export function calculateReferenceAmount(params: CalculateReferenceAmountParams): number {
  const { jabas, density, selectedWeightMin, pricePerKg } = params || {};
  const j = Number(jabas);
  const d = Number(density);
  const w = Number(selectedWeightMin);
  const p = Number(pricePerKg);

  if (
    isNaN(j) || j <= 0 ||
    isNaN(d) || d <= 0 ||
    isNaN(w) || w <= 0 ||
    isNaN(p) || p < 0
  ) {
    return 0;
  }

  const raw = j * d * w * p;
  if (isNaN(raw) || !isFinite(raw)) return 0;
  return Math.round(raw * 100) / 100;
}

export function getOrderReferenceTotal(order?: Partial<PurchaseOrder> | null): number {
  if (!order || !Array.isArray(order.products)) return 0;
  return order.products.reduce((sum, line: ProductLine) => {
    return (
      sum +
      calculateReferenceAmount({
        jabas: line.jabas || line.requested || 0,
        density: line.density,
        selectedWeightMin: line.selectedWeightMin ?? line.selectedWeight ?? 0,
        pricePerKg: line.price,
      })
    );
  }, 0);
}

export function getOrderTotalJabas(order: PurchaseOrder): number {
  if (!order || !order.products) return 0;
  return order.products.reduce((acc, p) => acc + (p.jabas || p.requested || 0), 0);
}

export function getOrderAssignedJabasGlobal(orderId: string, routesList: Route[]): number {
  if (!Array.isArray(routesList)) return 0;
  return routesList
    .filter((r) => r.orderId === orderId)
    .reduce((sum, r) => sum + getRouteTotalProgrammed(r), 0);
}

export function getOrderPendingJabasGlobal(orderId: string, routesList: Route[], ordersList: PurchaseOrder[]): number {
  if (!Array.isArray(ordersList)) return 0;
  const order = ordersList.find((o) => o.id === orderId);
  if (!order) return 0;
  const totalRequested = order.products.reduce((sum, p) => sum + (p.jabas || 0), 0);
  const totalAssigned = getOrderAssignedJabasGlobal(orderId, routesList);
  return Math.max(0, totalRequested - totalAssigned);
}
