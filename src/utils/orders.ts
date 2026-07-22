import { PurchaseOrder, Route } from "../types";
import { getRouteTotalProgrammed } from "./routes";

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
