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

export interface PurchaseOrderAccess {
  projection: PurchaseOrderProjection;
  commercialReadEnabled: boolean;
  operationalReadEnabled: boolean;
  commercialMutationsEnabled: boolean;
  commercialCatalogsEnabled: boolean;
}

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

export function canUsePurchaseOrderCommercialActions(
  currentUser: AuthUser | null,
): boolean {
  return isAdmin(currentUser?.role) || isBuyer(currentUser?.role);
}

export function purchaseOrderAccessForUser(
  currentUser: AuthUser | null,
): PurchaseOrderAccess {
  const projection = purchaseOrderProjectionForUser(currentUser);
  const commercialMutationsEnabled =
    canUsePurchaseOrderCommercialActions(currentUser);
  return {
    projection,
    commercialReadEnabled: projection === "commercial",
    operationalReadEnabled: projection === "operational",
    commercialMutationsEnabled,
    commercialCatalogsEnabled: commercialMutationsEnabled,
  };
}

export function canUsePurchaseOrderLogisticsActions(): boolean {
  return false;
}
