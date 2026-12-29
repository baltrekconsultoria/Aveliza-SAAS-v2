\set ON_ERROR_STOP on
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES','00000000-0000-4000-8000-000000000001','ACQUIRE');
DO $$ BEGIN
 BEGIN
 PERFORM public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES','00000000-0000-4000-8000-000000000002','ACQUIRE');
 RAISE EXCEPTION 'EXPECTED_BUSY';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'P07_WORKER_BUSY' THEN RAISE; END IF; END;
END $$;
SELECT public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES_DETALLE','00000000-0000-4000-8000-000000000002','ACQUIRE');
SELECT public.p07_sales_worker_step('SYNTHETIC_QA','TBR_CLIENTES','00000000-0000-4000-8000-000000000002','ACQUIRE');
DO $$
DECLARE r jsonb; p jsonb; a jsonb; f uuid:='00000000-0000-4000-8000-000000000001'; g uuid:='00000000-0000-4000-8000-000000000003'; k uuid:=gen_random_uuid();
BEGIN
 r:=public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES',f,'RESUME');
 p:=jsonb_build_object('scope','PRODUCTIVE','list','TBR_CLIENTES','runId',r->>'run_id','version',r->'cursor_version','requestKey',k,'page',jsonb_build_object('nextCursor','https://graph.microsoft.com/v1.0/sites/test/lists/header/items/delta?token=1','items','[]'::jsonb,'issues','[]'::jsonb,'final',true));
 PERFORM public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES',f,'SAVE',p);
 BEGIN
 PERFORM public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES',f,'CLEAR',jsonb_build_object('requestKey',k));
 RAISE EXCEPTION 'EXPECTED_ACK_DENIAL';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'P07_WORKER_ACK_REQUIRED' THEN RAISE; END IF; END;
 a:=public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES',f,'APPLY',jsonb_build_object('requestKey',k));
 IF a->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'EXPECTED_FIRST_APPLY'; END IF;
 PERFORM public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES',f,'RELEASE');
 PERFORM public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES',g,'ACQUIRE');
 BEGIN
 PERFORM public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES',f,'LOAD');
 RAISE EXCEPTION 'EXPECTED_FENCE_DENIAL';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'P07_WORKER_FENCED' THEN RAISE; END IF; END;
 IF public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES',g,'LOAD') IS DISTINCT FROM p THEN RAISE EXCEPTION 'PENDING_LOST'; END IF;
 a:=public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES',g,'APPLY',jsonb_build_object('requestKey',k));
 IF a->>'replayed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'EXPECTED_REPLAY'; END IF;
 PERFORM public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES',g,'CLEAR',jsonb_build_object('requestKey',k));
 IF public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES',g,'LOAD') IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'PENDING_NOT_CLEARED'; END IF;
END $$;
DO $worker_expiry$
DECLARE r jsonb; f uuid:='00000000-0000-4000-8000-000000000002';
BEGIN
 IF has_function_privilege('service_role','public.p07_sales_sync_start(uuid,text,text,text)','EXECUTE') OR
 has_function_privilege('service_role','persist07_sales_api.sync_apply_page(uuid,uuid,bigint,text,jsonb,jsonb,boolean)','EXECUTE') THEN RAISE EXCEPTION 'WORKER_BYPASS'; END IF;
 r:=public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES_DETALLE',f,'RESUME');
 PERFORM public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES_DETALLE',f,'GRAPH_EXPIRED',jsonb_build_object('runId',r->>'run_id'));
 BEGIN
 PERFORM public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES_DETALLE',f,'RESUME');
 RAISE EXCEPTION 'EXPECTED_MANUAL_REBASELINE';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'P07_WORKER_MANUAL_REBASELINE' THEN RAISE; END IF; END;
END $worker_expiry$;
RESET ROLE;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN
 PERFORM public.p07_sales_worker_step('PRODUCTIVE','TBR_CLIENTES','00000000-0000-4000-8000-000000000001','LOAD');
 RAISE EXCEPTION 'EXPECTED_ACL_DENIAL';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
ROLLBACK;
SELECT 'P07_WORKER_RECOVERY_PASS';
