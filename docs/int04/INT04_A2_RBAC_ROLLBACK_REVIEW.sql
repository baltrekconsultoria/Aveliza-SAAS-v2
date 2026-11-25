-- REVIEW ONLY. Disable flag, revoke login, terminate sessions before authorized rollback.
BEGIN;
SET LOCAL lock_timeout='5s';
DROP POLICY a2_canary_admin_lookup ON public.profiles;
REVOKE SELECT (id,is_active,role) ON public.profiles FROM aveliza_t2_canary_ro;
REVOKE USAGE ON SCHEMA public FROM aveliza_t2_canary_ro;
DROP ROLE aveliza_t2_canary_ro;
COMMIT;
