import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AuthProfile, AuthStatus, AuthUser } from "../../types";
import { createAuthError, normalizeAuthError, type AuthError } from "./authErrors";
import { AuthContext, type AuthContextValue } from "./AuthContext";
import { MockAuthAdapter } from "./MockAuthAdapter";
import { SupabaseAuthAdapter } from "./SupabaseAuthAdapter";
import type { AuthAdapter, AuthMode, AuthSession, AuthSnapshot } from "./authTypes";

interface ProviderState {
  loading: boolean;
  session: AuthSession;
  user: AuthUser | null;
  profile: AuthProfile | null;
  status: AuthStatus;
  error: AuthError | null;
}

const anonymousState: ProviderState = {
  loading: true,
  session: null,
  user: null,
  profile: null,
  status: "anonymous",
  error: null,
};

function getAuthMode(): AuthMode {
  return import.meta.env.VITE_AUTH_MODE === "supabase" ? "supabase" : "mock";
}

function createAdapter(mode: AuthMode): AuthAdapter {
  return mode === "supabase" ? new SupabaseAuthAdapter() : new MockAuthAdapter();
}

function toState(snapshot: AuthSnapshot): ProviderState {
  const error =
    snapshot.status === "provisioning_error" ? createAuthError("provisioning_error")
      : snapshot.status === "provisioning_pending" ? createAuthError("provisioning_pending")
        : snapshot.status === "inactive" ? createAuthError("inactive")
          : null;
  return { loading: false, ...snapshot, error };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const mode = useMemo(getAuthMode, []);
  const adapter = useMemo(() => createAdapter(mode), [mode]);
  const [state, setState] = useState<ProviderState>(anonymousState);
  const operationRef = useRef(0);

  const apply = useCallback(async (operation: () => Promise<AuthSnapshot>) => {
    const operationId = ++operationRef.current;
    try {
      const snapshot = await operation();
      if (operationId !== operationRef.current) return;
      setState(toState(snapshot));
    } catch (error) {
      if (operationId !== operationRef.current) return;
      setState((current) => ({ ...current, loading: false, error: normalizeAuthError(error) }));
      throw error;
    }
  }, []);

  useEffect(() => {
    let disposed = false;
    let unsubscribe: (() => void) | undefined;

    void adapter.subscribe((event) => {
      if (event.type === "password_recovery") {
        operationRef.current += 1;
        setState((current) => ({ ...current, loading: false, status: "password_recovery", error: null }));
      } else if (event.type === "signed_out") {
        operationRef.current += 1;
        setState({ ...anonymousState, loading: false });
      } else {
        void apply(() => adapter.refreshProfile());
      }
    }).then((cleanup) => {
      if (disposed) cleanup();
      else unsubscribe = cleanup;
    }).catch((error) => {
      if (!disposed) setState({ ...anonymousState, loading: false, error: normalizeAuthError(error) });
    });

    void apply(() => adapter.restore()).catch(() => undefined);

    return () => {
      disposed = true;
      operationRef.current += 1;
      unsubscribe?.();
    };
  }, [adapter, apply]);

  const signIn = useCallback(async (email: string, password: string) => {
    await apply(() => adapter.signIn(email, password));
  }, [adapter, apply]);

  const signOut = useCallback(async () => {
    operationRef.current += 1;
    try {
      await adapter.signOut();
      setState({ ...anonymousState, loading: false });
    } catch (error) {
      setState((current) => ({ ...current, loading: false, error: normalizeAuthError(error) }));
      throw error;
    }
  }, [adapter]);

  const sendPasswordReset = useCallback(async (email: string) => {
    try {
      await adapter.sendPasswordReset(email);
      setState((current) => ({ ...current, error: null }));
    } catch (error) {
      setState((current) => ({ ...current, error: normalizeAuthError(error) }));
      throw error;
    }
  }, [adapter]);

  const updatePassword = useCallback(async (password: string) => {
    try {
      await adapter.updatePassword(password);
      await apply(() => adapter.refreshProfile());
    } catch (error) {
      setState((current) => ({ ...current, error: normalizeAuthError(error) }));
      throw error;
    }
  }, [adapter, apply]);

  const refreshProfile = useCallback(async () => {
    await apply(() => adapter.refreshProfile());
  }, [adapter, apply]);

  const value: AuthContextValue = {
    ...state,
    mode,
    role: state.profile?.role ?? null,
    demoUsers: adapter.demoUsers ?? [],
    signIn,
    signOut,
    sendPasswordReset,
    updatePassword,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
