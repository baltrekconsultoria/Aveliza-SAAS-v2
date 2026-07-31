import {
  isAdmin,
  isBuyer,
  isProgrammer,
} from "../../config/roles";
import type { AuthUser } from "../../types";

export type PurchaseOrderProjection =
  | "commercial"
  | "operational"
  | "none";

export function purchaseOrderProjectionForUser(
  currentUser: AuthUser | null,
): PurchaseOrderProjection {
  if (isBuyer(currentUser?.role)) return "commercial";
  if (isAdmin(currentUser?.role) || isProgrammer(currentUser?.role)) {
    return "operational";
  }
  return "none";
}

export function canViewPurchaseOrders(currentUser: AuthUser | null): boolean {
  return purchaseOrderProjectionForUser(currentUser) !== "none";
}

export function canViewPurchaseOrderLogistics(
  currentUser: AuthUser | null,
): boolean {
  return purchaseOrderProjectionForUser(currentUser) === "operational";
}

export function canUsePurchaseOrderCommercialActions(): boolean {
  return false;
}

export function canUsePurchaseOrderLogisticsActions(): boolean {
  return false;
}
