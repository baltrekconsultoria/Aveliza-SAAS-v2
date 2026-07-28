import { createContext, useContext } from "react";
import type { AppRole, AuthProfile, AuthStatus, AuthUser } from "../../types";
import type { AuthError } from "./authErrors";
import type { AuthMode, AuthSession } from "./authTypes";

export interface AuthContextValue {
  loading: boolean;
  mode: AuthMode;
  session: AuthSession;
  user: AuthUser | null;
  profile: AuthProfile | null;
  role: AppRole | null;
  status: AuthStatus;
  error: AuthError | null;
  signedOut: boolean;
  demoUsers: readonly AuthUser[];
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  requestPasswordRecovery(email: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
  refreshProfile(): Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth debe utilizarse dentro de AuthProvider.");
  return context;
}
