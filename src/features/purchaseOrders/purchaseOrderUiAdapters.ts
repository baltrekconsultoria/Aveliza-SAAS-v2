import type {
  CommercialPurchaseOrder,
  OperationalPurchaseOrder,
  PurchaseOrderOperationalStatus,
  PurchaseOrderSyncStatus,
} from "../../types/purchaseOrdersCloud";

const penFormatter = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const statusLabels: Record<PurchaseOrderOperationalStatus, string> = {
  unrouted: "Sin ruta",
  scheduled: "Programado",
  partial: "Parcial",
  completed: "Completado",
  cancelled: "Cancelado",
};

const syncStatusLabels: Record<PurchaseOrderSyncStatus, string> = {
  pending: "Pendiente",
  synchronized: "Sincronizado",
  resync_required: "Requiere resincronización",
};

export function isOperationalPurchaseOrder(
  order: CommercialPurchaseOrder,
): order is OperationalPurchaseOrder {
  return "farmId" in order;
}

export function formatPurchaseOrderDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatPen(value: number): string {
  return penFormatter.format(value);
}

export function purchaseOrderStatusLabel(
  status: PurchaseOrderOperationalStatus,
): string {
  return statusLabels[status];
}

export function purchaseOrderSyncStatusLabel(
  status: PurchaseOrderSyncStatus,
): string {
  return syncStatusLabels[status];
}

export function purchaseOrderProductSummary(
  order: CommercialPurchaseOrder,
): string {
  const names = order.items.map((item) => item.productName);
  if (names.length <= 2) return names.join(", ");
  return `${names.slice(0, 2).join(", ")} y ${names.length - 2} más`;
}

export function purchaseOrderTotalBirds(
  order: CommercialPurchaseOrder,
): number {
  return order.items.reduce(
    (total, item) => total + item.crates * item.birdsPerCrate,
    0,
  );
}

export function normalizedPurchaseOrderSearch(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es-PE");
}

export function purchaseOrderMatchesSearch(
  order: CommercialPurchaseOrder,
  normalizedSearch: string,
): boolean {
  if (!normalizedSearch) return true;

  const commonValues = [
    order.code,
    order.supplierName,
    ...order.items.map((item) => item.productName),
  ];
  const operationalValues = isOperationalPurchaseOrder(order)
    ? [
        order.farmName ?? "",
        order.carrierName ?? "",
        order.destination ?? "",
      ]
    : [];

  return [...commonValues, ...operationalValues].some((value) =>
    normalizedPurchaseOrderSearch(value).includes(normalizedSearch),
  );
}
