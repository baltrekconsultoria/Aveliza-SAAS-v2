-- REVIEW ONLY. Never execute on hosted Supabase without separate approval.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
DO $$ BEGIN
 IF EXISTS(SELECT FROM pg_roles WHERE rolname='aveliza_t2_canary_ro') THEN RAISE EXCEPTION 'A2_ROLE_EXISTS'; END IF;
 IF NOT EXISTS(SELECT FROM pg_class WHERE oid='public.profiles'::regclass AND relrowsecurity) THEN RAISE EXCEPTION 'A2_PROFILES_RLS'; END IF;
END $$;
CREATE ROLE aveliza_t2_canary_ro NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
ALTER ROLE aveliza_t2_canary_ro SET default_transaction_read_only=on;
GRANT USAGE ON SCHEMA public TO aveliza_t2_canary_ro;
GRANT SELECT (id,is_active,role) ON public.profiles TO aveliza_t2_canary_ro;
-- Trusted Edge sets actor after Auth + allowlist. GUC is not a credential-compromise boundary.
CREATE POLICY a2_canary_admin_lookup ON public.profiles FOR SELECT TO aveliza_t2_canary_ro
 USING (is_active AND role::text='administrator' AND id::text=current_setting('aveliza.canary_actor',true));
DO $gate$
DECLARE r oid := 'aveliza_t2_canary_ro'::regrole;
BEGIN
 -- Hosted PG17 grants the non-superuser creator ADMIN only; no INHERIT or SET.
 IF EXISTS(SELECT FROM pg_auth_members m WHERE m.member=r OR (m.roleid=r AND NOT (
   m.member=(SELECT oid FROM pg_roles WHERE rolname='postgres')
   AND m.grantor=(SELECT oid FROM pg_roles WHERE rolname='supabase_admin')
   AND m.admin_option AND NOT m.inherit_option AND NOT m.set_option
 ) IS TRUE)) THEN RAISE EXCEPTION 'A2_MEMBERSHIP'; END IF;
 IF EXISTS(SELECT FROM pg_namespace n WHERE n.nspname NOT LIKE 'pg_temp%' AND has_schema_privilege(r,n.oid,'CREATE')) THEN RAISE EXCEPTION 'A2_SCHEMA_CREATE'; END IF;
 IF EXISTS(SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%' AND n.nspname NOT LIKE 'pg_temp%' AND c.relkind IN ('r','v','m','p','f')
 AND (has_table_privilege(r,c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(r,c.oid,'INSERT,UPDATE,REFERENCES') OR ((has_table_privilege(r,c.oid,'SELECT') OR (c.oid<>'public.profiles'::regclass AND has_any_column_privilege(r,c.oid,'SELECT'))) AND NOT (n.nspname='extensions' AND c.relkind='v' AND c.relname IN ('pg_stat_statements','pg_stat_statements_info') AND NOT has_schema_privilege(r,n.oid,'USAGE'))))) THEN RAISE EXCEPTION 'A2_RELATION_GRANT'; END IF;
 IF EXISTS(SELECT FROM pg_attribute a WHERE a.attrelid='public.profiles'::regclass AND a.attnum>0 AND NOT a.attisdropped AND a.attname NOT IN ('id','is_active','role') AND has_column_privilege(r,a.attrelid,a.attnum,'SELECT')) THEN RAISE EXCEPTION 'A2_PROFILE_COLUMN'; END IF;
 IF EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE p.prosecdef AND p.prorettype NOT IN ('trigger'::regtype,'event_trigger'::regtype) AND n.nspname NOT IN ('pg_catalog','information_schema') AND has_schema_privilege(r,n.oid,'USAGE') AND has_function_privilege(r,p.oid,'EXECUTE')) THEN RAISE EXCEPTION 'A2_DEFINER'; END IF;
 IF has_schema_privilege(r,'t2','USAGE') THEN RAISE EXCEPTION 'A2_T2_USAGE'; END IF;
END $gate$;
COMMIT;
