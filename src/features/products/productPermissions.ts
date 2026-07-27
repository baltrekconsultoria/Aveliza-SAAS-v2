import type { AppRole } from "../../types";
import { canManageProducts as checkCanManageProducts, isAdmin as checkIsAdmin } from "../../config/roles";

export function canManageProducts(role?: AppRole | null): boolean {
  return checkCanManageProducts(role);
}

export function canViewProducts(role?: AppRole | null): boolean {
  return true; // Todos los usuarios autenticados pueden ver la lista de productos
}

export function isProductAdmin(role?: AppRole | null): boolean {
  return checkIsAdmin(role);
}
