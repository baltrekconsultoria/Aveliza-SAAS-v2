\set ON_ERROR_STOP on
SET application_name='f32_capacity_holder';
BEGIN;
SELECT f32_lab.observe_capacity('r1',15,true);
SELECT pg_sleep(15);
COMMIT;
