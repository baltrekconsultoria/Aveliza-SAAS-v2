\set ON_ERROR_STOP on
SET application_name='f30_race_winner';
BEGIN;
SET SESSION AUTHORIZATION f30_race_alice;
SELECT f30_lab.save('2030-01-30',0,'30000000-0000-0000-0000-000000000011','race winner','{"day":"2030-01-30","distributions":[{"id":"dist-a","demandId":"race-demand","resourceId":"race-resource","sourceRevision":"race-v1","quantity":20}],"assignments":[],"sequences":{"zones":[],"trucks":[],"orders":[]}}');
SELECT pg_sleep(15);
COMMIT;
