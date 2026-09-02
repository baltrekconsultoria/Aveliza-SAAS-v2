import { isAdmin, isProgrammer } from "../../config/roles";
import type { AuthUser } from "../../types";

export function canViewRoutes(currentUser: AuthUser | null): boolean {
  return isAdmin(currentUser?.role) || isProgrammer(currentUser?.role);
}

export function canCreateRoutes(currentUser: AuthUser | null): boolean {
  return isAdmin(currentUser?.role) || isProgrammer(currentUser?.role);
}

export function canEditRoutes(currentUser: AuthUser | null): boolean {
  return isAdmin(currentUser?.role) || isProgrammer(currentUser?.role);
}

export function canCancelRoutes(currentUser: AuthUser | null): boolean {
  return isAdmin(currentUser?.role) || isProgrammer(currentUser?.role);
}

export function canAnnulRoutes(currentUser: AuthUser | null): boolean {
  return isAdmin(currentUser?.role) || isProgrammer(currentUser?.role);
}
