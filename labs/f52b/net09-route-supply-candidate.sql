-- Candidate only: isolated CI; never execute against hosted data without approval.
-- Extend the existing least-privileged reader by one route column.
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('net09_t1_private.verified_actor()') IS NULL
 OR to_regclass('net09_t1_private.route_grants') IS NULL
 OR to_regprocedure('public.t1_ro_route_supply_v1(uuid,integer)') IS NOT NULL
 OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='aveliza_net09_reader' AND NOT rolsuper AND NOT rolbypassrls)
 THEN RAISE EXCEPTION 'F52B_PREREQUISITE'; END IF;
END $$;
GRANT SELECT(destination_id) ON public.routes TO aveliza_net09_reader;
GRANT aveliza_net09_reader TO CURRENT_USER WITH SET TRUE, INHERIT FALSE;
GRANT CREATE ON SCHEMA net09_t1_private TO aveliza_net09_reader;
SELECT set_config('f52b.admin_role', current_user, true);
SET LOCAL ROLE aveliza_net09_reader;
CREATE FUNCTION net09_t1_private.route_supply(p_route_id uuid,p_line_limit integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid; answer jsonb; invalid_line boolean;
BEGIN
 actor:=net09_t1_private.assert_actor();
 IF p_route_id IS NULL OR p_line_limit IS DISTINCT FROM 50 THEN
   RAISE EXCEPTION 'NET09_INVALID' USING ERRCODE='22023';
 END IF;
 IF NOT EXISTS(
   SELECT 1 FROM public.routes r
   JOIN net09_t1_private.route_grants g ON g.route_id=r.id AND g.purchase_order_id=r.purchase_order_id AND g.profile_id=actor
   JOIN public.purchase_orders o ON o.id=r.purchase_order_id
   WHERE r.id=p_route_id AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>statement_timestamp())
 ) THEN RAISE EXCEPTION 'NET09_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 WITH selected AS (
   SELECT l.purchase_order_item_id FROM public.route_lines l WHERE l.route_id=p_route_id
   ORDER BY l.display_order,l.id LIMIT p_line_limit+1
 )
 SELECT EXISTS(
   SELECT 1 FROM selected l LEFT JOIN public.purchase_order_items i ON i.id=l.purchase_order_item_id
   JOIN public.routes r ON r.id=p_route_id WHERE i.id IS NULL OR i.purchase_order_id<>r.purchase_order_id
 ) INTO invalid_line;
 IF invalid_line THEN RAISE EXCEPTION 'NET09_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 WITH selected AS (
   SELECT l.id,l.purchase_order_item_id,l.display_order,l.assigned_crates,l.actual_crates
   FROM public.route_lines l WHERE l.route_id=p_route_id ORDER BY l.display_order,l.id LIMIT p_line_limit+1
 ), ranked AS (SELECT *,row_number() OVER(ORDER BY display_order,id) rn FROM selected),
 projected AS (
   SELECT coalesce(jsonb_agg(jsonb_build_object('routeLineId',id,'purchaseOrderItemId',purchase_order_item_id,
     'assignedCrates',assigned_crates,'actualCrates',actual_crates) ORDER BY rn) FILTER(WHERE rn<=p_line_limit),'[]'::jsonb) lines,
     coalesce(bool_or(rn>p_line_limit),false) more FROM ranked
 )
 SELECT jsonb_build_object('routeId',r.id,'purchaseOrderId',r.purchase_order_id,'routeDate',r.route_date,
   'routeStatus',r.status,'routeVersion',r.version,'destinationId',r.destination_id,
   'lines',p.lines,'linesHasMore',p.more)
 INTO answer FROM public.routes r
 JOIN net09_t1_private.route_grants g ON g.route_id=r.id AND g.purchase_order_id=r.purchase_order_id AND g.profile_id=actor
 JOIN public.purchase_orders o ON o.id=r.purchase_order_id CROSS JOIN projected p
 WHERE r.id=p_route_id AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>statement_timestamp());
 IF answer IS NULL THEN RAISE EXCEPTION 'NET09_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 RETURN answer;
END $$;
REVOKE ALL ON FUNCTION net09_t1_private.route_supply(uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION net09_t1_private.route_supply(uuid,integer) TO authenticated;
SELECT set_config('role', current_setting('f52b.admin_role'), true);
REVOKE CREATE ON SCHEMA net09_t1_private FROM aveliza_net09_reader;
GRANT aveliza_net09_reader TO CURRENT_USER WITH SET FALSE, INHERIT FALSE;
CREATE FUNCTION public.t1_ro_route_supply_v1(p_route_id uuid,p_line_limit integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT net09_t1_private.route_supply(p_route_id,p_line_limit)
$$;
REVOKE ALL ON FUNCTION public.t1_ro_route_supply_v1(uuid,integer) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.t1_ro_route_supply_v1(uuid,integer) TO authenticated;
COMMIT;