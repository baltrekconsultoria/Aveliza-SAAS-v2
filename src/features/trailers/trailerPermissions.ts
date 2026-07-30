import { isAdmin, isProgrammer } from "../../config/roles";
import type { AuthUser } from "../../types";

export function canManageTrailers(
  currentUser: AuthUser | null,
): boolean {
  return (
    isAdmin(currentUser?.role) ||
    isProgrammer(currentUser?.role)
  );
}
