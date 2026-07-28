import { normalizeLegacyRole, STORAGE_KEYS } from "../../config";
import type { AuthProfile, AuthUser } from "../../types";
import { readStorage, removeStorage, writeStorage } from "../../utils";
import { createAuthError } from "./authErrors";
import type { AuthAdapter, AuthAdapterEvent, AuthSnapshot } from "./authTypes";

type LegacyMockUser = Omit<AuthUser, "role"> & { role: string };

const legacyMockUsers: LegacyMockUser[] = [
  { id: "USR-001", name: "Admin User", email: "admin@aveliza.com", role: "Administrador", avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=faces" },
  { id: "USR-002", name: "Comprador MP", email: "compras@aveliza.com", role: "Usuario Comprador", avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop&crop=faces" },
  { id: "USR-003", name: "Programador T1", email: "programador@aveliza.com", role: "Programador T1", avatar: "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=100&h=100&fit=crop&crop=faces" },
  { id: "USR-004", name: "Carlos Huamán", email: "chofer@aveliza.com", role: "Chofer", avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&h=100&fit=crop&crop=faces" },
];

function normalizeMockUser(user: LegacyMockUser): AuthUser {
  const role = normalizeLegacyRole(user.role);
  if (!role) throw new Error(`Rol mock no reconocido: ${user.role}`);
  return { ...user, role };
}

const mockUsers = legacyMockUsers.map(normalizeMockUser);

function readCurrentUser(): AuthUser | null {
  const storedUser = readStorage<unknown>(STORAGE_KEYS.CURRENT_USER, null);
  if (!storedUser || typeof storedUser !== "object") return null;

  const user = storedUser as Record<string, unknown>;
  if (typeof user.id !== "string" || typeof user.email !== "string") return null;

  // CURRENT_USER is persistence for the demo, never an authority source. Restore
  // the canonical user so a stored role, name, or avatar cannot grant access.
  return mockUsers.find((candidate) => candidate.id === user.id && candidate.email === user.email) ?? null;
}

function toSnapshot(user: AuthUser | null): AuthSnapshot {
  if (!user) return { session: null, user: null, profile: null, role: null, status: "anonymous" };

  const profile: AuthProfile = { id: user.id, displayName: user.name, role: user.role, isActive: true };
  return { session: { provider: "mock", userId: user.id }, user, profile, role: user.role, status: "authenticated" };
}

export class MockAuthAdapter implements AuthAdapter {
  readonly mode = "mock" as const;
  readonly demoUsers = mockUsers;

  async restore(): Promise<AuthSnapshot> { return toSnapshot(readCurrentUser()); }

  async signIn(email: string, password: string): Promise<AuthSnapshot> {
    if (!email.trim() || !password.trim()) throw createAuthError("invalid_credentials");
    const user = this.demoUsers.find((candidate) => candidate.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) throw createAuthError("invalid_credentials");
    writeStorage(STORAGE_KEYS.CURRENT_USER, user);
    return toSnapshot(user);
  }

  async signOut(): Promise<void> { removeStorage(STORAGE_KEYS.CURRENT_USER); }
  async requestPasswordRecovery(_email: string): Promise<void> { throw createAuthError("password_reset_unavailable"); }
  async updatePassword(_password: string): Promise<void> { throw createAuthError("password_reset_unavailable"); }
  async refresh(): Promise<AuthSnapshot> { return this.restore(); }
  async subscribe(_listener: (event: AuthAdapterEvent) => void): Promise<() => void> { return () => undefined; }
}
