import { UserRole } from "../types";

export function isAdmin(role?: UserRole | string | null): boolean {
  return role === "Administrador";
}

export function isBuyer(role?: UserRole | string | null): boolean {
  return role === "Usuario Comprador";
}

export function isProgrammer(role?: UserRole | string | null): boolean {
  return role === "Programador T1";
}

export function isDriver(role?: UserRole | string | null): boolean {
  return role === "Chofer";
}

export function canAccessModule(
  role?: UserRole | string | null,
  allowedRoles?: UserRole[] | string[]
): boolean {
  if (!role) return false;
  if (isAdmin(role)) return true;
  if (!allowedRoles || allowedRoles.length === 0) return false;
  return allowedRoles.includes(role);
}

export function canManageSuppliers(role?: UserRole | string | null): boolean {
  return isAdmin(role);
}

export function canManageProducts(role?: UserRole | string | null): boolean {
  return isAdmin(role);
}

export function canManageRoutes(role?: UserRole | string | null): boolean {
  return isAdmin(role) || isProgrammer(role);
}

export function canSyncLoad(role?: UserRole | string | null): boolean {
  return isAdmin(role) || isProgrammer(role) || isDriver(role);
}
