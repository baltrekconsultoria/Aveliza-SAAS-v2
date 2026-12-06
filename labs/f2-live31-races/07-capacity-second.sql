\set ON_ERROR_STOP on
-- Deliberately exposes a missing invariant: this ADMIN fixture bypasses operational checks.
SET application_name='f31_second_capacity';
BEGIN;
SELECT day FROM f30_lab.days WHERE day=:'day'::date FOR UPDATE;
UPDATE f30_lab.resource SET planned=10 WHERE day=:'day'::date AND id='r';
COMMIT;
