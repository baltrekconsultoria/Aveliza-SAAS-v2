import type { AppRole } from "../types";

const LEGACY_ROLE_MAP: Record<string, AppRole> = {
  administrator: "administrator",
  buyer: "buyer",
  t1_programmer: "t1_programmer",
  driver: "driver",
  qa_viewer: "qa_viewer",
  net09_viewer: "net09_viewer",
  Administrador: "administrator",
  "Usuario Comprador": "buyer",
  "Programador T1": "t1_programmer",
  Chofer: "driver",
  "QA Fase 2 (solo lectura)": "qa_viewer",
};

export function normalizeLegacyRole(role?: string | null): AppRole | null {
  if (!role) return null;
  return LEGACY_ROLE_MAP[role.trim()] ?? null;
}

export function isAdmin(role?: AppRole | null): boolean {
  return role === "administrator";
}

export function isBuyer(role?: AppRole | null): boolean {
  return role === "buyer";
}

export function isProgrammer(role?: AppRole | null): boolean {
  return role === "t1_programmer";
}

export function isDriver(role?: AppRole | null): boolean {
  return role === "driver";
}

export function isQaViewer(role?: AppRole | null): boolean {
  return role === "qa_viewer";
}

export function canAccessModule(
  role?: AppRole | null,
  allowedRoles?: readonly AppRole[]
): boolean {
  if (!role) return false;
  if (isAdmin(role)) return true;
  if (!allowedRoles || allowedRoles.length === 0) return false;
  return allowedRoles.includes(role);
}

export function canManageSuppliers(role?: AppRole | null): boolean {
  return isAdmin(role);
}

export function canManageProducts(role?: AppRole | null): boolean {
  return isAdmin(role);
}

export function canManageRoutes(role?: AppRole | null): boolean {
  return isAdmin(role) || isProgrammer(role);
}

export function canSyncLoad(role?: AppRole | null): boolean {
  return isAdmin(role) || isProgrammer(role) || isDriver(role);
}
