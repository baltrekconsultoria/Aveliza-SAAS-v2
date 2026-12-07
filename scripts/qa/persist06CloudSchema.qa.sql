\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN IF current_database()<>'aveliza_persist06_disposable' THEN RAISE EXCEPTION 'P06_WRONG_DATABASE'; END IF; END $$;
-- Existing schemas model the operational side. Capture metadata and selected balances.
CREATE TEMP TABLE p06_cloud_baseline AS
SELECT n.nspname,c.relname,c.oid,c.relacl,c.relrowsecurity,c.relforcerowsecurity
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname IN ('public','auth','t2','persist06_qa','persist06_gate','persist06_hosted_review') AND c.relkind='r';
CREATE TEMP TABLE p06_cloud_balance AS SELECT count(*) AS buckets,coalesce(sum(physical_qty),0) AS physical,coalesce(sum(reserved_qty),0) AS reserved FROM t2.inventory_buckets;
\ir ../../docs/persist06/PERSIST06_CLOUD_SCHEMA_CANDIDATE.sql
DO $test$ DECLARE r record; n bigint; BEGIN
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace WHERE ns.nspname='persist06_cloud_identity' AND c.relkind='r')<>4 THEN RAISE EXCEPTION 'P06_SCHEMA_COUNT'; END IF;
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace WHERE ns.nspname='persist06_cloud_inventory' AND c.relkind='r')<>15 THEN RAISE EXCEPTION 'P06_SCHEMA_COUNT'; END IF;
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace WHERE ns.nspname='persist06_cloud_ops' AND c.relkind='r')<>27 THEN RAISE EXCEPTION 'P06_SCHEMA_COUNT'; END IF;
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace WHERE ns.nspname='persist06_cloud_gate' AND c.relkind='r')<>4 THEN RAISE EXCEPTION 'P06_SCHEMA_COUNT'; END IF;
 IF EXISTS(SELECT 1 FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace ns ON ns.oid=c.relnamespace JOIN pg_class t ON t.oid=k.confrelid JOIN pg_namespace nt ON nt.oid=t.relnamespace WHERE k.contype='f' AND ns.nspname IN ('persist06_cloud_identity','persist06_cloud_inventory','persist06_cloud_ops','persist06_cloud_gate') AND nt.nspname NOT IN ('persist06_cloud_identity','persist06_cloud_inventory','persist06_cloud_ops','persist06_cloud_gate')) THEN RAISE EXCEPTION 'P06_EXTERNAL_FK'; END IF;
 IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('persist06_cloud_identity','persist06_cloud_inventory','persist06_cloud_ops','persist06_cloud_gate')) THEN RAISE EXCEPTION 'P06_UNEXPECTED_FUNCTION'; END IF;
 FOR r IN SELECT n.nspname,c.relname,c.oid,c.relrowsecurity,c.relforcerowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('persist06_cloud_identity','persist06_cloud_inventory','persist06_cloud_ops','persist06_cloud_gate') AND c.relkind='r' LOOP
  IF NOT(r.relrowsecurity AND r.relforcerowsecurity) OR EXISTS(SELECT 1 FROM pg_policy WHERE polrelid=r.oid) THEN RAISE EXCEPTION 'P06_RLS'; END IF;
  IF EXISTS(SELECT 1 FROM unnest(ARRAY['anon','authenticated','service_role']) x(role_name) WHERE has_schema_privilege(x.role_name,r.nspname,'USAGE,CREATE') OR has_table_privilege(x.role_name,r.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(x.role_name,r.oid,'SELECT,INSERT,UPDATE,REFERENCES')) THEN RAISE EXCEPTION 'P06_WEB_ACCESS'; END IF;
  IF NOT(r.nspname='persist06_cloud_gate' AND r.relname='control') THEN
   EXECUTE format('SELECT count(*) FROM %I.%I',r.nspname,r.relname) INTO n;
   IF n<>0 THEN RAISE EXCEPTION 'P06_UNEXPECTED_SEED'; END IF;
  END IF;
 END LOOP;
 IF (SELECT count(*) FROM persist06_cloud_gate.control WHERE singleton AND NOT enabled)<>1 THEN RAISE EXCEPTION 'P06_CONTROL'; END IF;
 BEGIN
  INSERT INTO persist06_cloud_inventory.inventory_buckets(scope_id,location_id,zone,lot_ref,product_ref,unit) VALUES('PRODUCTION','QA','STOCK','QA','QA','JABAS');
  RAISE EXCEPTION 'P06_SCOPE_GUARD_FAILED';
 EXCEPTION WHEN check_violation THEN NULL; END;
 -- Original real-looking profile IDs are not automatically authorized in QA.
 BEGIN
  INSERT INTO persist06_cloud_gate.actor_bindings(auth_actor,principal_id,expires_at) VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',clock_timestamp()+interval '1 hour');
  RAISE EXCEPTION 'P06_BINDING_GUARD_FAILED';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
END $test$;
-- No client can use the isolated schema even with the actual role.
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM 1 FROM persist06_cloud_gate.control; RAISE EXCEPTION 'P06_CLIENT_READ_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
\ir ../../docs/persist06/PERSIST06_CLOUD_SCHEMA_ROLLBACK_REVIEW.sql
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_namespace WHERE nspname IN ('persist06_cloud_identity','persist06_cloud_inventory','persist06_cloud_ops','persist06_cloud_gate')) THEN RAISE EXCEPTION 'P06_ROLLBACK_INCOMPLETE'; END IF;
 IF EXISTS((SELECT * FROM p06_cloud_baseline EXCEPT SELECT n.nspname,c.relname,c.oid,c.relacl,c.relrowsecurity,c.relforcerowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','auth','t2','persist06_qa','persist06_gate','persist06_hosted_review') AND c.relkind='r')) THEN RAISE EXCEPTION 'P06_EXISTING_SCHEMA_DRIFT'; END IF;
 IF EXISTS((SELECT * FROM p06_cloud_balance EXCEPT SELECT count(*),coalesce(sum(physical_qty),0),coalesce(sum(reserved_qty),0) FROM t2.inventory_buckets)) THEN RAISE EXCEPTION 'P06_EXISTING_BALANCE_DRIFT'; END IF;
END $$;
ROLLBACK;
\echo PERSIST06_CLOUD_SCHEMA_PASS: isolated tables, forced RLS, zero web privileges, zero external FKs, default OFF, rollback RESTRICT, original metadata and balances unchanged.
