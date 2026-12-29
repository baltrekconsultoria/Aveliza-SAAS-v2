\set ON_ERROR_STOP on
-- Demonstrates subsequent source change only; history preservation is not eligibility certification.
SET application_name='f31_second_source';
BEGIN;
SELECT day FROM f30_lab.days WHERE day=:'day'::date FOR UPDATE;
UPDATE f30_lab.demand SET source_revision='v2' WHERE day=:'day'::date AND id='d';
COMMIT;
