import type { Session, User } from "@supabase/supabase-js";
import type { AppRole, AuthProfile, AuthUser } from "../../types";
import type { AuthAdapter, AuthAdapterEvent, AuthSnapshot } from "./authTypes";
import { readSupabaseProfile } from "./readSupabaseProfile";

type SupabaseClient = typeof import("../../lib/supabase").supabase;

export function isAppRole(role: unknown): role is AppRole {
  return role === "administrator" || role === "buyer" || role === "t1_programmer" || role === "driver" || role === "qa_viewer" || role === "net09_viewer";
}

export class SupabaseAuthAdapter implements AuthAdapter {
  readonly mode = "supabase" as const;
  private clientPromise: Promise<SupabaseClient> | null = null;

  private async getClient(): Promise<SupabaseClient> {
    if (!this.clientPromise) {
      this.clientPromise = import("../../lib/supabase").then(({ supabase }) => supabase);
    }
    return this.clientPromise;
  }

  private toAuthUser(user: User, role: AppRole, displayName?: string | null): AuthUser {
    return {
      id: user.id,
      name: displayName?.trim() || user.email || "Usuario Aveliza",
      email: user.email ?? "",
      role,
    };
  }

  private async resolveUser(user: User, session: Session): Promise<AuthSnapshot> {
    const supabase = await this.getClient();
    const { data, error } = await readSupabaseProfile(supabase, user.id);

    // A failed network/profile lookup is not evidence that an active profile
    // was revoked. Let background refresh preserve the mounted session; an
    // explicit permission denial or a missing profile still closes access.
    if (error && error.code !== '42501' && error.code !== 'PGRST301') throw error;
    if (error || !data) {
      return { session, user: null, profile: null, role: null, status: "provisioning_error" };
    }

    const profile: AuthProfile = {
      id: data.id,
      displayName: data.display_name,
      role: isAppRole(data.role) ? data.role : null,
      isActive: data.is_active,
    };

    if (!profile.isActive) {
      return profile.role
        ? { session, user: this.toAuthUser(user, profile.role, profile.displayName), profile, role: profile.role, status: "inactive" }
        : { session, user: null, profile, role: null, status: "inactive" };
    }

    if (!profile.role) {
      return { session, user: null, profile, role: null, status: "provisioning_pending" };
    }

    return {
      session,
      user: this.toAuthUser(user, profile.role, profile.displayName),
      profile,
      role: profile.role,
      status: "authenticated",
    };
  }

  async restore(): Promise<AuthSnapshot> {
    const supabase = await this.getClient();
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session) {
      return { session: null, user: null, profile: null, role: null, status: "anonymous" };
    }

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError && userError.status !== 401 && userError.status !== 403) throw userError;
    if (userError || !userData.user) {
      return { session: null, user: null, profile: null, role: null, status: "anonymous" };
    }

    const { data: currentSessionData, error: currentSessionError } = await supabase.auth.getSession();
    if (currentSessionError) throw currentSessionError;
    if (
      !currentSessionData.session ||
      currentSessionData.session.user.id !== userData.user.id
    ) {
      return { session: null, user: null, profile: null, role: null, status: "anonymous" };
    }

    return this.resolveUser(userData.user, currentSessionData.session);
  }

  async signIn(email: string, password: string): Promise<AuthSnapshot> {
    const supabase = await this.getClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.session || !data.user) return { session: null, user: null, profile: null, role: null, status: "anonymous" };
    return this.resolveUser(data.user, data.session);
  }

  async signOut(): Promise<void> {
    const supabase = await this.getClient();
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }

  async requestPasswordRecovery(email: string): Promise<void> {
    const supabase = await this.getClient();
    const redirectTo = `${window.location.origin}/reset-password`;
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;
  }

  async updatePassword(password: string): Promise<void> {
    const supabase = await this.getClient();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
  }

  async refresh(): Promise<AuthSnapshot> { return this.restore(); }

  async subscribe(listener: (event: AuthAdapterEvent) => void): Promise<() => void> {
    const supabase = await this.getClient();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") listener({ type: "signed_out" });
      else if (event === "PASSWORD_RECOVERY") listener({ type: "password_recovery" });
      else listener({ type: "session_changed" });
    });

    return () => data.subscription.unsubscribe();
  }
}
