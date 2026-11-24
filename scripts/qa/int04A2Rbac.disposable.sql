\set ON_ERROR_STOP on
DO $$ BEGIN IF current_database()<>'aveliza_a2_disposable' THEN RAISE EXCEPTION 'DISPOSABLE_ONLY'; END IF; END $$;
ALTER TABLE public.profiles ADD COLUMN private_note text;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.profiles TO authenticated;
CREATE POLICY fixture_authenticated ON public.profiles FOR SELECT TO authenticated USING (true);
INSERT INTO public.profiles(id,is_active,role,private_note) VALUES
 ('10000000-0000-4000-8000-000000000001',true,'administrator','synthetic'),
 ('10000000-0000-4000-8000-000000000002',false,'administrator','synthetic'),
 ('10000000-0000-4000-8000-000000000003',true,'driver','synthetic'),
 ('10000000-0000-4000-8000-000000000004',true,'administrator','synthetic');
CREATE TABLE public.a2_fixture_t1(id integer);
\ir ../../docs/int04/INT04_A2_RBAC_PROVISION_REVIEW.sql
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='aveliza_t2_canary_ro' AND NOT rolcanlogin AND NOT rolsuper AND NOT rolbypassrls AND NOT rolinherit AND NOT rolcreaterole AND NOT rolcreatedb AND NOT rolreplication AND 'default_transaction_read_only=on'=ANY(rolconfig)) THEN RAISE EXCEPTION 'ROLE_ATTRIBUTES'; END IF;
 IF EXISTS(SELECT FROM pg_auth_members WHERE member='aveliza_t2_canary_ro'::regrole) THEN RAISE EXCEPTION 'MEMBERSHIP'; END IF;
END $$;
BEGIN READ ONLY;
SET LOCAL ROLE aveliza_t2_canary_ro;
DO $$
DECLARE n integer;
BEGIN
 IF current_setting('transaction_read_only')<>'on' THEN RAISE EXCEPTION 'NOT_READ_ONLY'; END IF;
 SELECT count(id) INTO n FROM public.profiles; IF n<>0 THEN RAISE EXCEPTION 'MISSING_ACTOR'; END IF;
 PERFORM set_config('aveliza.canary_actor','10000000-0000-4000-8000-000000000001',true);
 SELECT count(id) INTO n FROM public.profiles; IF n<>1 THEN RAISE EXCEPTION 'ADMIN_LOOKUP'; END IF;
 PERFORM set_config('aveliza.canary_actor','10000000-0000-4000-8000-000000000002',true);
 SELECT count(id) INTO n FROM public.profiles; IF n<>0 THEN RAISE EXCEPTION 'INACTIVE'; END IF;
 PERFORM set_config('aveliza.canary_actor','10000000-0000-4000-8000-000000000003',true);
 SELECT count(id) INTO n FROM public.profiles; IF n<>0 THEN RAISE EXCEPTION 'DRIVER'; END IF;
 IF has_table_privilege(current_user,'public.a2_fixture_t1','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'T1_GRANT'; END IF;
 IF has_schema_privilege(current_user,'t2','USAGE') THEN RAISE EXCEPTION 'T2_USAGE'; END IF;
 IF EXISTS(SELECT FROM pg_proc p JOIN pg_namespace ns ON ns.oid=p.pronamespace WHERE ns.nspname='t2' AND p.proname='private_permission_command' AND has_function_privilege(current_user,p.oid,'EXECUTE')) THEN RAISE EXCEPTION 'P06_GRANT'; END IF;
 IF has_column_privilege(current_user,'public.profiles','private_note','SELECT') THEN RAISE EXCEPTION 'PROFILE_PII'; END IF;
 SELECT count(*) INTO n FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace WHERE ns.nspname='t2' AND c.relkind='r' AND c.relname LIKE 'inventory_%' AND c.relrowsecurity AND c.relforcerowsecurity;
 IF n<>9 THEN RAISE EXCEPTION 'CATALOG'; END IF;
 BEGIN PERFORM * FROM public.a2_fixture_t1; RAISE EXCEPTION 'T1_READ_ALLOWED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN EXECUTE 'SELECT * FROM t2.inventory_buckets'; RAISE EXCEPTION 'T2_READ_ALLOWED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN EXECUTE 'SELECT private_note FROM public.profiles'; RAISE EXCEPTION 'PROFILE_READ_ALLOWED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
BEGIN;
SET LOCAL ROLE aveliza_t2_canary_ro;
DO $$ BEGIN
 BEGIN INSERT INTO public.a2_fixture_t1 VALUES(1); RAISE EXCEPTION 'T1_WRITE_ALLOWED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN EXECUTE 'DELETE FROM t2.inventory_buckets'; RAISE EXCEPTION 'T2_WRITE_ALLOWED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN UPDATE public.profiles SET is_active=false; RAISE EXCEPTION 'PROFILE_WRITE_ALLOWED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
\ir ../../docs/int04/INT04_A2_RBAC_ROLLBACK_REVIEW.sql
DO $$ BEGIN
 IF EXISTS(SELECT FROM pg_roles WHERE rolname='aveliza_t2_canary_ro') OR EXISTS(SELECT FROM pg_policies WHERE policyname='a2_canary_admin_lookup') THEN RAISE EXCEPTION 'ROLLBACK'; END IF;
 IF (SELECT count(*) FROM public.profiles)<>4 OR NOT EXISTS(SELECT FROM pg_policies WHERE policyname='fixture_authenticated') THEN RAISE EXCEPTION 'ROLLBACK_REGRESSION'; END IF;
END $$;
\echo INT04_A2_RBAC_DISPOSABLE_PASS
