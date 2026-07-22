import { UserRole } from "../../types";
import { canManageProducts as checkCanManageProducts, isAdmin as checkIsAdmin } from "../../config/roles";

export function canManageProducts(role?: UserRole | string | null): boolean {
  return checkCanManageProducts(role);
}

export function canViewProducts(role?: UserRole | string | null): boolean {
  return true; // Todos los usuarios autenticados pueden ver la lista de productos
}

export function isProductAdmin(role?: UserRole | string | null): boolean {
  return checkIsAdmin(role);
}
