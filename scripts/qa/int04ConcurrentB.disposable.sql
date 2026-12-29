\set ON_ERROR_STOP on
BEGIN;
SELECT pg_sleep(0.25);
SELECT t2.private_inventory_command(
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'RESERVE',
 jsonb_build_object(
  'reservation_id','90000000-0000-4000-8000-000000000002'::uuid,
  'lines',jsonb_build_array(jsonb_build_object(
    'demand_id','80000000-0000-4000-8000-000000000002'::uuid,
    'bucket_id','70000000-0000-4000-8000-000000000001'::uuid,
    'quantity',8,'expected_demand_version',0,'expected_bucket_version',0))
 ),
 '60000000-0000-4000-8000-000000000002'::uuid
);
SELECT pg_sleep(0.8);
COMMIT;
