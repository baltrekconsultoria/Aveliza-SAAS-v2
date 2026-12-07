-- LOCAL CANDIDATE ONLY: do not apply. Formal migration, owner/RLS/ACL review,
-- session tests and approval required. No initial grants are inserted.
CREATE SCHEMA p07_verified_scope;
REVOKE ALL ON SCHEMA p07_verified_scope FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE p07_verified_scope.order_grants (
 profile_id uuid NOT NULL REFERENCES public.profiles(id),
 header_id text NOT NULL CHECK (header_id ~ '^[1-9][0-9]{0,9}$'),
 delivery_date date NOT NULL CHECK (delivery_date BETWEEN DATE '2026-11-01' AND DATE '2026-12-07'),
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz,
 PRIMARY KEY(profile_id,header_id,delivery_date)
);
ALTER TABLE p07_verified_scope.order_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE p07_verified_scope.order_grants FORCE ROW LEVEL SECURITY;
REVOKE ALL ON p07_verified_scope.order_grants FROM PUBLIC,anon,authenticated,service_role;
-- A privileged owner is used only for this boolean decision; never return rows.
-- Validate effective owner privileges and managed auth helper before installation.
CREATE FUNCTION public.p07_verified_order_scope_v1(p_delivery_date date,p_header_id text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT coalesce((coalesce(persist07_sales_api.can_read_orders(),false)
  AND p_delivery_date BETWEEN DATE '2026-11-01' AND DATE '2026-12-07'
  AND p_header_id ~ '^[1-9][0-9]{0,9}$'
  AND EXISTS(SELECT 1 FROM p07_verified_scope.order_grants g
    WHERE g.profile_id=auth.uid() AND g.header_id=p_header_id
      AND g.delivery_date=p_delivery_date AND g.revoked_at IS NULL
      AND g.expires_at>statement_timestamp())),false);
$$;
REVOKE ALL ON FUNCTION public.p07_verified_order_scope_v1(date,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p07_verified_order_scope_v1(date,text) TO authenticated;

-- Only IDs explicitly granted to this identity for this day; never Graph rows.
CREATE FUNCTION public.p07_verified_order_granted_ids_v1(p_delivery_date date,p_after_header_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE result jsonb;
BEGIN
 IF NOT coalesce(persist07_sales_api.can_read_orders(),false) THEN RAISE EXCEPTION 'P07_SCOPE_FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_delivery_date IS NULL OR p_delivery_date NOT BETWEEN DATE '2026-11-01' AND DATE '2026-12-07' THEN RAISE EXCEPTION 'P07_SCOPE_INVALID' USING ERRCODE='22023'; END IF;
 IF p_after_header_id IS NOT NULL AND p_after_header_id !~ '^[1-9][0-9]{0,9}$' THEN RAISE EXCEPTION 'P07_SCOPE_INVALID' USING ERRCODE='22023'; END IF;
 SELECT jsonb_build_object('ids',coalesce(jsonb_agg(header_id ORDER BY header_id COLLATE "C") FILTER (WHERE rn<=100),'[]'::jsonb),'has_more',coalesce(bool_or(rn>100),false),'next_cursor',CASE WHEN coalesce(bool_or(rn>100),false) THEN max(header_id COLLATE "C") FILTER(WHERE rn<=100) ELSE NULL END) INTO result
 FROM (SELECT g.header_id,row_number() OVER (ORDER BY g.header_id COLLATE "C") rn FROM p07_verified_scope.order_grants g
       WHERE g.profile_id=auth.uid() AND g.delivery_date=p_delivery_date AND g.revoked_at IS NULL AND g.expires_at>statement_timestamp() AND (p_after_header_id IS NULL OR g.header_id COLLATE "C">p_after_header_id COLLATE "C")
       ORDER BY g.header_id COLLATE "C" LIMIT 101) x;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.p07_verified_order_granted_ids_v1(date,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.p07_verified_order_granted_ids_v1(date,text) TO authenticated;
