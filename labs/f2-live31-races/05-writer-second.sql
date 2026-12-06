\set ON_ERROR_STOP on
SET application_name='f31_second_writer';
SELECT set_config('f31.day',:'day',false);
SET SESSION AUTHORIZATION f31_race_writer;
DO $$ BEGIN
 BEGIN
  PERFORM f30_lab.save(current_setting('f31.day')::date,0,gen_random_uuid(),'second writer',jsonb_build_object('day',current_setting('f31.day'),'distributions',jsonb_build_array(jsonb_build_object('id','dist','demandId','d','resourceId','r','sourceRevision','v1','quantity',20)),'assignments','[]'::jsonb,'sequences','{"zones":[],"trucks":[],"orders":[]}'::jsonb));
  RAISE EXCEPTION 'writer accepted stale source or excess capacity';
 EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'F31_EXPECTED_22023'; END;
END $$;
