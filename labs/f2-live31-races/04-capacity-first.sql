\set ON_ERROR_STOP on
-- Test-only administrator, not an authorized operational command.
SET application_name='f31_first_capacity';
BEGIN;
SELECT day FROM f30_lab.days WHERE day=:'day'::date FOR UPDATE;
UPDATE f30_lab.resource SET planned=10 WHERE day=:'day'::date AND id='r';
SELECT pg_sleep(12);
COMMIT;
