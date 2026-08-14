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
  const [signedOut, setSignedOut] = useState(false);
  const operationRef = useRef(0);
  const signingOutRef = useRef(false);
  // `loading` is one-way: true only until the initial auth bootstrap
  // resolves once. Every consumer (route guards, App's own top-level gate)
  // treats `loading` as "still initializing", so once this flips true→false
  // it must never flip back to true for a background event (TOKEN_REFRESHED,
  // a duplicate SIGNED_IN, USER_UPDATED) — doing so unmounts the whole
  // authenticated tree, closing any open modal and discarding unsaved form
  // state, purely because a background tab regained focus and Supabase
  // silently refreshed the access token.
  const hasBootstrappedRef = useRef(false);

  const apply = useCallback(async (operation: () => Promise<AuthSnapshot>) => {
    const operationId = ++operationRef.current;
    setState({ ...anonymousState, loading: true });

    try {
      const snapshot = await operation();
      if (operationId !== operationRef.current) return;
      hasBootstrappedRef.current = true;
      setState(toState(snapshot));
    } catch (error) {
      if (operationId !== operationRef.current) return;
      hasBootstrappedRef.current = true;
      setState({
        ...anonymousState,
        loading: false,
        error: normalizeAuthError(error),
      });
      throw error;
    }
  }, []);

  // Background counterpart of `apply`: used for every auth event once the
  // app already has an initial session resolved. Never resets to
  // `anonymousState`/`loading: true` first, so the mounted UI is never torn
  // down. A transient failure (e.g. the CORS/network blip Supabase's own
  // refresh retry can hit right when a tab regains foreground) is logged and
  // otherwise ignored — the current session/user stays exactly as-is. The
  // only way to actually end the session is a real SIGNED_OUT event.
  const applyBackground = useCallback(async (operation: () => Promise<AuthSnapshot>) => {
    const operationId = ++operationRef.current;
    try {
      const snapshot = await operation();
      if (operationId !== operationRef.current) return;
      setState(toState(snapshot));
    } catch (error) {
      if (operationId !== operationRef.current) return;
      console.warn(
        "[auth] background session refresh failed transiently; keeping current session mounted.",
        error,
      );
    }
  }, []);

  useEffect(() => {
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;

    const cancelScheduledRefresh = () => {
      if (refreshTimer !== undefined) {
        clearTimeout(refreshTimer);
        refreshTimer = undefined;
      }
    };

    const scheduleProfileRefresh = () => {
      cancelScheduledRefresh();
      refreshTimer = setTimeout(() => {
        refreshTimer = undefined;
        if (disposed || signingOutRef.current) return;
        // Only the very first resolution may reset to anonymous+loading; a
        // background tab-focus refresh after that reuses applyBackground so
        // the mounted UI is never unmounted mid-edit.
        const runner = hasBootstrappedRef.current ? applyBackground : apply;
        void runner(() => adapter.refresh()).catch(() => undefined);
      }, 0);
    };

    void adapter.subscribe((event) => {
      if (event.type === "password_recovery") {
        cancelScheduledRefresh();
        operationRef.current += 1;
        hasBootstrappedRef.current = true;
        setState({
          ...anonymousState,
          loading: false,
          status: "password_recovery",
        });
      } else if (event.type === "signed_out") {
        cancelScheduledRefresh();
        operationRef.current += 1;
        hasBootstrappedRef.current = true;
        setSignedOut(true);
        setState({ ...anonymousState, loading: false });
      } else if (!signingOutRef.current) {
        scheduleProfileRefresh();
      }
    }).then((cleanup) => {
      if (disposed) cleanup();
      else unsubscribe = cleanup;
    }).catch((error) => {
      if (!disposed) {
        hasBootstrappedRef.current = true;
        setState({ ...anonymousState, loading: false, error: normalizeAuthError(error) });
      }
    });

    void apply(() => adapter.restore()).catch(() => undefined);

    return () => {
      disposed = true;
      cancelScheduledRefresh();
      operationRef.current += 1;
      unsubscribe?.();
    };
  }, [adapter, apply, applyBackground]);

  const signIn = useCallback(async (email: string, password: string) => {
    signingOutRef.current = false;
    await apply(() => adapter.signIn(email, password));
    setSignedOut(false);
  }, [adapter, apply]);

  const signOut = useCallback(async () => {
    signingOutRef.current = true;
    setSignedOut(true);
    operationRef.current += 1;
    setState({ ...anonymousState, loading: false });

    try {
      await adapter.signOut();
      signingOutRef.current = false;
      operationRef.current += 1;
      setState({ ...anonymousState, loading: false });
    } catch (error) {
      operationRef.current += 1;
      setState({
        ...anonymousState,
        loading: false,
        error: normalizeAuthError(error),
      });
      throw error;
    }
  }, [adapter]);

  const requestPasswordRecovery = useCallback(async (email: string) => {
    try {
      await adapter.requestPasswordRecovery(email);
      setState((current) => ({ ...current, error: null }));
    } catch (error) {
      setState((current) => ({ ...current, error: normalizeAuthError(error) }));
      throw error;
    }
  }, [adapter]);

  const updatePassword = useCallback(async (password: string) => {
    try {
      await adapter.updatePassword(password);
      await apply(() => adapter.refresh());
    } catch (error) {
      setState((current) => ({ ...current, error: normalizeAuthError(error) }));
      throw error;
    }
  }, [adapter, apply]);

  const refreshProfile = useCallback(async () => {
    if (signingOutRef.current) return;
    await apply(() => adapter.refresh());
  }, [adapter, apply]);

  const value: AuthContextValue = {
    ...state,
    mode,
    role: state.profile?.role ?? null,
    signedOut,
    demoUsers: adapter.demoUsers ?? [],
    signIn,
    signOut,
    requestPasswordRecovery,
    updatePassword,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
