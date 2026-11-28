-- Installation candidate; do not apply until independently authorized.
-- Durable inbox: persist exact request before applying; acknowledge separately. Fencing enforced on every operation by row lock + token.
DO $preflight$
BEGIN
 IF current_user NOT IN ('postgres','postgres_managed') OR NOT EXISTS
 (SELECT 1 FROM pg_roles WHERE rolname=current_user AND rolcanlogin AND NOT rolsuper AND rolcreaterole AND rolbypassrls)
 OR current_setting('server_version_num')::integer NOT BETWEEN 170000 AND 179999
 OR to_regclass('persist07_sales.source_cursors') IS NULL
 OR to_regclass('persist07_sales.worker_recovery') IS NOT NULL
 OR to_regprocedure('public.p07_sales_worker_step(text,text,uuid,text,jsonb)') IS NOT NULL
 THEN RAISE EXCEPTION 'P07_WORKER_INSTALL_PRECONDITION'; END IF;
END
$preflight$;
CREATE TABLE persist07_sales.worker_recovery (
 scope text NOT NULL CHECK(scope IN ('PRODUCTIVE','SYNTHETIC_QA')),
 source_list text NOT NULL CHECK(source_list IN ('TBR_CLIENTES','TBR_CLIENTES_DETALLE')),
 fence uuid NOT NULL, expires_at timestamptz NOT NULL,
 pending jsonb, PRIMARY KEY(scope,source_list),
 CHECK(pending IS NULL OR jsonb_typeof(pending)='object')
);
ALTER TABLE persist07_sales.worker_recovery ENABLE ROW LEVEL SECURITY;
ALTER TABLE persist07_sales.worker_recovery FORCE ROW LEVEL SECURITY;
REVOKE ALL ON persist07_sales.worker_recovery FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON persist07_sales.worker_recovery TO aveliza_p07_sales_writer;
CREATE POLICY worker_recovery_private ON persist07_sales.worker_recovery FOR ALL TO aveliza_p07_sales_writer USING(true) WITH CHECK(true);
CREATE FUNCTION persist07_sales_api.worker_step(p_scope text,p_list text,p_fence uuid,p_op text,p_payload jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE w persist07_sales.worker_recovery%ROWTYPE; c persist07_sales.source_cursors%ROWTYPE;
 r persist07_sales.source_sync_runs%ROWTYPE; k text; j jsonb; result jsonb;
BEGIN
 IF current_setting('role',true) IS DISTINCT FROM 'service_role' OR p_scope NOT IN ('PRODUCTIVE','SYNTHETIC_QA') OR p_scope IS NULL
 OR p_list NOT IN ('TBR_CLIENTES','TBR_CLIENTES_DETALLE') OR p_list IS NULL OR p_fence IS NULL
 THEN RAISE EXCEPTION 'P07_WORKER_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(260625,7347);
 IF p_op='ACQUIRE' THEN
  INSERT INTO persist07_sales.worker_recovery(scope,source_list,fence,expires_at)
  VALUES(p_scope,p_list,p_fence,clock_timestamp()+interval '2 minutes')
  ON CONFLICT(scope,source_list) DO UPDATE SET fence=excluded.fence,expires_at=excluded.expires_at
  WHERE persist07_sales.worker_recovery.expires_at<=clock_timestamp()
     OR persist07_sales.worker_recovery.fence=p_fence
  RETURNING * INTO w;
  IF NOT FOUND THEN RAISE EXCEPTION 'P07_WORKER_BUSY'; END IF;
  RETURN jsonb_build_object('fence',w.fence);
 END IF;
 SELECT * INTO w FROM persist07_sales.worker_recovery WHERE scope=p_scope AND source_list=p_list FOR UPDATE;
 IF NOT FOUND OR w.fence<>p_fence OR w.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'P07_WORKER_FENCED'; END IF;
 IF p_op='LOAD' THEN RETURN coalesce(w.pending,'null'::jsonb);
 ELSIF p_op='RELEASE' THEN
  UPDATE persist07_sales.worker_recovery SET expires_at=clock_timestamp() WHERE scope=p_scope AND source_list=p_list;
  RETURN '{}'::jsonb;
 ELSIF p_op='RESUME' THEN
  IF w.pending IS NOT NULL THEN RAISE EXCEPTION 'P07_WORKER_PENDING'; END IF;
  SELECT * INTO r FROM persist07_sales.source_sync_runs WHERE scope=p_scope AND source_list=p_list AND status='RUNNING';
  IF FOUND THEN RETURN persist07_sales_api.sync_start(r.run_id,p_scope,p_list,r.run_kind); END IF;
  SELECT * INTO c FROM persist07_sales.source_cursors WHERE scope=p_scope AND source_list=p_list;
  IF c.last_run_id IS NOT NULL THEN SELECT * INTO r FROM persist07_sales.source_sync_runs WHERE run_id=c.last_run_id; END IF;
  IF r.error_code='GRAPH_410' OR r.run_kind='REBASELINE' AND r.status='FAILED' THEN RAISE EXCEPTION 'P07_WORKER_MANUAL_REBASELINE'; END IF;
  k:=CASE WHEN c.cursor_state='DELTA' THEN 'DELTA' WHEN c.cursor_state='NEXT_PAGE' THEN r.run_kind ELSE 'BASELINE' END;
  RETURN persist07_sales_api.sync_start(gen_random_uuid(),p_scope,p_list,k);
 ELSIF p_op='GRAPH_EXPIRED' THEN
  IF w.pending IS NOT NULL THEN RAISE EXCEPTION 'P07_WORKER_PENDING'; END IF;
  SELECT * INTO r FROM persist07_sales.source_sync_runs WHERE run_id=(p_payload->>'runId')::uuid AND scope=p_scope AND source_list=p_list AND status='RUNNING';
  IF NOT FOUND THEN RAISE EXCEPTION 'P07_WORKER_RUN_MISMATCH'; END IF;
  PERFORM persist07_sales_api.sync_fail(r.run_id,'GRAPH_410');
  UPDATE persist07_sales.replication_state SET baseline_ready_at=NULL,updated_at=clock_timestamp() WHERE scope=p_scope;
  RETURN '{}'::jsonb;
 ELSIF p_op='SAVE' THEN
  IF w.pending IS NOT NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
   OR octet_length(p_payload::text)>8388608 OR p_payload->>'scope' IS DISTINCT FROM p_scope OR p_payload->>'list' IS DISTINCT FROM p_list
  THEN RAISE EXCEPTION 'P07_WORKER_BAD_PENDING'; END IF;
  SELECT * INTO r FROM persist07_sales.source_sync_runs WHERE run_id=(p_payload->>'runId')::uuid AND scope=p_scope AND source_list=p_list AND status='RUNNING';
  IF NOT FOUND THEN RAISE EXCEPTION 'P07_WORKER_RUN_MISMATCH'; END IF;
  SELECT * INTO c FROM persist07_sales.source_cursors WHERE scope=p_scope AND source_list=p_list;
  IF c.last_run_id IS DISTINCT FROM r.run_id OR c.cursor_version IS DISTINCT FROM (p_payload->>'version')::bigint THEN RAISE EXCEPTION 'P07_WORKER_CURSOR_MISMATCH'; END IF;
  UPDATE persist07_sales.worker_recovery SET pending=p_payload WHERE scope=p_scope AND source_list=p_list;
  RETURN '{}'::jsonb;
 ELSIF p_op='APPLY' THEN
  j:=w.pending;
  IF j IS NULL OR j->>'requestKey' IS DISTINCT FROM p_payload->>'requestKey' THEN RAISE EXCEPTION 'P07_WORKER_PENDING_MISMATCH'; END IF;
  result:=persist07_sales_api.sync_apply_page((j->>'runId')::uuid,(j->>'requestKey')::uuid,(j->>'version')::bigint,
   j->'page'->>'nextCursor',j->'page'->'items',j->'page'->'issues',(j->'page'->>'final')::boolean);
  -- Keep pending until acknowledged; replay uses exact original JSON.
  RETURN result;
 ELSIF p_op='CLEAR' THEN
  IF w.pending IS NULL OR w.pending->>'requestKey' IS DISTINCT FROM p_payload->>'requestKey' THEN RAISE EXCEPTION 'P07_WORKER_PENDING_MISMATCH'; END IF;
  -- Require an existing receipt, never create a receipt during CLEAR.
  IF NOT EXISTS(SELECT 1 FROM persist07_sales.sync_page_receipts WHERE request_key=(w.pending->>'requestKey')::uuid AND run_id=(w.pending->>'runId')::uuid) THEN RAISE EXCEPTION 'P07_WORKER_ACK_REQUIRED'; END IF;
  UPDATE persist07_sales.worker_recovery SET pending=NULL WHERE scope=p_scope AND source_list=p_list;
  RETURN '{}'::jsonb;
 END IF;
 RAISE EXCEPTION 'P07_WORKER_BAD_OPERATION';
END $$;
REVOKE ALL ON FUNCTION persist07_sales_api.worker_step(text,text,uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION persist07_sales_api.worker_step(text,text,uuid,text,jsonb) TO service_role;
GRANT aveliza_p07_sales_writer TO CURRENT_USER WITH SET TRUE, INHERIT FALSE;
GRANT CREATE ON SCHEMA persist07_sales_api TO aveliza_p07_sales_writer;
ALTER FUNCTION persist07_sales_api.worker_step(text,text,uuid,text,jsonb) OWNER TO aveliza_p07_sales_writer;
REVOKE CREATE ON SCHEMA persist07_sales_api FROM aveliza_p07_sales_writer;
REVOKE aveliza_p07_sales_writer FROM CURRENT_USER;
CREATE FUNCTION public.p07_sales_worker_step(p_scope text,p_list text,p_fence uuid,p_op text,p_payload jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $$
 SELECT persist07_sales_api.worker_step(p_scope,p_list,p_fence,p_op,p_payload)
$$;
REVOKE ALL ON FUNCTION public.p07_sales_worker_step(text,text,uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.p07_sales_worker_step(text,text,uuid,text,jsonb) TO service_role;
-- Worker is the sole service_role ingestion entrypoint in this review.
REVOKE EXECUTE ON FUNCTION public.p07_sales_sync_start(uuid,text,text,text),
 public.p07_sales_apply_page(uuid,uuid,bigint,text,jsonb,jsonb,boolean),
 public.p07_sales_sync_fail(uuid,text),
 persist07_sales_api.sync_start(uuid,text,text,text),
 persist07_sales_api.sync_apply_page(uuid,uuid,bigint,text,jsonb,jsonb,boolean),
 persist07_sales_api.sync_fail(uuid,text) FROM service_role;
-- Keep ingestion closed until separately authorized.
REVOKE EXECUTE ON FUNCTION public.p07_sales_worker_step(text,text,uuid,text,jsonb),persist07_sales_api.worker_step(text,text,uuid,text,jsonb) FROM service_role;
