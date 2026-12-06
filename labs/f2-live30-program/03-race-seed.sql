\set ON_ERROR_STOP on
-- Run once in a disposable database after 01-schema.sql. Isolated race fixture.
BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^f2_program_f30_qa([0-9]+)?$' OR current_setting('port')='58474' OR inet_server_addr() <> '127.0.0.1'::inet THEN RAISE EXCEPTION 'isolated local database required'; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('f30_race_alice','f30_race_bob')) THEN RAISE EXCEPTION 'race fixture already present'; END IF;
END $$;
CREATE ROLE f30_race_alice NOLOGIN NOBYPASSRLS IN ROLE f30_client;
CREATE ROLE f30_race_bob NOLOGIN NOBYPASSRLS IN ROLE f30_client;
INSERT INTO f30_lab.actors VALUES ('f30_race_alice','30000000-0000-0000-0000-000000000001',true),('f30_race_bob','30000000-0000-0000-0000-000000000002',true);
INSERT INTO f30_lab.days(day) VALUES ('2030-01-30');
INSERT INTO f30_lab.demand VALUES ('2030-01-30','race-demand','race-v1','race-order','race-line','p','s','male','JABAS',30);
INSERT INTO f30_lab.resource VALUES ('2030-01-30','race-resource','p','s','male','JABAS',25);
INSERT INTO f30_lab.scopes SELECT a.actor,'2030-01-30',v.kind,v.object_id,clock_timestamp()+interval '1 hour',NULL FROM f30_lab.actors a CROSS JOIN (VALUES ('day','program'),('demand','race-demand'),('resource','race-resource')) v(kind,object_id) WHERE a.login IN ('f30_race_alice','f30_race_bob');
COMMIT;
