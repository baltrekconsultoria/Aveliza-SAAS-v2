\set ON_ERROR_STOP on
-- All identifiers, scopes and data are fictional.
INSERT INTO f31_refs.order_zone VALUES ('2026-12-01','o1','z1'),('2026-12-01','o2','z2');
INSERT INTO f31_refs.scope SELECT '00000000-0000-0000-0000-000000000001'::uuid,'2026-12-01'::date,k,id,now()+interval '1 day',NULL FROM (VALUES ('zone','z1'),('zone','z2'),('order','o1'),('order','o2'),('truck','t1'),('truck','t2')) v(k,id);
DO $$
DECLARE actor uuid:='00000000-0000-0000-0000-000000000001'; p jsonb:='{"day":"2026-12-01","assignments":[{"id":"a1","zoneId":"z1","orderId":"o1","truckId":"t1"},{"id":"a2","zoneId":"z2","orderId":"o2","truckId":"t1"}],"sequences":{"zones":[{"zoneId":"z1","position":1},{"zoneId":"z2","position":2}],"trucks":[{"truckId":"t1","position":1}],"orders":[{"truckId":"t1","orderId":"o1","position":1},{"truckId":"t1","orderId":"o2","position":2}]}}'; denied boolean;
BEGIN
 PERFORM f31_refs.validate(actor,'2026-12-01',p);
 denied:=false; BEGIN PERFORM f31_refs.validate('00000000-0000-0000-0000-000000000002','2026-12-01',p); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END; IF NOT denied THEN RAISE EXCEPTION 'foreign actor accepted'; END IF;
 denied:=false; BEGIN PERFORM f31_refs.validate(actor,'2026-12-01',jsonb_set(p,'{assignments,0,zoneId}','"z2"')); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END; IF NOT denied THEN RAISE EXCEPTION 'order zone mismatch accepted'; END IF;
 denied:=false; BEGIN PERFORM f31_refs.validate(actor,'2026-12-01',jsonb_set(p,'{assignments,0,truckId}','"unknown"')); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END; IF NOT denied THEN RAISE EXCEPTION 'unknown truck accepted'; END IF;
 denied:=false; BEGIN PERFORM f31_refs.validate(actor,'2026-12-01',jsonb_set(p,'{sequences,orders,0,truckId}','"t2"')); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END; IF NOT denied THEN RAISE EXCEPTION 'order in wrong truck accepted'; END IF;
 denied:=false; BEGIN PERFORM f31_refs.validate(actor,'2026-12-01',jsonb_set(p,'{sequences,zones,0,zoneId}','"unknown"')); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END; IF NOT denied THEN RAISE EXCEPTION 'unknown zone sequence accepted'; END IF;
 denied:=false; BEGIN PERFORM f31_refs.validate(actor,'2026-12-01',jsonb_set(p,'{sequences,trucks,0,truckId}','"t2"')); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END; IF NOT denied THEN RAISE EXCEPTION 'unassigned truck sequence accepted'; END IF;
 denied:=false; BEGIN PERFORM f31_refs.validate(actor,'2026-12-01',jsonb_set(p,'{sequences,orders,1,position}','1')); EXCEPTION WHEN invalid_parameter_value THEN denied:=true; END; IF NOT denied THEN RAISE EXCEPTION 'duplicate position accepted'; END IF;
 denied:=false; BEGIN PERFORM f31_refs.validate(actor,'2026-12-01',jsonb_set(p,'{assignments,1,id}','"a1"')); EXCEPTION WHEN invalid_parameter_value THEN denied:=true; END; IF NOT denied THEN RAISE EXCEPTION 'duplicate assignment accepted'; END IF;
 UPDATE f31_refs.scope s SET revoked_at=clock_timestamp() WHERE s.actor='00000000-0000-0000-0000-000000000001' AND s.kind='truck' AND s.object_id='t1';
 denied:=false; BEGIN PERFORM f31_refs.validate(actor,'2026-12-01',p); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END; IF NOT denied THEN RAISE EXCEPTION 'revoked scope accepted'; END IF;
END $$;
SELECT 'f31 reference fixture assertions passed' AS result;
