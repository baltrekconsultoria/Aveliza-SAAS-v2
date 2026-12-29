-- P07.2.2 read-only context discovery candidate. Disposable database ONLY.
-- Do not describe current P06 rows as productive: all inventory/lot scope is QA.
-- No new table grants, no permission synthesis, no source ID supplied by browser.
\set ON_ERROR_STOP on
BEGIN;
DO $guard$ BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR session_user<>'postgres'
 OR to_regprocedure('persist07_rpc_review.resolve_principal(boolean)') IS NULL
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE enabled)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE enabled)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.evidence_control WHERE enabled)
 THEN RAISE EXCEPTION 'P07_CONTEXT_WRONG_ENVIRONMENT'; END IF;
END $guard$;
CREATE FUNCTION persist07_rpc_review.contexts(p_module text,p_after uuid,p_limit integer)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $catalog$
DECLARE a uuid; result jsonb; n integer; cursor_id uuid;
BEGIN
 IF current_setting('transaction_read_only')<>'on' OR p_module IS NULL
 OR p_module NOT IN ('DISPATCH','RECEPTION','REPARTO') OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
 THEN RAISE EXCEPTION 'P07_CONTEXT_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(260625,6331);
 PERFORM pg_advisory_xact_lock(260625,6332);
 a:=persist07_rpc_review.resolve_principal(false);
 IF a IS NULL THEN RAISE EXCEPTION 'P07_CONTEXT_DENIED' USING ERRCODE='42501'; END IF;
 -- Use precisely the same live permission functions as the snapshot RPCs.
 -- Seek pagination over UUID, filtered BEFORE limit; no total of foreign rows.
 IF p_module='DISPATCH' THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'label','Carga '||left(s.id::text,8),'scope','SYNTHETIC_QA') ORDER BY s.id),'[]'::jsonb)
  INTO result FROM (
   SELECT l.id FROM persist06_cloud_ops.loads l
   WHERE (p_after IS NULL OR l.id>p_after) AND persist06_cloud_ops.allowed(a,l.id,'READ')
   ORDER BY l.id LIMIT p_limit+1
  ) s;
 ELSIF p_module='RECEPTION' THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'label','Lote '||left(s.id::text,8),'scope','SYNTHETIC_QA') ORDER BY s.id),'[]'::jsonb)
  INTO result FROM (
   SELECT l.id FROM persist06_cloud_ops.reception_lots l
   WHERE l.scope='SYNTHETIC_QA' AND (p_after IS NULL OR l.id>p_after) AND persist06_cloud_ops.reception_allowed(a,l.id,'READ')
   ORDER BY l.id LIMIT p_limit+1
  ) s;
 ELSE
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'label','Ruta '||left(s.id::text,8),'scope','SYNTHETIC_QA') ORDER BY s.id),'[]'::jsonb)
  INTO result FROM (
   SELECT r.id FROM persist06_cloud_ops.route_runs r
   WHERE (p_after IS NULL OR r.id>p_after) AND persist06_cloud_ops.route_allowed(a,r.id,'READ')
   ORDER BY r.id LIMIT p_limit+1
  ) s;
 END IF;
 n:=jsonb_array_length(result);
 IF n>p_limit THEN
  result:=result-p_limit;
  cursor_id:=(result->(p_limit-1)->>'id')::uuid;
 END IF;
 RETURN jsonb_build_object('ok',true,'module',p_module,'scope','SYNTHETIC_QA','items',result,'next_cursor',cursor_id);
END $catalog$;
REVOKE ALL ON FUNCTION persist07_rpc_review.contexts(text,uuid,integer) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION persist07_rpc_review.contexts(text,uuid,integer) TO authenticated;
GRANT CREATE ON SCHEMA persist07_rpc_review TO aveliza_p06_cloud_reader;
ALTER FUNCTION persist07_rpc_review.contexts(text,uuid,integer) OWNER TO aveliza_p06_cloud_reader;
REVOKE CREATE ON SCHEMA persist07_rpc_review FROM aveliza_p06_cloud_reader;
CREATE FUNCTION public.p07_review_contexts(p_module text,p_after uuid,p_limit integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $rpc$
 SELECT persist07_rpc_review.contexts(p_module,p_after,p_limit)
$rpc$;
REVOKE ALL ON FUNCTION public.p07_review_contexts(text,uuid,integer) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.p07_review_contexts(text,uuid,integer) TO authenticated;
COMMIT;
