\set ON_ERROR_STOP on
SET application_name='f32_capacity_waiter';
DO $$ DECLARE result text; BEGIN
 result:=f32_lab.observe_capacity('r1',15,true);
 IF result<>'conflict' THEN RAISE EXCEPTION 'conflict missing'; END IF;
 RAISE NOTICE 'F32_EXPECTED_CONFLICT';
END $$;
