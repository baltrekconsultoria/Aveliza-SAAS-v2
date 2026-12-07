-- Bounded candidate headers only. They are not verified orders and carry no lines.
CREATE INDEX p07_candidates_recent_idx ON persist07_sales.sales_order_headers
  (scope, source_modified_at DESC NULLS LAST, id) WHERE source_deleted_at IS NULL;

CREATE FUNCTION public.p07_sales_candidates_read(p_search text DEFAULT NULL, p_limit integer DEFAULT 20)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE rows_json jsonb;
BEGIN
 IF NOT persist07_sales_api.can_read_orders() THEN RAISE EXCEPTION 'P07_SALES_FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_limit IS NULL OR p_limit<1 OR p_limit>20 OR (p_search IS NOT NULL AND length(p_search)>120)
 THEN RAISE EXCEPTION 'P07_SALES_BAD_QUERY' USING ERRCODE='22023'; END IF;
 SELECT coalesce(jsonb_agg(q.v ORDER BY q.source_modified_at DESC NULLS LAST,q.id),'[]'::jsonb) INTO rows_json
 FROM (SELECT h.id,h.source_modified_at,jsonb_build_object('header_id',h.external_id,'display_label',h.display_label,
   'customer_name',h.customer_name,'sales_status',h.sales_status,'source_modified_at',h.source_modified_at) v
   FROM persist07_sales.sales_order_headers h
   WHERE h.scope='PRODUCTIVE' AND h.source_deleted_at IS NULL AND h.external_id ~ '^[1-9][0-9]{0,9}$'
     AND (p_search IS NULL OR btrim(p_search)='' OR h.display_label ILIKE '%'||p_search||'%' OR h.customer_name ILIKE '%'||p_search||'%')
   ORDER BY h.source_modified_at DESC NULLS LAST,h.id LIMIT p_limit) q;
 RETURN jsonb_build_object('source','replica_header_candidates','complete_orders',false,
  'header_synced_at',(SELECT last_header_sync_at FROM persist07_sales.replication_state WHERE scope='PRODUCTIVE'),
  'candidates',rows_json);
END $$;
REVOKE ALL ON FUNCTION public.p07_sales_candidates_read(text,integer) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.p07_sales_candidates_read(text,integer) TO authenticated;
