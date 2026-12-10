-- Emergency stop for the F52B endpoint only. Requires separately authorized execution.
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('public.t1_ro_route_supply_v1(uuid,integer)') IS NULL THEN
   RAISE EXCEPTION 'F52B_NOT_INSTALLED';
 END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.t1_ro_route_supply_v1(uuid,integer) FROM authenticated;
COMMIT;