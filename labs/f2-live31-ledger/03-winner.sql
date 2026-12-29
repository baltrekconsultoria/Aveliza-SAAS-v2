\set ON_ERROR_STOP on
SET application_name='f31_ledger_winner';
BEGIN;
SELECT f31_ledger.save('race-a',:'winner_day','d1','r1','v1',0,15,15);
SELECT pg_sleep(15);
COMMIT;
