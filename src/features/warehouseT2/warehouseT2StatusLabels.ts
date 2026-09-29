import type { PurchaseOrderOperationalStatus } from "../../types/purchaseOrdersCloud";
import type { RouteOperationalStatus } from "../../types/routesCloud";

const PURCHASE_ORDER_STATUS_LABELS: Record<PurchaseOrderOperationalStatus, string> = {
  unrouted: "Sin ruta",
  scheduled: "Programado",
  partial: "Parcial",
  completed: "Completado",
  cancelled: "Cancelado",
};

const ROUTE_STATUS_LABELS: Record<RouteOperationalStatus, string> = {
  scheduled: "Programada",
  moving: "En movimiento",
  at_farm: "En granja",
  loading: "En carga",
  completed: "Completada",
  cancelled: "Cancelada",
  annulled: "Anulada",
};

/** Visual-only status labels for Warehouse T2; domain values remain unchanged. */
export function warehouseT2PurchaseOrderStatusLabel(status: PurchaseOrderOperationalStatus): string {
  return PURCHASE_ORDER_STATUS_LABELS[status];
}

/** Visual-only status labels for Warehouse T2; domain values remain unchanged. */
export function warehouseT2RouteStatusLabel(status: RouteOperationalStatus): string {
  return ROUTE_STATUS_LABELS[status];
}
