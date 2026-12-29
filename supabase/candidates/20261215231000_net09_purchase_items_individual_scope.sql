-- Sustituye identidad, fecha, vencimiento y huella fijos de list_purchase_items por las concesiones individuales vigentes.
-- El resto de la proyeccion no cambia: solo ordenes con rutas concedidas al actor para la fecha consultada.
-- El instalador necesita temporalmente heredar aveliza_net09_reader (propietario); se restituye en la misma transaccion.
begin;
grant aveliza_net09_reader to current_user with inherit true, set false;
CREATE OR REPLACE FUNCTION net09_t1_private.list_purchase_items(p_date date, p_limit integer, p_offset integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid; result jsonb;
BEGIN
 actor := net09_t1_private.assert_actor();
 IF p_date IS NULL OR p_limit IS DISTINCT FROM 20 OR p_offset IS NULL OR p_offset<0 OR p_offset>180 OR p_offset%20<>0
 THEN RAISE EXCEPTION 'NET09_INVALID' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT 1 FROM net09_t1_private.route_grants g JOIN public.routes r ON r.id=g.route_id AND r.purchase_order_id=g.purchase_order_id
   WHERE g.profile_id=actor AND r.route_date=p_date AND g.revoked_at IS NULL
   AND (g.expires_at IS NULL OR g.expires_at>statement_timestamp()))
 THEN RAISE EXCEPTION 'NET09_DENIED' USING ERRCODE='42501'; END IF;
 WITH authorized_orders AS (
   SELECT o.id, o.code, o.dispatch_date, o.supplier_id, o.supplier_name_snapshot,
          o.operational_status, o.commercial_version, o.synced_commercial_version
   FROM public.purchase_orders o
   WHERE EXISTS (
     SELECT 1 FROM public.routes r JOIN net09_t1_private.route_grants g
       ON g.route_id=r.id AND g.purchase_order_id=r.purchase_order_id
     WHERE r.purchase_order_id=o.id AND r.route_date=p_date AND g.profile_id=actor
       AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>statement_timestamp())
   )
 ), accessible AS (
   SELECT * FROM authorized_orders WHERE dispatch_date=p_date
 ), limited AS (
   SELECT o.*,i.id AS item_id,i.product_id,i.product_code_snapshot,i.product_name_snapshot,
          i.crates,i.birds_per_crate,i.display_order,z.route_line_count,z.assigned_crates_in_scope
   FROM accessible o JOIN public.purchase_order_items i ON i.purchase_order_id=o.id
   LEFT JOIN LATERAL (
     SELECT count(*) AS route_line_count,sum(l.assigned_crates)::bigint AS assigned_crates_in_scope
     FROM public.route_lines l
     JOIN public.routes r ON r.id=l.route_id AND r.purchase_order_id=o.id AND r.route_date=p_date
     JOIN net09_t1_private.route_grants g ON g.route_id=r.id AND g.purchase_order_id=r.purchase_order_id AND g.profile_id=actor
     WHERE l.purchase_order_item_id=i.id AND g.revoked_at IS NULL
       AND (g.expires_at IS NULL OR g.expires_at>statement_timestamp())
   ) z ON true
   ORDER BY o.id,i.display_order,i.id LIMIT p_limit+1 OFFSET p_offset
 ), ranked AS (
   SELECT *,row_number() OVER (ORDER BY id,display_order,item_id) rn FROM limited
 )
 SELECT jsonb_build_object(
   'items',coalesce(jsonb_agg(jsonb_build_object(
     'purchase_id',id,'purchase_code',code,'dispatch_date',dispatch_date,
     'supplier_id',supplier_id,'supplier_name',supplier_name_snapshot,
     'purchase_status',operational_status,'commercial_version',commercial_version,
     'synced_commercial_version',synced_commercial_version,
     'purchase_item_id',item_id,'product_id',product_id,'product_code',product_code_snapshot,
     'product_name',product_name_snapshot,'planned_crates',crates,'planned_birds_per_crate',birds_per_crate,
     'authorized_route_line_count',route_line_count,'assigned_crates_in_authorized_routes',assigned_crates_in_scope,
     'assignment_scope','authorized_routes_only','global_assignment_status','unverified',
     'received_crates',NULL,'received_status','not_accredited'
   ) ORDER BY rn) FILTER(WHERE rn<=p_limit),'[]'::jsonb),
   'limit',p_limit,'offset',p_offset,'has_more',coalesce(bool_or(rn>p_limit),false),
   'navigation_limit_reached',coalesce(bool_or(rn>p_limit),false) AND p_offset=180,
   'date_conflicts',(SELECT count(*) FROM authorized_orders WHERE dispatch_date IS DISTINCT FROM p_date),
   'purchases_without_items',(SELECT count(*) FROM accessible o WHERE NOT EXISTS (SELECT 1 FROM public.purchase_order_items i WHERE i.purchase_order_id=o.id)),
   'coverage',CASE WHEN coalesce(bool_or(rn>p_limit),false) OR (SELECT count(*) FROM authorized_orders WHERE dispatch_date IS DISTINCT FROM p_date)>0 THEN 'partial' ELSE 'unverified' END
 ) INTO result FROM ranked;
 RETURN result;
END $function$;
grant aveliza_net09_reader to current_user with inherit false, set false;
commit;
