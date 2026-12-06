\set ON_ERROR_STOP on
-- psql -v day=2031-01-01. Keep transaction open for lock observation.
SET application_name='f31_first_writer';
BEGIN;
SET SESSION AUTHORIZATION f31_race_writer;
SELECT f30_lab.save(:'day'::date,0,gen_random_uuid(),'first writer',jsonb_build_object('day',:'day','distributions',jsonb_build_array(jsonb_build_object('id','dist','demandId','d','resourceId','r','sourceRevision','v1','quantity',20)),'assignments','[]'::jsonb,'sequences','{"zones":[],"trucks":[],"orders":[]}'::jsonb));
SELECT pg_sleep(12);
COMMIT;
