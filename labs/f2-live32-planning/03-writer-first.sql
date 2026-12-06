\set ON_ERROR_STOP on
SET application_name='f32_capacity_holder';
BEGIN;
SELECT f32_lab.save_program('p1','2030-01-01','d1','r1','v1',1,19,'[]');
SELECT pg_sleep(15);
COMMIT;
