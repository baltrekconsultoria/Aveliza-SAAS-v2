import type { Session } from "@supabase/supabase-js";
import type { AppRole, AuthProfile, AuthStatus, AuthUser } from "../../types";

export type AuthMode = "mock" | "supabase";

export interface MockAuthSession {
  provider: "mock";
  userId: string;
}

export type AuthSession = Session | MockAuthSession | null;

export interface AuthSnapshot {
  session: AuthSession;
  user: AuthUser | null;
  profile: AuthProfile | null;
  role: AppRole | null;
  status: AuthStatus;
}

export interface AuthAdapterEvent {
  type: "session_changed" | "signed_out" | "password_recovery";
}

export interface AuthAdapter {
  readonly mode: AuthMode;
  readonly demoUsers?: readonly AuthUser[];
  restore(): Promise<AuthSnapshot>;
  signIn(email: string, password: string): Promise<AuthSnapshot>;
  signOut(): Promise<void>;
  sendPasswordReset(email: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
  refreshProfile(): Promise<AuthSnapshot>;
  subscribe(listener: (event: AuthAdapterEvent) => void): Promise<() => void>;
}
