-- =============================================================================
-- Migration: auth_function_privilege_hardening
-- Phase 3b — hardens function privileges detected after applying
-- auth_roles_foundation on Supabase Cloud.
--
-- Root cause: new functions in the public schema become executable by the Data
-- API roles (anon, authenticated, service_role) unless each function's EXECUTE
-- is explicitly revoked. On the Supabase Postgres image the postgres role is a
-- MEMBER of anon/authenticated/service_role and new functions inherit EXECUTE
-- via PUBLIC (built-in acldefault); in Cloud a supabase_admin default-privilege
-- rule can also re-grant those roles. In both cases the first migration's
-- REVOKE covered only PUBLIC and left the eight auth functions callable by the
-- Data API roles. The reliable remedy (section 1) is an explicit REVOKE per
-- function from PUBLIC AND from each Data API role by full signature.
--
-- What this migration does:
--   1. Revokes EXECUTE on all 8 auth functions from PUBLIC, anon,
--      authenticated, and service_role (full signatures, no ambiguity).
--   2. Restores the intended minimal grants: authenticated on 6 helpers / RPCs.
--      Trigger functions remain without any direct-call grant.
--   3. Sets ALTER DEFAULT PRIVILEGES as a best-effort default for functions
--      created by the postgres role in public schema. IMPORTANT: this is NOT a
--      reliable control on its own — see the note in section 3 below. Every
--      migration MUST still REVOKE EXECUTE FROM PUBLIC (and the Data API roles)
--      explicitly on each new function, exactly as section 1 does here.
--   4. Adds a partial index on profiles(updated_by) for FK lookup performance.
--   5. Replaces the two RLS policies with (SELECT ...) variants that evaluate
--      auth.uid() and is_admin() once per statement, not once per row.
--
-- Scope: function/index/policy corrections only.
-- No tables, columns, enums, seed data, or business objects are modified.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Revoke EXECUTE on all 8 auth functions.
--    Full signatures used throughout to avoid resolving the wrong overload.
--    Revoke from PUBLIC first (removes the implicit grant), then each role
--    explicitly (removes any role-specific grants Supabase Cloud may have
--    applied automatically).
-- -----------------------------------------------------------------------------

-- trigger function, must not be directly callable
REVOKE EXECUTE ON FUNCTION public.tg_set_updated_at()
  FROM PUBLIC, anon, authenticated, service_role;

-- trigger function, must not be directly callable
REVOKE EXECUTE ON FUNCTION public.tg_handle_new_user()
  FROM PUBLIC, anon, authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.current_user_role()
  FROM PUBLIC, anon, authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.is_active_user()
  FROM PUBLIC, anon, authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.is_admin()
  FROM PUBLIC, anon, authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.admin_set_user_role(uuid, public.app_role, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.admin_set_user_active(uuid, boolean, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.set_display_name(text)
  FROM PUBLIC, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Restore intended minimal grants.
--    Only authenticated receives EXECUTE, and only on the helpers that RLS
--    policies reference and on the three explicitly invocable RPCs.
--    Trigger functions intentionally receive no grant.
-- -----------------------------------------------------------------------------

GRANT EXECUTE ON FUNCTION public.current_user_role()                              TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_active_user()                                 TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin()                                       TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_user_role(uuid, public.app_role, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_user_active(uuid, boolean, uuid)       TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_display_name(text)                           TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. Default privileges for future public-schema functions (BEST EFFORT ONLY).
--    Scope is correct and safe: IN SCHEMA public limits the effect to public;
--    system schemas (auth, storage, graphql, etc.) are untouched.
--
--    KNOWN LIMITATION (verified locally on the Supabase Postgres image):
--    this statement does NOT reliably stop a newly created function from being
--    executable by PUBLIC. PostgreSQL computes a new function's ACL from the
--    built-in acldefault (which grants EXECUTE to PUBLIC), and the REVOKE-from-
--    PUBLIC recorded here is not honoured for new objects: a fresh
--    postgres-owned function in public still shows PUBLIC=EXECUTE, so anon,
--    authenticated and service_role can call it (they inherit via PUBLIC).
--    A named-role GRANT via ALTER DEFAULT PRIVILEGES *does* take effect, which
--    confirms the default ACL is consulted — only the PUBLIC revoke is dropped.
--
--    THEREFORE THIS IS NOT A SECURITY BOUNDARY. The authoritative, verified
--    control is the explicit per-function REVOKE in section 1, which every
--    future migration MUST repeat for each new function. This statement is kept
--    only as documentation of intent and because named-role defaults it records
--    are harmless. Do not rely on it to auto-protect Phase 4+ functions.
-- -----------------------------------------------------------------------------

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 4. Partial index on profiles.updated_by.
--    Indexes only rows where updated_by IS NOT NULL (post-first-admin-action
--    rows). Freshly bootstrapped profiles have NULL, so a partial index is
--    smaller and more selective than a full one.
-- -----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS profiles_updated_by_idx
  ON public.profiles(updated_by)
  WHERE updated_by IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 5. Replace RLS policies with (SELECT ...) optimised versions.
--    Wrapping auth.uid() and is_admin() in a scalar subquery tells PostgreSQL
--    to evaluate them once per statement rather than once per row. Both
--    functions are stable — same JWT means same result for every row in a
--    query — so the optimisation is semantically equivalent.
--
--    DROP + CREATE is used because ALTER POLICY cannot change the USING clause
--    portably across PostgreSQL major versions.
-- -----------------------------------------------------------------------------

DROP POLICY IF EXISTS profiles_select_self_or_admin ON public.profiles;
CREATE POLICY profiles_select_self_or_admin
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = id OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS audit_select_admin ON public.profile_access_audit;
CREATE POLICY audit_select_admin
  ON public.profile_access_audit
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_admin()));

-- =============================================================================
-- End of migration.
-- =============================================================================
