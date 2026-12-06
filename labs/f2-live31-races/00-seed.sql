\set ON_ERROR_STOP on
-- Synthetic data only; one run per disposable database/cluster.
BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^f2_program_f30_qa([0-9]+)?$' OR current_setting('port')='58474' OR inet_server_addr()<>'127.0.0.1'::inet THEN RAISE EXCEPTION 'isolated local fixture required'; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='f31_race_writer') THEN RAISE EXCEPTION 'fixture role already exists'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='f30_scope_admin') THEN CREATE ROLE f30_scope_admin NOLOGIN NOBYPASSRLS IN ROLE f30_scope_manager; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='f30_scope_admin' AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)) OR NOT pg_has_role('f30_scope_admin','f30_scope_manager','member') THEN RAISE EXCEPTION 'unsafe fixture administrator'; END IF;
END $$;
CREATE ROLE f31_race_writer NOLOGIN NOBYPASSRLS IN ROLE f30_client;
INSERT INTO f30_lab.actors VALUES ('f31_race_writer','31000000-0000-0000-0000-000000000001',true);
INSERT INTO f30_lab.days(day) SELECT d::date FROM unnest(ARRAY['2031-01-01','2031-01-02','2031-01-03','2031-01-04','2031-01-05']) d;
INSERT INTO f30_lab.demand SELECT day,'d','v1','o','l','p','s','male','JABAS',30 FROM f30_lab.days WHERE day BETWEEN '2031-01-01' AND '2031-01-05';
INSERT INTO f30_lab.resource SELECT day,'r','p','s','male','JABAS',25 FROM f30_lab.days WHERE day BETWEEN '2031-01-01' AND '2031-01-05';
INSERT INTO f30_lab.scopes SELECT '31000000-0000-0000-0000-000000000001'::uuid,day,v.kind,v.object_id,clock_timestamp()+interval '1 hour',NULL FROM f30_lab.days CROSS JOIN (VALUES ('day','program'),('demand','d'),('resource','r')) v(kind,object_id) WHERE day BETWEEN '2031-01-01' AND '2031-01-05';
COMMIT;
