\set ON_ERROR_STOP on
SET application_name='f30_revoke_admin';
BEGIN;
SET SESSION AUTHORIZATION f30_scope_admin;
DO $$ BEGIN IF f30_lab.revoke_scope('2030-01-31','40000000-0000-0000-0000-000000000001','resource','rev-resource') IS DISTINCT FROM true THEN RAISE EXCEPTION 'scope not revoked'; END IF; END $$;
SELECT pg_sleep(15);
COMMIT;
