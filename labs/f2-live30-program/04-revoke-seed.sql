\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^f2_program_f30_qa([0-9]+)?$' OR current_setting('port')='58474' OR inet_server_addr() <> '127.0.0.1'::inet THEN RAISE EXCEPTION 'isolated local database required'; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'f30_revoke_writer2') THEN RAISE EXCEPTION 'revocation fixture already present'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='f30_scope_admin') THEN CREATE ROLE f30_scope_admin NOLOGIN NOBYPASSRLS IN ROLE f30_scope_manager; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='f30_scope_admin' AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)) OR NOT pg_has_role('f30_scope_admin','f30_scope_manager','member') THEN RAISE EXCEPTION 'unsafe scope administrator fixture'; END IF;
END $$;
CREATE ROLE f30_revoke_writer2 NOLOGIN NOBYPASSRLS IN ROLE f30_client;
INSERT INTO f30_lab.actors VALUES ('f30_revoke_writer2','40000000-0000-0000-0000-000000000001',true);
INSERT INTO f30_lab.days(day) VALUES ('2030-01-31');
INSERT INTO f30_lab.demand VALUES ('2030-01-31','rev-demand','rev-v1','rev-order','rev-line','p','s','male','JABAS',30);
INSERT INTO f30_lab.resource VALUES ('2030-01-31','rev-resource','p','s','male','JABAS',25);
INSERT INTO f30_lab.scopes SELECT '40000000-0000-0000-0000-000000000001'::uuid,'2030-01-31',v.kind,v.object_id,clock_timestamp()+interval '1 hour',NULL FROM (VALUES ('day','program'),('demand','rev-demand'),('resource','rev-resource')) v(kind,object_id);
COMMIT;
