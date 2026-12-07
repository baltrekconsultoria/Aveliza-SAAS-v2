INSERT INTO p07_verified_scope.order_grants VALUES ('00000000-0000-4000-8000-000000000001','101','2026-12-01',now()+interval '1 hour',NULL);
SET ROLE authenticated;
SET fixture.actor='00000000-0000-4000-8000-000000000001'; SET fixture.active='true';
DO $$ BEGIN
 IF public.p07_verified_order_scope_v1('2026-12-01','101') IS DISTINCT FROM true THEN RAISE EXCEPTION 'allowed denied'; END IF;
 IF public.p07_verified_order_granted_ids_v1('2026-12-01')->'ids' IS DISTINCT FROM '["101"]'::jsonb THEN RAISE EXCEPTION 'candidate mismatch'; END IF;
 IF public.p07_verified_order_scope_v1('2026-12-02','101') IS DISTINCT FROM false OR public.p07_verified_order_scope_v1('2026-12-01','102') IS DISTINCT FROM false OR public.p07_verified_order_scope_v1(NULL,'101') IS DISTINCT FROM false THEN RAISE EXCEPTION 'scope mismatch'; END IF;
END $$;
SET fixture.actor='00000000-0000-4000-8000-000000000002';
DO $$ BEGIN IF public.p07_verified_order_scope_v1('2026-12-01','101') IS DISTINCT FROM false OR public.p07_verified_order_granted_ids_v1('2026-12-01')->'ids' IS DISTINCT FROM '[]'::jsonb THEN RAISE EXCEPTION 'identity mismatch'; END IF; END $$;
SET fixture.actor='00000000-0000-4000-8000-000000000001'; SET fixture.active='false';
DO $$ BEGIN IF public.p07_verified_order_scope_v1('2026-12-01','101') IS DISTINCT FROM false THEN RAISE EXCEPTION 'session mismatch'; END IF; END $$;
RESET ROLE;
UPDATE p07_verified_scope.order_grants SET revoked_at=now();
SET ROLE authenticated; SET fixture.active='true';
DO $$ BEGIN IF public.p07_verified_order_scope_v1('2026-12-01','101') IS DISTINCT FROM false OR public.p07_verified_order_granted_ids_v1('2026-12-01')->'ids' IS DISTINCT FROM '[]'::jsonb THEN RAISE EXCEPTION 'revocation mismatch'; END IF; END $$;
RESET ROLE;
UPDATE p07_verified_scope.order_grants SET revoked_at=NULL,expires_at=now()-interval '1 second';
SET ROLE authenticated;
DO $$ BEGIN IF public.p07_verified_order_scope_v1('2026-12-01','101') IS DISTINCT FROM false THEN RAISE EXCEPTION 'expiry mismatch'; END IF; END $$;
RESET ROLE;
DO $$ BEGIN IF has_table_privilege('authenticated','p07_verified_scope.order_grants','SELECT') OR has_function_privilege('anon','public.p07_verified_order_scope_v1(date,text)','EXECUTE') THEN RAISE EXCEPTION 'ACL mismatch'; END IF; END $$;
UPDATE p07_verified_scope.order_grants SET expires_at=now()+interval '1 hour';
INSERT INTO p07_verified_scope.order_grants(profile_id,header_id,delivery_date,expires_at)
SELECT '00000000-0000-4000-8000-000000000001',n::text,'2026-12-01',now()+interval '1 hour' FROM generate_series(1000,1100) n;
SET ROLE authenticated;
DO $$ DECLARE a jsonb; b jsonb; BEGIN
 a:=public.p07_verified_order_granted_ids_v1('2026-12-01',NULL);
 IF jsonb_array_length(a->'ids')<>100 OR (a->>'has_more')::boolean IS NOT TRUE OR a->>'next_cursor' IS NULL THEN RAISE EXCEPTION 'first page mismatch'; END IF;
 b:=public.p07_verified_order_granted_ids_v1('2026-12-01',a->>'next_cursor');
 IF jsonb_array_length(b->'ids')<>2 OR (b->>'has_more')::boolean IS NOT FALSE OR b->'next_cursor'<>'null'::jsonb THEN RAISE EXCEPTION 'second page mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements_text(a->'ids') x INTERSECT SELECT 1 FROM jsonb_array_elements_text(b->'ids') y WHERE y.value IN (SELECT jsonb_array_elements_text(a->'ids'))) THEN RAISE EXCEPTION 'duplicate pages'; END IF;
END $$;
RESET ROLE;
SELECT 'F45B_P07_SCOPE_PG_PASS';
