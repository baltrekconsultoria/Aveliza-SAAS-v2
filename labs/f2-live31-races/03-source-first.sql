\set ON_ERROR_STOP on
-- Test-only administrator emulates the PROPOSED common lock; there is no real source mutation API yet.
SET application_name='f31_first_source';
BEGIN;
SELECT day FROM f30_lab.days WHERE day=:'day'::date FOR UPDATE;
UPDATE f30_lab.demand SET source_revision='v2' WHERE day=:'day'::date AND id='d';
SELECT pg_sleep(12);
COMMIT;
