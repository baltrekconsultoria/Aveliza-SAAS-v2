import type {
  CommercialPurchaseOrder,
  OperationalPurchaseOrder,
  PurchaseOrderOperationalStatus,
  PurchaseOrderSyncStatus,
} from "../../types/purchaseOrdersCloud";
import { sortByProductPriority } from "../products/productPriorityOrder";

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

const statusClasses: Record<PurchaseOrderOperationalStatus, string> = {
  unrouted: "border-slate-700 bg-slate-800 text-slate-300",
  scheduled: "border-emerald-500/20 bg-emerald-500/15 text-emerald-400",
  partial: "border-amber-500/20 bg-amber-500/15 text-amber-400",
  completed: "border-blue-500/20 bg-blue-500/15 text-blue-400",
  cancelled: "border-red-500/20 bg-red-500/15 text-red-400",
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

// Local calendar date (not UTC), matching the pattern already used for
// fleet assignment "vigente" comparisons (fleetAssignmentUiAdapters.ts).
// Purchase Order dispatch_date is a plain date with no time component, so
// comparing it against the browser's local calendar day (rather than a UTC
// day, which can be off by one near midnight) is what "Hoy"/"Mañana" mean
// operationally to a user in Peru.
export function purchaseOrderTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addIsoDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(year, month - 1, day + days);
  const nextYear = date.getFullYear();
  const nextMonth = String(date.getMonth() + 1).padStart(2, "0");
  const nextDay = String(date.getDate()).padStart(2, "0");
  return `${nextYear}-${nextMonth}-${nextDay}`;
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

export function purchaseOrderStatusClasses(
  status: PurchaseOrderOperationalStatus,
): string {
  return statusClasses[status];
}

export function purchaseOrderSyncStatusLabel(
  status: PurchaseOrderSyncStatus,
): string {
  return syncStatusLabels[status];
}

export function purchaseOrderProductSummary(
  order: CommercialPurchaseOrder,
): string {
  const names = sortByProductPriority(order.items, (item) => item.productName).map(
    (item) => item.productName,
  );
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
    order.purchasingCompanyName ?? "",
    order.purchasingCompanyCode ?? "",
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
