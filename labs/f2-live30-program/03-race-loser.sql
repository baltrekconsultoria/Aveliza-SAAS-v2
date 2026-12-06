\set ON_ERROR_STOP on
SET application_name='f30_race_loser';
SET SESSION AUTHORIZATION f30_race_bob;
DO $$ BEGIN
 BEGIN
  PERFORM f30_lab.save('2030-01-30',0,'30000000-0000-0000-0000-000000000012','race loser','{"day":"2030-01-30","distributions":[{"id":"dist-b","demandId":"race-demand","resourceId":"race-resource","sourceRevision":"race-v1","quantity":20}],"assignments":[],"sequences":{"zones":[],"trucks":[],"orders":[]}}');
  RAISE EXCEPTION 'stale write accepted';
 EXCEPTION WHEN serialization_failure THEN RAISE NOTICE 'F30_EXPECTED_40001'; END;
END $$;
