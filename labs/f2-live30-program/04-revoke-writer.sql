\set ON_ERROR_STOP on
SET application_name='f30_revoke_writer';
SET SESSION AUTHORIZATION f30_revoke_writer2;
DO $$ BEGIN
 BEGIN
  PERFORM f30_lab.save('2030-01-31',0,'40000000-0000-0000-0000-000000000011','revoked race','{"day":"2030-01-31","distributions":[{"id":"rev-dist","demandId":"rev-demand","resourceId":"rev-resource","sourceRevision":"rev-v1","quantity":20}],"assignments":[],"sequences":{"zones":[],"trucks":[],"orders":[]}}');
  RAISE EXCEPTION 'revoked write accepted';
 EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'F30_EXPECTED_42501'; END;
END $$;
