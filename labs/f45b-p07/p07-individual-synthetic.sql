-- Synthetic CI fixture: original policy, without identity-specific preflight or seed.
CREATE TABLE persist07_sales_api.individual_read_grants (
 profile_id uuid PRIMARY KEY REFERENCES public.profiles(id),
 granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 revoked_at timestamptz
);
ALTER TABLE persist07_sales_api.individual_read_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE persist07_sales_api.individual_read_grants FORCE ROW LEVEL SECURITY;
REVOKE ALL ON persist07_sales_api.individual_read_grants FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION persist07_sales_api.can_read_orders()
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_claims jsonb; v_actor uuid; v_session uuid;
BEGIN
 IF session_user <> 'authenticator' OR current_setting('role',true) IS DISTINCT FROM 'authenticated' THEN RETURN false; END IF;
 BEGIN
  v_claims := nullif(current_setting('request.jwt.claims',true),'')::jsonb;
  IF jsonb_typeof(v_claims) IS DISTINCT FROM 'object'
    OR v_claims->>'role' IS DISTINCT FROM 'authenticated'
    OR v_claims->>'aud' IS DISTINCT FROM 'authenticated'
    OR v_claims->'is_anonymous' IS DISTINCT FROM 'false'::jsonb
    OR jsonb_typeof(v_claims->'exp') IS DISTINCT FROM 'number'
    OR (v_claims->>'exp')::numeric <= extract(epoch FROM statement_timestamp()) THEN RETURN false; END IF;
  v_actor := auth.uid(); v_session := (v_claims->>'session_id')::uuid;
  IF v_actor IS NULL OR v_session IS NULL OR v_actor IS DISTINCT FROM (v_claims->>'sub')::uuid THEN RETURN false; END IF;
 EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN false;
 END;
 RETURN EXISTS (
  SELECT 1 FROM auth.sessions s JOIN public.profiles p ON p.id=s.user_id
  WHERE s.id=v_session AND s.user_id=v_actor
    AND (s.not_after IS NULL OR s.not_after>statement_timestamp()) AND p.is_active
    AND (p.role::text IN ('administrator','buyer') OR
      (p.role::text='net09_viewer' AND EXISTS (
        SELECT 1 FROM persist07_sales_api.individual_read_grants g
        WHERE g.profile_id=p.id AND g.revoked_at IS NULL)))
 );
END $$;
