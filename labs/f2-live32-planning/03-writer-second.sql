\set ON_ERROR_STOP on
SET application_name='f32_capacity_waiter';
DO $$ BEGIN
 BEGIN
  PERFORM f32_lab.save_program('p1','2030-01-01','d1','r1','v1',1,19,'[]');
  RAISE EXCEPTION 'conflicted write accepted';
 EXCEPTION WHEN invalid_parameter_value OR check_violation THEN RAISE NOTICE 'F32_EXPECTED_CONFLICT'; END;
END $$;
