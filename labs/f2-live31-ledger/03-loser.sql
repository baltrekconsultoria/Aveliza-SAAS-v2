\set ON_ERROR_STOP on
SET application_name='f31_ledger_loser';
SELECT set_config('f31.fixture_loser_day', :'loser_day', false);
SELECT set_config('f31.fixture_loser_demand', :'loser_demand', false);
DO $$ BEGIN
 BEGIN
  PERFORM f31_ledger.save('race-b',current_setting('f31.fixture_loser_day')::date,current_setting('f31.fixture_loser_demand'),'r1','v1',0,15,15);
  RAISE EXCEPTION 'limit exceeded accepted';
 EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'F31_EXPECTED_LIMIT'; END;
END $$;
