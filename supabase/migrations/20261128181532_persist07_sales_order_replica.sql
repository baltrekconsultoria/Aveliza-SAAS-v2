-- PERSIST-07.3B.3.2 — Hosted Supabase migration for the Sales Order replica.
-- Additive: creates only persist07_sales / persist07_sales_api and two NOLOGIN
-- least-privilege roles. Does not alter T1, Auth, public.profiles or existing P06/P07 schemas.
DO $preflight$
BEGIN
  IF current_user NOT IN ('postgres','postgres_managed')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=current_user AND rolcanlogin AND NOT rolsuper AND rolcreatedb AND rolcreaterole AND rolbypassrls AND rolreplication)
     OR current_setting('server_version_num')::integer < 170000
     OR current_setting('server_version_num')::integer >= 180000
     OR to_regclass('public.profiles') IS NULL
     OR to_regclass('auth.sessions') IS NULL
     OR to_regprocedure('auth.uid()') IS NULL
     OR to_regprocedure('extensions.digest(bytea,text)') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticator')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name IN ('id','role','is_active') GROUP BY table_schema,table_name HAVING count(*)=3)
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='auth' AND table_name='sessions' AND column_name IN ('id','user_id','not_after') GROUP BY table_schema,table_name HAVING count(*)=3)
     OR to_regnamespace('persist07_sales') IS NOT NULL
     OR to_regnamespace('persist07_sales_api') IS NOT NULL
     OR EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('aveliza_p07_sales_reader','aveliza_p07_sales_writer'))
     OR to_regprocedure('public.p07_sales_orders_read(text,integer,integer)') IS NOT NULL
     OR to_regprocedure('public.p07_sales_sync_start(uuid,text,text,text)') IS NOT NULL
     OR to_regprocedure('public.p07_sales_apply_page(uuid,uuid,bigint,text,jsonb,jsonb,boolean)') IS NOT NULL
     OR to_regprocedure('public.p07_sales_sync_fail(uuid,text)') IS NOT NULL
  THEN RAISE EXCEPTION 'P07_SALES_MIGRATION_PRECONDITION_FAILED'; END IF;
END
$preflight$;

CREATE ROLE aveliza_p07_sales_reader NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
CREATE ROLE aveliza_p07_sales_writer NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
CREATE SCHEMA persist07_sales;
CREATE SCHEMA persist07_sales_api;
REVOKE ALL ON SCHEMA persist07_sales,persist07_sales_api FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA persist07_sales TO aveliza_p07_sales_reader,aveliza_p07_sales_writer;
GRANT USAGE ON SCHEMA persist07_sales_api TO aveliza_p07_sales_reader,aveliza_p07_sales_writer,authenticated,service_role;
GRANT USAGE ON SCHEMA extensions TO aveliza_p07_sales_writer;
GRANT EXECUTE ON FUNCTION extensions.digest(bytea,text) TO aveliza_p07_sales_writer;

-- The helper has no caller-supplied actor/session. It validates the live
-- PostgREST identity and only allows active administrator/buyer profiles.
CREATE FUNCTION persist07_sales_api.can_read_orders()
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE
  v_claims jsonb;
  v_actor uuid;
  v_session uuid;
BEGIN
  IF session_user <> 'authenticator'
     OR current_setting('role',true) IS DISTINCT FROM 'authenticated'
  THEN
    RETURN false;
  END IF;

  BEGIN
    v_claims := nullif(current_setting('request.jwt.claims',true),'')::jsonb;
    IF jsonb_typeof(v_claims) IS DISTINCT FROM 'object'
       OR v_claims->>'role' IS DISTINCT FROM 'authenticated'
       OR v_claims->>'aud' IS DISTINCT FROM 'authenticated'
       OR v_claims->'is_anonymous' IS DISTINCT FROM 'false'::jsonb
       OR jsonb_typeof(v_claims->'exp') IS DISTINCT FROM 'number'
       OR (v_claims->>'exp')::numeric <= extract(epoch FROM statement_timestamp())
    THEN
      RETURN false;
    END IF;

    v_actor := auth.uid();
    v_session := (v_claims->>'session_id')::uuid;
    IF v_actor IS NULL
       OR v_session IS NULL
       OR v_actor IS DISTINCT FROM (v_claims->>'sub')::uuid
    THEN
      RETURN false;
    END IF;
  EXCEPTION
    WHEN invalid_text_representation OR numeric_value_out_of_range THEN
      RETURN false;
  END;

  RETURN EXISTS (
    SELECT 1
    FROM auth.sessions s
    JOIN public.profiles p ON p.id=s.user_id
    WHERE s.id=v_session
      AND s.user_id=v_actor
      AND (s.not_after IS NULL OR s.not_after>statement_timestamp())
      AND p.is_active
      AND p.role::text IN ('administrator','buyer')
  );
END
$$;
REVOKE ALL ON FUNCTION persist07_sales_api.can_read_orders() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION persist07_sales_api.can_read_orders() TO aveliza_p07_sales_reader;

CREATE TABLE persist07_sales.source_sync_runs (
  run_id uuid PRIMARY KEY,
  scope text NOT NULL CHECK (scope IN ('PRODUCTIVE','SYNTHETIC_QA')),
  source_list text NOT NULL CHECK (source_list IN ('TBR_CLIENTES','TBR_CLIENTES_DETALLE')),
  run_kind text NOT NULL CHECK (run_kind IN ('BASELINE','DELTA','REBASELINE')),
  status text NOT NULL DEFAULT 'RUNNING' CHECK (status IN ('RUNNING','COMPLETED','FAILED')),
  page_count integer NOT NULL DEFAULT 0 CHECK (page_count>=0),
  item_count integer NOT NULL DEFAULT 0 CHECK (item_count>=0),
  issue_count integer NOT NULL DEFAULT 0 CHECK (issue_count>=0),
  error_code text CHECK (error_code IS NULL OR error_code ~ '^[A-Z0-9_]{1,80}$'),
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  completed_at timestamptz,
  UNIQUE(run_id,scope),
  CONSTRAINT source_sync_run_completion CHECK (
    (status='RUNNING' AND completed_at IS NULL)
    OR (status IN ('COMPLETED','FAILED') AND completed_at IS NOT NULL)
  )
);
CREATE UNIQUE INDEX source_sync_one_running_per_list
  ON persist07_sales.source_sync_runs(scope,source_list)
  WHERE status='RUNNING';

CREATE TABLE persist07_sales.source_cursors (
  scope text NOT NULL CHECK (scope IN ('PRODUCTIVE','SYNTHETIC_QA')),
  source_list text NOT NULL CHECK (source_list IN ('TBR_CLIENTES','TBR_CLIENTES_DETALLE')),
  cursor_url text,
  cursor_state text NOT NULL DEFAULT 'INITIAL' CHECK (cursor_state IN ('INITIAL','NEXT_PAGE','DELTA')),
  cursor_version bigint NOT NULL DEFAULT 0 CHECK (cursor_version>=0),
  last_run_id uuid,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(scope,source_list),
  CONSTRAINT source_cursor_last_run_scope_fk
    FOREIGN KEY(last_run_id,scope) REFERENCES persist07_sales.source_sync_runs(run_id,scope) ON DELETE RESTRICT,
  CONSTRAINT source_cursor_state_url CHECK (
    (cursor_state='INITIAL' AND cursor_url IS NULL)
    OR (cursor_state IN ('NEXT_PAGE','DELTA') AND cursor_url IS NOT NULL)
  )
);

CREATE TABLE persist07_sales.replication_state (
  scope text PRIMARY KEY CHECK (scope IN ('PRODUCTIVE','SYNTHETIC_QA')),
  header_baseline_completed_at timestamptz,
  detail_baseline_completed_at timestamptz,
  baseline_ready_at timestamptz,
  last_header_sync_at timestamptz,
  last_detail_sync_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT replication_baseline_coherence CHECK (
    baseline_ready_at IS NULL
    OR (header_baseline_completed_at IS NOT NULL AND detail_baseline_completed_at IS NOT NULL)
  )
);

CREATE TABLE persist07_sales.sales_order_headers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL CHECK (scope IN ('PRODUCTIVE','SYNTHETIC_QA')),
  source_system text NOT NULL DEFAULT 'SHAREPOINT' CHECK (source_system='SHAREPOINT'),
  external_id text NOT NULL CHECK (length(btrim(external_id)) BETWEEN 1 AND 240),
  display_label text,
  customer_name text,
  sales_status text,
  source_revision text,
  source_modified_at timestamptz,
  source_deleted_at timestamptz,
  raw_payload jsonb NOT NULL CHECK (jsonb_typeof(raw_payload)='object'),
  source_sync_run_id uuid NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(scope,source_system,external_id),
  UNIQUE(id,scope),
  CONSTRAINT sales_order_header_run_scope_fk
    FOREIGN KEY(source_sync_run_id,scope) REFERENCES persist07_sales.source_sync_runs(run_id,scope) ON DELETE RESTRICT
);
CREATE INDEX sales_order_headers_display_label_idx
  ON persist07_sales.sales_order_headers(scope,display_label);
CREATE INDEX sales_order_headers_customer_idx
  ON persist07_sales.sales_order_headers(scope,customer_name);

CREATE TABLE persist07_sales.sales_order_header_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL CHECK (scope IN ('PRODUCTIVE','SYNTHETIC_QA')),
  header_id uuid NOT NULL,
  source_revision text,
  version_key text NOT NULL CHECK (length(version_key) BETWEEN 1 AND 320),
  source_change text NOT NULL CHECK (source_change IN ('snapshot','added','modified','deleted')),
  source_modified_at timestamptz,
  raw_payload jsonb NOT NULL CHECK (jsonb_typeof(raw_payload)='object'),
  payload_sha256 text NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  observed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  source_sync_run_id uuid NOT NULL,
  UNIQUE(header_id,version_key),
  CONSTRAINT sales_order_header_version_scope_fk
    FOREIGN KEY(header_id,scope) REFERENCES persist07_sales.sales_order_headers(id,scope) ON DELETE RESTRICT,
  CONSTRAINT sales_order_header_version_run_scope_fk
    FOREIGN KEY(source_sync_run_id,scope) REFERENCES persist07_sales.source_sync_runs(run_id,scope) ON DELETE RESTRICT
);
CREATE INDEX sales_order_header_versions_history_idx
  ON persist07_sales.sales_order_header_versions(header_id,observed_at DESC);

CREATE TABLE persist07_sales.sales_order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL CHECK (scope IN ('PRODUCTIVE','SYNTHETIC_QA')),
  source_system text NOT NULL DEFAULT 'SHAREPOINT' CHECK (source_system='SHAREPOINT'),
  external_id text NOT NULL CHECK (length(btrim(external_id)) BETWEEN 1 AND 240),
  header_id uuid,
  display_label text,
  customer_name text,
  product_name text,
  bird_type text,
  supplier_name text,
  unit text,
  quantity numeric,
  female_quantity numeric,
  male_quantity numeric,
  presale_quantity numeric,
  presale_female_quantity numeric,
  presale_male_quantity numeric,
  link_status text NOT NULL DEFAULT 'PENDING'
    CHECK (link_status IN ('PENDING','LINKED','ORPHAN','AMBIGUOUS','CUSTOMER_MISMATCH')),
  source_revision text,
  source_modified_at timestamptz,
  source_deleted_at timestamptz,
  raw_payload jsonb NOT NULL CHECK (jsonb_typeof(raw_payload)='object'),
  source_sync_run_id uuid NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(scope,source_system,external_id),
  UNIQUE(id,scope),
  CONSTRAINT sales_order_line_header_scope_fk
    FOREIGN KEY(header_id,scope) REFERENCES persist07_sales.sales_order_headers(id,scope) ON DELETE RESTRICT,
  CONSTRAINT sales_order_line_run_scope_fk
    FOREIGN KEY(source_sync_run_id,scope) REFERENCES persist07_sales.source_sync_runs(run_id,scope) ON DELETE RESTRICT
);
CREATE INDEX sales_order_lines_header_idx
  ON persist07_sales.sales_order_lines(scope,header_id);
CREATE INDEX sales_order_lines_display_label_idx
  ON persist07_sales.sales_order_lines(scope,display_label);

CREATE TABLE persist07_sales.sales_order_line_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL CHECK (scope IN ('PRODUCTIVE','SYNTHETIC_QA')),
  line_id uuid NOT NULL,
  source_revision text,
  version_key text NOT NULL CHECK (length(version_key) BETWEEN 1 AND 320),
  source_change text NOT NULL CHECK (source_change IN ('snapshot','added','modified','deleted')),
  source_modified_at timestamptz,
  raw_payload jsonb NOT NULL CHECK (jsonb_typeof(raw_payload)='object'),
  payload_sha256 text NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  observed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  source_sync_run_id uuid NOT NULL,
  UNIQUE(line_id,version_key),
  CONSTRAINT sales_order_line_version_scope_fk
    FOREIGN KEY(line_id,scope) REFERENCES persist07_sales.sales_order_lines(id,scope) ON DELETE RESTRICT,
  CONSTRAINT sales_order_line_version_run_scope_fk
    FOREIGN KEY(source_sync_run_id,scope) REFERENCES persist07_sales.source_sync_runs(run_id,scope) ON DELETE RESTRICT
);
CREATE INDEX sales_order_line_versions_history_idx
  ON persist07_sales.sales_order_line_versions(line_id,observed_at DESC);

CREATE TABLE persist07_sales.sales_order_sync_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL CHECK (scope IN ('PRODUCTIVE','SYNTHETIC_QA')),
  source_list text NOT NULL CHECK (source_list IN ('TBR_CLIENTES','TBR_CLIENTES_DETALLE','CROSS_LIST')),
  external_id text,
  external_line_id text,
  source_revision text,
  issue_code text NOT NULL CHECK (issue_code IN (
    'duplicate_header_title','blank_header_title','blank_header_customer',
    'blank_detail_title','orphan_detail_title','customer_mismatch',
    'missing_source_revision','invalid_source_revision','missing_graph_item_id',
    'invalid_graph_item_id_type','invalid_graph_field_type'
  )),
  severity text NOT NULL CHECK (severity IN ('BLOCKING','REVIEW')),
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','RESOLVED')),
  issue_fingerprint text NOT NULL UNIQUE CHECK (issue_fingerprint ~ '^[0-9a-f]{64}$'),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details)='object'),
  occurrence_count integer NOT NULL DEFAULT 1 CHECK (occurrence_count>=1),
  first_seen_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  last_seen_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  resolved_at timestamptz,
  source_sync_run_id uuid NOT NULL,
  CONSTRAINT sales_order_issue_run_scope_fk
    FOREIGN KEY(source_sync_run_id,scope) REFERENCES persist07_sales.source_sync_runs(run_id,scope) ON DELETE RESTRICT,
  CONSTRAINT sync_issue_resolution CHECK (
    (status='OPEN' AND resolved_at IS NULL)
    OR (status='RESOLVED' AND resolved_at IS NOT NULL)
  )
);
CREATE INDEX sales_order_sync_issues_scope_status_idx
  ON persist07_sales.sales_order_sync_issues(scope,status,severity);
CREATE INDEX sales_order_sync_issues_external_idx
  ON persist07_sales.sales_order_sync_issues(scope,external_id,external_line_id);

CREATE TABLE persist07_sales.sync_page_receipts (
  request_key uuid PRIMARY KEY,
  run_id uuid NOT NULL,
  scope text NOT NULL CHECK (scope IN ('PRODUCTIVE','SYNTHETIC_QA')),
  source_list text NOT NULL CHECK (source_list IN ('TBR_CLIENTES','TBR_CLIENTES_DETALLE')),
  payload_sha256 text NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  cursor_version_before bigint NOT NULL CHECK (cursor_version_before>=0),
  cursor_version_after bigint NOT NULL CHECK (cursor_version_after>cursor_version_before),
  result_json jsonb NOT NULL CHECK (jsonb_typeof(result_json)='object'),
  committed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT sync_page_receipt_run_scope_fk
    FOREIGN KEY(run_id,scope) REFERENCES persist07_sales.source_sync_runs(run_id,scope) ON DELETE RESTRICT
);

CREATE TABLE persist07_sales.sales_order_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL CHECK (scope IN ('PRODUCTIVE','SYNTHETIC_QA')),
  header_id uuid,
  line_id uuid,
  field_key text NOT NULL CHECK (length(btrim(field_key)) BETWEEN 1 AND 120),
  original_value jsonb NOT NULL,
  corrected_value jsonb NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 500),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','REVOKED')),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  revoked_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  revoked_at timestamptz,
  revocation_reason text,
  UNIQUE(id,scope),
  CONSTRAINT sales_order_override_header_scope_fk
    FOREIGN KEY(header_id,scope) REFERENCES persist07_sales.sales_order_headers(id,scope) ON DELETE RESTRICT,
  CONSTRAINT sales_order_override_line_scope_fk
    FOREIGN KEY(line_id,scope) REFERENCES persist07_sales.sales_order_lines(id,scope) ON DELETE RESTRICT,
  CONSTRAINT sales_order_override_target CHECK (
    (header_id IS NOT NULL AND line_id IS NULL)
    OR (header_id IS NULL AND line_id IS NOT NULL)
  ),
  CONSTRAINT sales_order_override_revocation CHECK (
    (status='ACTIVE' AND revoked_by IS NULL AND revoked_at IS NULL)
    OR (status='REVOKED' AND revoked_by IS NOT NULL AND revoked_at IS NOT NULL)
  )
);
CREATE UNIQUE INDEX sales_order_header_override_active_idx
  ON persist07_sales.sales_order_overrides(scope,header_id,field_key)
  WHERE header_id IS NOT NULL AND status='ACTIVE';
CREATE UNIQUE INDEX sales_order_line_override_active_idx
  ON persist07_sales.sales_order_overrides(scope,line_id,field_key)
  WHERE line_id IS NOT NULL AND status='ACTIVE';

CREATE TABLE persist07_sales.sales_order_override_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL CHECK (scope IN ('PRODUCTIVE','SYNTHETIC_QA')),
  override_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('CREATED','REVOKED')),
  actor_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 500),
  before_value jsonb,
  after_value jsonb,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT sales_order_override_event_scope_fk
    FOREIGN KEY(override_id,scope) REFERENCES persist07_sales.sales_order_overrides(id,scope) ON DELETE RESTRICT
);
CREATE INDEX sales_order_override_events_history_idx
  ON persist07_sales.sales_order_override_events(override_id,occurred_at DESC);

-- RLS is enabled and forced on every private table. No browser role receives table grants.
DO $rls$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'source_sync_runs','source_cursors','replication_state',
    'sales_order_headers','sales_order_header_versions',
    'sales_order_lines','sales_order_line_versions',
    'sales_order_sync_issues','sync_page_receipts',
    'sales_order_overrides','sales_order_override_events'
  ] LOOP
    EXECUTE format('ALTER TABLE persist07_sales.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE persist07_sales.%I FORCE ROW LEVEL SECURITY',t);
  END LOOP;
END
$rls$;

-- Writer grants and RLS are narrow: sync functions own only ingestion tables.
GRANT SELECT,INSERT,UPDATE ON persist07_sales.source_sync_runs TO aveliza_p07_sales_writer;
GRANT SELECT,INSERT,UPDATE ON persist07_sales.source_cursors TO aveliza_p07_sales_writer;
GRANT SELECT,INSERT,UPDATE ON persist07_sales.replication_state TO aveliza_p07_sales_writer;
GRANT SELECT,INSERT,UPDATE ON persist07_sales.sales_order_headers TO aveliza_p07_sales_writer;
GRANT SELECT,INSERT,UPDATE ON persist07_sales.sales_order_lines TO aveliza_p07_sales_writer;
GRANT SELECT,INSERT ON persist07_sales.sales_order_header_versions TO aveliza_p07_sales_writer;
GRANT SELECT,INSERT ON persist07_sales.sales_order_line_versions TO aveliza_p07_sales_writer;
GRANT SELECT,INSERT,UPDATE ON persist07_sales.sales_order_sync_issues TO aveliza_p07_sales_writer;
GRANT SELECT,INSERT ON persist07_sales.sync_page_receipts TO aveliza_p07_sales_writer;

DO $writer_policies$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'source_sync_runs','source_cursors','replication_state',
    'sales_order_headers','sales_order_lines','sales_order_sync_issues'
  ] LOOP
    EXECUTE format('CREATE POLICY p07_sales_writer_all ON persist07_sales.%I FOR ALL TO aveliza_p07_sales_writer USING (true) WITH CHECK (true)',t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY[
    'sales_order_header_versions','sales_order_line_versions','sync_page_receipts'
  ] LOOP
    EXECUTE format('CREATE POLICY p07_sales_writer_select ON persist07_sales.%I FOR SELECT TO aveliza_p07_sales_writer USING (true)',t);
    EXECUTE format('CREATE POLICY p07_sales_writer_insert ON persist07_sales.%I FOR INSERT TO aveliza_p07_sales_writer WITH CHECK (true)',t);
  END LOOP;
END
$writer_policies$;

-- Reader can select normalized PRODUCTIVE data only. Raw payloads, versions,
-- cursor URLs, sync receipts and sync-run internals stay private.
GRANT SELECT ON persist07_sales.replication_state,
  persist07_sales.sales_order_headers,
  persist07_sales.sales_order_lines,
  persist07_sales.sales_order_sync_issues,
  persist07_sales.sales_order_overrides,
  persist07_sales.sales_order_override_events
TO aveliza_p07_sales_reader;

CREATE POLICY p07_sales_reader_state ON persist07_sales.replication_state
  FOR SELECT TO aveliza_p07_sales_reader
  USING (scope='PRODUCTIVE' AND persist07_sales_api.can_read_orders());

CREATE POLICY p07_sales_reader_headers ON persist07_sales.sales_order_headers
  FOR SELECT TO aveliza_p07_sales_reader
  USING (scope='PRODUCTIVE' AND source_deleted_at IS NULL AND persist07_sales_api.can_read_orders());

CREATE POLICY p07_sales_reader_lines ON persist07_sales.sales_order_lines
  FOR SELECT TO aveliza_p07_sales_reader
  USING (scope='PRODUCTIVE' AND source_deleted_at IS NULL AND persist07_sales_api.can_read_orders());

CREATE POLICY p07_sales_reader_issues ON persist07_sales.sales_order_sync_issues
  FOR SELECT TO aveliza_p07_sales_reader
  USING (scope='PRODUCTIVE' AND persist07_sales_api.can_read_orders());

CREATE POLICY p07_sales_reader_overrides ON persist07_sales.sales_order_overrides
  FOR SELECT TO aveliza_p07_sales_reader
  USING (scope='PRODUCTIVE' AND status='ACTIVE' AND persist07_sales_api.can_read_orders());

CREATE POLICY p07_sales_reader_override_events ON persist07_sales.sales_order_override_events
  FOR SELECT TO aveliza_p07_sales_reader
  USING (scope='PRODUCTIVE' AND persist07_sales_api.can_read_orders());

-- No direct grants to anon/authenticated/service_role. service_role only invokes
-- the two sync RPC wrappers; the SECURITY DEFINER writer remains NOLOGIN/NOBYPASSRLS.
REVOKE ALL ON ALL TABLES IN SCHEMA persist07_sales FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA persist07_sales FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA persist07_sales_api FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION persist07_sales_api.sync_start(
  p_run_id uuid,p_scope text,p_source_list text,p_run_kind text
)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $$
DECLARE
  v_run persist07_sales.source_sync_runs%ROWTYPE;
  v_cursor persist07_sales.source_cursors%ROWTYPE;
  v_previous_run persist07_sales.source_sync_runs%ROWTYPE;
  v_inserted integer := 0;
BEGIN
  IF current_setting('role',true) IS DISTINCT FROM 'service_role'
     OR p_run_id IS NULL
     OR p_scope NOT IN ('PRODUCTIVE','SYNTHETIC_QA')
     OR p_source_list NOT IN ('TBR_CLIENTES','TBR_CLIENTES_DETALLE')
     OR p_run_kind NOT IN ('BASELINE','DELTA','REBASELINE')
  THEN RAISE EXCEPTION 'P07_SALES_SYNC_DENIED' USING ERRCODE='42501'; END IF;

  INSERT INTO persist07_sales.source_sync_runs(run_id,scope,source_list,run_kind)
  VALUES(p_run_id,p_scope,p_source_list,p_run_kind)
  ON CONFLICT(run_id) DO NOTHING;
  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  SELECT * INTO v_run FROM persist07_sales.source_sync_runs
  WHERE run_id=p_run_id FOR UPDATE;
  IF NOT FOUND OR v_run.scope IS DISTINCT FROM p_scope
     OR v_run.source_list IS DISTINCT FROM p_source_list
     OR v_run.run_kind IS DISTINCT FROM p_run_kind
  THEN RAISE EXCEPTION 'P07_SALES_SYNC_RUN_CONFLICT' USING ERRCODE='23505'; END IF;
  IF v_run.status IS DISTINCT FROM 'RUNNING' THEN
    RAISE EXCEPTION 'P07_SALES_SYNC_RUN_NOT_ACTIVE' USING ERRCODE='55000';
  END IF;

  INSERT INTO persist07_sales.source_cursors(scope,source_list)
  VALUES(p_scope,p_source_list) ON CONFLICT(scope,source_list) DO NOTHING;
  INSERT INTO persist07_sales.replication_state(scope)
  VALUES(p_scope) ON CONFLICT(scope) DO NOTHING;

  SELECT * INTO v_cursor FROM persist07_sales.source_cursors
  WHERE scope=p_scope AND source_list=p_source_list FOR UPDATE;

  IF v_cursor.last_run_id IS NOT NULL THEN
    SELECT * INTO v_previous_run FROM persist07_sales.source_sync_runs
    WHERE run_id=v_cursor.last_run_id;
    IF v_previous_run.run_id IS NULL
       OR v_previous_run.scope IS DISTINCT FROM p_scope
       OR v_previous_run.source_list IS DISTINCT FROM p_source_list
    THEN RAISE EXCEPTION 'P07_SALES_CURSOR_RUN_CONFLICT' USING ERRCODE='23505'; END IF;
  END IF;

  IF p_run_kind='REBASELINE' THEN
    IF v_inserted=1 THEN
      UPDATE persist07_sales.source_cursors
      SET cursor_url=NULL,cursor_state='INITIAL',cursor_version=cursor_version+1,
          last_run_id=p_run_id,updated_at=clock_timestamp()
      WHERE scope=p_scope AND source_list=p_source_list
      RETURNING * INTO v_cursor;
      UPDATE persist07_sales.replication_state
      SET header_baseline_completed_at=CASE WHEN p_source_list='TBR_CLIENTES' THEN NULL ELSE header_baseline_completed_at END,
          detail_baseline_completed_at=CASE WHEN p_source_list='TBR_CLIENTES_DETALLE' THEN NULL ELSE detail_baseline_completed_at END,
          baseline_ready_at=NULL,updated_at=clock_timestamp()
      WHERE scope=p_scope;
    ELSIF v_cursor.last_run_id IS DISTINCT FROM p_run_id
       OR v_cursor.cursor_state NOT IN ('INITIAL','NEXT_PAGE') THEN
      RAISE EXCEPTION 'P07_SALES_CURSOR_OWNED_BY_OTHER_RUN' USING ERRCODE='55000';
    END IF;

  ELSIF v_cursor.cursor_state='INITIAL' THEN
    IF p_run_kind='DELTA' THEN
      RAISE EXCEPTION 'P07_SALES_BASELINE_REQUIRED' USING ERRCODE='55000';
    ELSIF v_cursor.last_run_id IS NULL AND v_inserted=1 THEN
      UPDATE persist07_sales.source_cursors
      SET last_run_id=p_run_id,updated_at=clock_timestamp()
      WHERE scope=p_scope AND source_list=p_source_list RETURNING * INTO v_cursor;
    ELSIF v_cursor.last_run_id IS DISTINCT FROM p_run_id THEN
      IF v_inserted=1 AND v_previous_run.status='FAILED' AND v_previous_run.run_kind=p_run_kind THEN
        UPDATE persist07_sales.source_cursors
        SET last_run_id=p_run_id,updated_at=clock_timestamp()
        WHERE scope=p_scope AND source_list=p_source_list RETURNING * INTO v_cursor;
      ELSE
        RAISE EXCEPTION 'P07_SALES_CURSOR_OWNED_BY_OTHER_RUN' USING ERRCODE='55000';
      END IF;
    END IF;

  ELSIF v_cursor.cursor_state='NEXT_PAGE' THEN
    IF v_cursor.last_run_id IS DISTINCT FROM p_run_id THEN
      IF v_inserted=1 AND v_previous_run.status='FAILED' AND v_previous_run.run_kind=p_run_kind THEN
        UPDATE persist07_sales.source_cursors
        SET last_run_id=p_run_id,updated_at=clock_timestamp()
        WHERE scope=p_scope AND source_list=p_source_list RETURNING * INTO v_cursor;
      ELSE
        RAISE EXCEPTION 'P07_SALES_CURSOR_OWNED_BY_OTHER_RUN' USING ERRCODE='55000';
      END IF;
    END IF;

  ELSIF v_cursor.cursor_state='DELTA' THEN
    IF p_run_kind='BASELINE' THEN
      RAISE EXCEPTION 'P07_SALES_REBASELINE_REQUIRED' USING ERRCODE='55000';
    ELSIF v_cursor.last_run_id IS DISTINCT FROM p_run_id THEN
      IF v_inserted=1 AND (v_cursor.last_run_id IS NULL OR v_previous_run.status IN ('COMPLETED','FAILED')) THEN
        UPDATE persist07_sales.source_cursors
        SET last_run_id=p_run_id,updated_at=clock_timestamp()
        WHERE scope=p_scope AND source_list=p_source_list RETURNING * INTO v_cursor;
      ELSE
        RAISE EXCEPTION 'P07_SALES_CURSOR_OWNED_BY_OTHER_RUN' USING ERRCODE='55000';
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object('run_id',v_run.run_id,'scope',v_run.scope,'source_list',v_run.source_list,
    'run_kind',v_run.run_kind,'status',v_run.status,'cursor_version',v_cursor.cursor_version,
    'cursor_state',v_cursor.cursor_state,'cursor_url',v_cursor.cursor_url);
END
$$;

CREATE FUNCTION persist07_sales_api.sync_apply_page(
  p_run_id uuid,
  p_request_key uuid,
  p_expected_cursor_version bigint,
  p_next_cursor text,
  p_items jsonb,
  p_issues jsonb,
  p_final_page boolean
)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $$
DECLARE
  v_run persist07_sales.source_sync_runs%ROWTYPE;
  v_cursor persist07_sales.source_cursors%ROWTYPE;
  v_receipt persist07_sales.sync_page_receipts%ROWTYPE;
  v_item jsonb;
  v_issue jsonb;
  v_scope text;
  v_list text;
  v_external_id text;
  v_revision text;
  v_change text;
  v_version_key text;
  v_raw jsonb;
  v_raw_hash text;
  v_payload_hash text;
  v_modified_at timestamptz;
  v_entity_id uuid;
  v_existing_hash text;
  v_issue_code text;
  v_issue_list text;
  v_issue_severity text;
  v_issue_external_id text;
  v_issue_line_id text;
  v_issue_revision text;
  v_issue_fingerprint text;
  v_issue_details jsonb;
  v_qty numeric;
  v_female numeric;
  v_male numeric;
  v_presale numeric;
  v_presale_female numeric;
  v_presale_male numeric;
  v_items_count integer := 0;
  v_issues_count integer := 0;
  v_mapping_issues_count integer := 0;
  v_run_issues_count integer := 0;
  v_cursor_after bigint;
  v_result jsonb;
BEGIN
  IF current_setting('role',true) IS DISTINCT FROM 'service_role'
     OR p_run_id IS NULL OR p_request_key IS NULL
     OR p_expected_cursor_version IS NULL OR p_expected_cursor_version<0
     OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_typeof(p_issues) IS DISTINCT FROM 'array'
     OR p_final_page IS NULL
     OR p_next_cursor IS NULL OR length(p_next_cursor)>32768
     OR p_next_cursor !~ '^https://graph\.microsoft\.com/v1\.0/sites/[^/]+/lists/[^/]+/items/delta([?].*)?$'
  THEN
    RAISE EXCEPTION 'P07_SALES_BAD_PAGE' USING ERRCODE='22023';
  END IF;

  v_payload_hash := encode(extensions.digest(
    convert_to(jsonb_build_object(
      'run_id',p_run_id,
      'expected_cursor_version',p_expected_cursor_version,
      'next_cursor',p_next_cursor,
      'items',p_items,
      'issues',p_issues,
      'final_page',p_final_page
    )::text,'UTF8'),'sha256'),'hex');

  SELECT * INTO v_receipt
  FROM persist07_sales.sync_page_receipts
  WHERE request_key=p_request_key;

  IF FOUND THEN
    IF v_receipt.run_id IS DISTINCT FROM p_run_id
       OR v_receipt.payload_sha256 IS DISTINCT FROM v_payload_hash
    THEN
      RAISE EXCEPTION 'P07_SALES_IDEMPOTENCY_CONFLICT' USING ERRCODE='23505';
    END IF;
    RETURN v_receipt.result_json || jsonb_build_object('replayed',true);
  END IF;

  SELECT * INTO v_run
  FROM persist07_sales.source_sync_runs
  WHERE run_id=p_run_id
  FOR UPDATE;

  IF NOT FOUND OR v_run.status IS DISTINCT FROM 'RUNNING' THEN
    RAISE EXCEPTION 'P07_SALES_SYNC_RUN_NOT_ACTIVE' USING ERRCODE='55000';
  END IF;

  v_scope := v_run.scope;
  v_list := v_run.source_list;

  SELECT * INTO v_cursor
  FROM persist07_sales.source_cursors
  WHERE scope=v_scope AND source_list=v_list
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'P07_SALES_CURSOR_NOT_FOUND' USING ERRCODE='55000'; END IF;
  IF v_cursor.last_run_id IS DISTINCT FROM p_run_id THEN
    RAISE EXCEPTION 'P07_SALES_SYNC_RUN_NOT_CURSOR_OWNER' USING ERRCODE='55000';
  END IF;
  IF v_cursor.cursor_version IS DISTINCT FROM p_expected_cursor_version THEN
    RAISE EXCEPTION 'P07_SALES_CURSOR_VERSION_CONFLICT' USING ERRCODE='40001';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    IF jsonb_typeof(v_item) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'P07_SALES_BAD_ITEM' USING ERRCODE='22023';
    END IF;

    v_external_id := nullif(btrim(v_item->>'external_id'),'');
    v_revision := nullif(v_item->>'source_revision','');
    v_change := v_item->>'source_change';
    v_raw := v_item->'raw_payload';

    IF v_external_id IS NULL OR length(v_external_id)>240
       OR v_change IS NULL
       OR v_change NOT IN ('snapshot','added','modified','deleted')
       OR jsonb_typeof(v_raw) IS DISTINCT FROM 'object'
       OR (v_item ? 'source_revision' AND jsonb_typeof(v_item->'source_revision') NOT IN ('string','null'))
       OR (v_revision IS NOT NULL AND length(v_revision)>240)
    THEN
      RAISE EXCEPTION 'P07_SALES_BAD_ITEM' USING ERRCODE='22023';
    END IF;

    BEGIN
      v_modified_at := nullif(v_item->>'source_modified_at','')::timestamptz;
      v_qty := nullif(v_item->>'quantity','')::numeric;
      v_female := nullif(v_item->>'female_quantity','')::numeric;
      v_male := nullif(v_item->>'male_quantity','')::numeric;
      v_presale := nullif(v_item->>'presale_quantity','')::numeric;
      v_presale_female := nullif(v_item->>'presale_female_quantity','')::numeric;
      v_presale_male := nullif(v_item->>'presale_male_quantity','')::numeric;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'P07_SALES_BAD_ITEM_VALUE' USING ERRCODE='22023';
    END;

    v_raw_hash := encode(extensions.digest(convert_to(v_raw::text,'UTF8'),'sha256'),'hex');
    v_version_key := CASE WHEN v_revision IS NOT NULL THEN v_revision
      WHEN v_change='deleted' THEN 'tombstone:'||v_raw_hash ELSE 'unversioned:'||v_raw_hash END;

    IF v_list='TBR_CLIENTES' THEN
      IF v_change='deleted' THEN
        INSERT INTO persist07_sales.sales_order_headers(
          scope,external_id,source_revision,source_modified_at,source_deleted_at,
          raw_payload,source_sync_run_id,observed_at
        ) VALUES(
          v_scope,v_external_id,NULL,v_modified_at,clock_timestamp(),
          v_raw,p_run_id,clock_timestamp()
        )
        ON CONFLICT(scope,source_system,external_id) DO UPDATE SET
          source_revision=NULL,
          source_modified_at=EXCLUDED.source_modified_at,
          source_deleted_at=clock_timestamp(),
          source_sync_run_id=EXCLUDED.source_sync_run_id,
          observed_at=EXCLUDED.observed_at,
          updated_at=clock_timestamp()
        RETURNING id INTO v_entity_id;
      ELSE
        INSERT INTO persist07_sales.sales_order_headers(
          scope,external_id,display_label,customer_name,sales_status,
          source_revision,source_modified_at,source_deleted_at,raw_payload,
          source_sync_run_id,observed_at
        ) VALUES(
          v_scope,v_external_id,v_item->>'display_label',v_item->>'customer_name',
          v_item->>'sales_status',v_revision,v_modified_at,NULL,v_raw,p_run_id,clock_timestamp()
        )
        ON CONFLICT(scope,source_system,external_id) DO UPDATE SET
          display_label=EXCLUDED.display_label,
          customer_name=EXCLUDED.customer_name,
          sales_status=EXCLUDED.sales_status,
          source_revision=EXCLUDED.source_revision,
          source_modified_at=EXCLUDED.source_modified_at,
          source_deleted_at=NULL,
          raw_payload=EXCLUDED.raw_payload,
          source_sync_run_id=EXCLUDED.source_sync_run_id,
          observed_at=EXCLUDED.observed_at,
          updated_at=clock_timestamp()
        RETURNING id INTO v_entity_id;
      END IF;

      INSERT INTO persist07_sales.sales_order_header_versions(
        scope,header_id,source_revision,version_key,source_change,source_modified_at,
        raw_payload,payload_sha256,source_sync_run_id
      ) VALUES(
        v_scope,v_entity_id,v_revision,v_version_key,v_change,v_modified_at,v_raw,v_raw_hash,p_run_id
      )
      ON CONFLICT(header_id,version_key) DO NOTHING;

      SELECT payload_sha256 INTO v_existing_hash
      FROM persist07_sales.sales_order_header_versions
      WHERE header_id=v_entity_id AND version_key=v_version_key;
      IF v_existing_hash IS DISTINCT FROM v_raw_hash THEN
        RAISE EXCEPTION 'P07_SALES_SOURCE_REVISION_CONFLICT' USING ERRCODE='23505';
      END IF;

    ELSE
      IF v_change='deleted' THEN
        INSERT INTO persist07_sales.sales_order_lines(
          scope,external_id,source_revision,source_modified_at,source_deleted_at,
          raw_payload,source_sync_run_id,observed_at,link_status
        ) VALUES(
          v_scope,v_external_id,NULL,v_modified_at,clock_timestamp(),
          v_raw,p_run_id,clock_timestamp(),'PENDING'
        )
        ON CONFLICT(scope,source_system,external_id) DO UPDATE SET
          source_revision=NULL,
          source_modified_at=EXCLUDED.source_modified_at,
          source_deleted_at=clock_timestamp(),
          source_sync_run_id=EXCLUDED.source_sync_run_id,
          observed_at=EXCLUDED.observed_at,
          updated_at=clock_timestamp()
        RETURNING id INTO v_entity_id;
      ELSE
        INSERT INTO persist07_sales.sales_order_lines(
          scope,external_id,display_label,customer_name,product_name,bird_type,
          supplier_name,unit,quantity,female_quantity,male_quantity,
          presale_quantity,presale_female_quantity,presale_male_quantity,
          source_revision,source_modified_at,source_deleted_at,raw_payload,
          source_sync_run_id,observed_at,link_status
        ) VALUES(
          v_scope,v_external_id,v_item->>'display_label',v_item->>'customer_name',
          v_item->>'product_name',v_item->>'bird_type',v_item->>'supplier_name',
          v_item->>'unit',v_qty,v_female,v_male,v_presale,v_presale_female,v_presale_male,
          v_revision,v_modified_at,NULL,v_raw,p_run_id,clock_timestamp(),'PENDING'
        )
        ON CONFLICT(scope,source_system,external_id) DO UPDATE SET
          display_label=EXCLUDED.display_label,
          customer_name=EXCLUDED.customer_name,
          product_name=EXCLUDED.product_name,
          bird_type=EXCLUDED.bird_type,
          supplier_name=EXCLUDED.supplier_name,
          unit=EXCLUDED.unit,
          quantity=EXCLUDED.quantity,
          female_quantity=EXCLUDED.female_quantity,
          male_quantity=EXCLUDED.male_quantity,
          presale_quantity=EXCLUDED.presale_quantity,
          presale_female_quantity=EXCLUDED.presale_female_quantity,
          presale_male_quantity=EXCLUDED.presale_male_quantity,
          source_revision=EXCLUDED.source_revision,
          source_modified_at=EXCLUDED.source_modified_at,
          source_deleted_at=NULL,
          raw_payload=EXCLUDED.raw_payload,
          source_sync_run_id=EXCLUDED.source_sync_run_id,
          observed_at=EXCLUDED.observed_at,
          updated_at=clock_timestamp()
        RETURNING id INTO v_entity_id;
      END IF;

      INSERT INTO persist07_sales.sales_order_line_versions(
        scope,line_id,source_revision,version_key,source_change,source_modified_at,
        raw_payload,payload_sha256,source_sync_run_id
      ) VALUES(
        v_scope,v_entity_id,v_revision,v_version_key,v_change,v_modified_at,v_raw,v_raw_hash,p_run_id
      )
      ON CONFLICT(line_id,version_key) DO NOTHING;

      SELECT payload_sha256 INTO v_existing_hash
      FROM persist07_sales.sales_order_line_versions
      WHERE line_id=v_entity_id AND version_key=v_version_key;
      IF v_existing_hash IS DISTINCT FROM v_raw_hash THEN
        RAISE EXCEPTION 'P07_SALES_SOURCE_REVISION_CONFLICT' USING ERRCODE='23505';
      END IF;
    END IF;

    v_items_count := v_items_count+1;
  END LOOP;

  -- Only a completed full enumeration can tombstone records not observed in a rebaseline.
  IF p_final_page AND v_run.run_kind='REBASELINE' THEN
    IF v_list='TBR_CLIENTES' THEN
      FOR v_item IN
        SELECT jsonb_build_object('id',h.id,'source_revision',h.source_revision,'raw_payload',h.raw_payload)
        FROM persist07_sales.sales_order_headers h
        WHERE h.scope=v_scope AND h.source_deleted_at IS NULL AND h.source_sync_run_id IS DISTINCT FROM p_run_id
        FOR UPDATE
      LOOP
        v_entity_id := (v_item->>'id')::uuid;
        v_raw_hash := encode(extensions.digest(convert_to((v_item->'raw_payload')::text,'UTF8'),'sha256'),'hex');
        INSERT INTO persist07_sales.sales_order_header_versions(scope,header_id,source_revision,version_key,source_change,source_modified_at,raw_payload,payload_sha256,source_sync_run_id)
        VALUES(v_scope,v_entity_id,v_item->>'source_revision','rebaseline:'||p_run_id::text,'deleted',NULL,v_item->'raw_payload',v_raw_hash,p_run_id)
        ON CONFLICT(header_id,version_key) DO NOTHING;
        UPDATE persist07_sales.sales_order_headers
        SET source_revision=NULL,source_deleted_at=clock_timestamp(),source_sync_run_id=p_run_id,observed_at=clock_timestamp(),updated_at=clock_timestamp()
        WHERE id=v_entity_id AND scope=v_scope;
      END LOOP;
    ELSE
      FOR v_item IN
        SELECT jsonb_build_object('id',l.id,'source_revision',l.source_revision,'raw_payload',l.raw_payload)
        FROM persist07_sales.sales_order_lines l
        WHERE l.scope=v_scope AND l.source_deleted_at IS NULL AND l.source_sync_run_id IS DISTINCT FROM p_run_id
        FOR UPDATE
      LOOP
        v_entity_id := (v_item->>'id')::uuid;
        v_raw_hash := encode(extensions.digest(convert_to((v_item->'raw_payload')::text,'UTF8'),'sha256'),'hex');
        INSERT INTO persist07_sales.sales_order_line_versions(scope,line_id,source_revision,version_key,source_change,source_modified_at,raw_payload,payload_sha256,source_sync_run_id)
        VALUES(v_scope,v_entity_id,v_item->>'source_revision','rebaseline:'||p_run_id::text,'deleted',NULL,v_item->'raw_payload',v_raw_hash,p_run_id)
        ON CONFLICT(line_id,version_key) DO NOTHING;
        UPDATE persist07_sales.sales_order_lines
        SET source_revision=NULL,source_deleted_at=clock_timestamp(),source_sync_run_id=p_run_id,observed_at=clock_timestamp(),updated_at=clock_timestamp()
        WHERE id=v_entity_id AND scope=v_scope;
      END LOOP;
    END IF;
  END IF;

  -- Reconcile Title only when exactly one non-deleted header matches.
  -- Customer mismatch is retained as a blocking link state, not silently repaired.
  WITH header_matches AS (
    SELECT l.id AS line_id,
           count(h.id)::integer AS match_count,
           min(h.id::text)::uuid AS header_id,
           min(h.customer_name) AS customer_name
    FROM persist07_sales.sales_order_lines l
    LEFT JOIN persist07_sales.sales_order_headers h
      ON h.scope=l.scope
     AND h.display_label=l.display_label
     AND h.source_deleted_at IS NULL
    WHERE l.scope=v_scope AND l.source_deleted_at IS NULL
    GROUP BY l.id
  )
  UPDATE persist07_sales.sales_order_lines l
  SET
    header_id = CASE WHEN m.match_count=1 THEN m.header_id ELSE NULL END,
    link_status = CASE
      WHEN nullif(btrim(l.display_label),'') IS NULL THEN 'ORPHAN'
      WHEN m.match_count=0 THEN 'ORPHAN'
      WHEN m.match_count>1 THEN 'AMBIGUOUS'
      WHEN nullif(btrim(l.customer_name),'') IS NOT NULL
       AND nullif(btrim(m.customer_name),'') IS NOT NULL
       AND l.customer_name IS DISTINCT FROM m.customer_name THEN 'CUSTOMER_MISMATCH'
      ELSE 'LINKED'
    END,
    updated_at=clock_timestamp()
  FROM header_matches m
  WHERE l.id=m.line_id;

  FOR v_item IN
    SELECT jsonb_build_object(
      'external_line_id',l.external_id,
      'source_revision',l.source_revision,
      'display_label',l.display_label,
      'link_status',l.link_status
    )
    FROM persist07_sales.sales_order_lines l
    WHERE l.scope=v_scope
      AND l.source_deleted_at IS NULL
      AND l.link_status IN ('ORPHAN','AMBIGUOUS','CUSTOMER_MISMATCH')
  LOOP
    v_issue_code := CASE v_item->>'link_status'
      WHEN 'ORPHAN' THEN 'orphan_detail_title'
      WHEN 'AMBIGUOUS' THEN 'duplicate_header_title'
      ELSE 'customer_mismatch'
    END;
    v_issue_fingerprint := encode(extensions.digest(convert_to(
      v_scope||'|TBR_CLIENTES_DETALLE|'||(v_item->>'external_line_id')||'|'||
      v_issue_code||'|'||coalesce(v_item->>'source_revision',''),'UTF8'),'sha256'),'hex');

    INSERT INTO persist07_sales.sales_order_sync_issues(
      scope,source_list,external_line_id,source_revision,issue_code,severity,
      issue_fingerprint,details,source_sync_run_id
    ) VALUES(
      v_scope,'TBR_CLIENTES_DETALLE',v_item->>'external_line_id',
      v_item->>'source_revision',v_issue_code,'BLOCKING',v_issue_fingerprint,
      jsonb_build_object('display_label',v_item->>'display_label','link_status',v_item->>'link_status'),
      p_run_id
    )
    ON CONFLICT(issue_fingerprint) DO UPDATE SET
      severity='BLOCKING',status='OPEN',details=EXCLUDED.details,
      occurrence_count=persist07_sales.sales_order_sync_issues.occurrence_count
        + CASE WHEN persist07_sales.sales_order_sync_issues.source_sync_run_id IS DISTINCT FROM EXCLUDED.source_sync_run_id THEN 1 ELSE 0 END,
      last_seen_at=clock_timestamp(),resolved_at=NULL,source_sync_run_id=p_run_id;

    v_mapping_issues_count := v_mapping_issues_count+1;
  END LOOP;

  FOR v_issue IN SELECT value FROM jsonb_array_elements(p_issues)
  LOOP
    IF jsonb_typeof(v_issue) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'P07_SALES_BAD_ISSUE' USING ERRCODE='22023';
    END IF;
    v_issue_code := v_issue->>'code';
    v_issue_list := coalesce(v_issue->>'source_list',v_list);
    v_issue_severity := upper(coalesce(v_issue->>'severity','blocking'));
    v_issue_external_id := nullif(v_issue->>'external_id','');
    v_issue_line_id := nullif(v_issue->>'external_line_id','');
    v_issue_revision := nullif(v_issue->>'source_revision','');
    v_issue_details := coalesce(v_issue->'details','{}'::jsonb);

    IF v_issue_code IS NULL OR v_issue_list IS NULL
    OR v_issue_severity NOT IN ('BLOCKING','REVIEW')
    OR v_issue_code NOT IN (
      'duplicate_header_title','blank_header_title','blank_header_customer',
      'blank_detail_title','orphan_detail_title','customer_mismatch',
      'missing_source_revision','invalid_source_revision','missing_graph_item_id',
      'invalid_graph_item_id_type','invalid_graph_field_type'
    )
    OR v_issue_list NOT IN ('TBR_CLIENTES','TBR_CLIENTES_DETALLE','CROSS_LIST')
    OR jsonb_typeof(v_issue_details) IS DISTINCT FROM 'object'
    THEN
      RAISE EXCEPTION 'P07_SALES_BAD_ISSUE' USING ERRCODE='22023';
    END IF;

    v_issue_fingerprint := encode(extensions.digest(convert_to(
      v_scope||'|'||v_issue_list||'|'||coalesce(v_issue_external_id,'')||'|'||
      coalesce(v_issue_line_id,'')||'|'||v_issue_code||'|'||coalesce(v_issue_revision,''),'UTF8'),'sha256'),'hex');

    INSERT INTO persist07_sales.sales_order_sync_issues(
      scope,source_list,external_id,external_line_id,source_revision,
      issue_code,severity,issue_fingerprint,details,source_sync_run_id
    ) VALUES(
      v_scope,v_issue_list,v_issue_external_id,v_issue_line_id,v_issue_revision,
      v_issue_code,v_issue_severity,v_issue_fingerprint,v_issue_details,p_run_id
    )
    ON CONFLICT(issue_fingerprint) DO UPDATE SET
      severity=EXCLUDED.severity,status='OPEN',details=EXCLUDED.details,
      occurrence_count=persist07_sales.sales_order_sync_issues.occurrence_count
        + CASE WHEN persist07_sales.sales_order_sync_issues.source_sync_run_id IS DISTINCT FROM EXCLUDED.source_sync_run_id THEN 1 ELSE 0 END,
      last_seen_at=clock_timestamp(),resolved_at=NULL,source_sync_run_id=p_run_id;

    v_issues_count := v_issues_count+1;
  END LOOP;

  -- Resolve source diagnostics only after the source item has a usable
  -- revision or is tombstoned. Keep the exact current-page fingerprint OPEN.
  UPDATE persist07_sales.sales_order_sync_issues i
  SET status='RESOLVED',resolved_at=clock_timestamp()
  WHERE i.scope=v_scope AND i.source_list=v_list AND i.status='OPEN'
    AND NOT (i.source_list='TBR_CLIENTES_DETALLE'
      AND i.issue_code IN ('orphan_detail_title','duplicate_header_title','customer_mismatch'))
    AND EXISTS (
      SELECT 1 FROM jsonb_array_elements(p_items) item(value)
      WHERE (item.value->>'source_change'='deleted'
             OR nullif(item.value->>'source_revision','') IS NOT NULL)
        AND (
          (v_list='TBR_CLIENTES' AND i.external_id=item.value->>'external_id')
          OR (v_list='TBR_CLIENTES_DETALLE'
              AND (i.external_line_id=item.value->>'external_id'
                   OR i.external_id=item.value->>'external_id'))
        )
    )
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(p_issues) issue(value)
      WHERE coalesce(issue.value->>'source_list',v_list)=i.source_list
        AND issue.value->>'code'=i.issue_code
        AND i.issue_fingerprint=encode(extensions.digest(convert_to(
          v_scope||'|'||coalesce(issue.value->>'source_list',v_list)||'|'||
          coalesce(nullif(issue.value->>'external_id',''),'')||'|'||
          coalesce(nullif(issue.value->>'external_line_id',''),'')||'|'||
          (issue.value->>'code')||'|'||
          coalesce(nullif(issue.value->>'source_revision',''),''),
          'UTF8'),'sha256'),'hex')
    );

  -- Mapping issues are reconciled against current normalized links. A valid
  -- link/tombstone resolves them; a newer fingerprint supersedes the old one.
  UPDATE persist07_sales.sales_order_sync_issues i
  SET status='RESOLVED',resolved_at=clock_timestamp()
  WHERE i.scope=v_scope AND i.source_list='TBR_CLIENTES_DETALLE'
    AND i.issue_code IN ('orphan_detail_title','duplicate_header_title','customer_mismatch')
    AND i.status='OPEN'
    AND (
      EXISTS (
        SELECT 1 FROM persist07_sales.sales_order_lines l
        WHERE l.scope=i.scope AND l.external_id=i.external_line_id
          AND (l.source_deleted_at IS NOT NULL OR l.link_status='LINKED')
      )
      OR EXISTS (
        SELECT 1 FROM persist07_sales.sales_order_sync_issues current_issue
        WHERE current_issue.scope=i.scope
          AND current_issue.source_list=i.source_list
          AND current_issue.external_line_id=i.external_line_id
          AND current_issue.issue_code=i.issue_code
          AND current_issue.status='OPEN'
          AND current_issue.source_sync_run_id=p_run_id
          AND current_issue.issue_fingerprint<>i.issue_fingerprint
      )
    );

  SELECT count(*)::integer INTO v_run_issues_count
  FROM persist07_sales.sales_order_sync_issues
  WHERE scope=v_scope AND source_sync_run_id=p_run_id AND status='OPEN';

  UPDATE persist07_sales.source_sync_runs
  SET page_count=page_count+1,
      item_count=item_count+v_items_count,
      issue_count=v_run_issues_count,
      status=CASE WHEN p_final_page THEN 'COMPLETED' ELSE 'RUNNING' END,
      completed_at=CASE WHEN p_final_page THEN clock_timestamp() ELSE NULL END,
      error_code=NULL
  WHERE run_id=p_run_id;

  UPDATE persist07_sales.source_cursors
  SET cursor_url=p_next_cursor,
      cursor_state=CASE WHEN p_final_page THEN 'DELTA' ELSE 'NEXT_PAGE' END,
      cursor_version=cursor_version+1,
      last_run_id=p_run_id,
      updated_at=clock_timestamp()
  WHERE scope=v_scope AND source_list=v_list
  RETURNING cursor_version INTO v_cursor_after;

  IF p_final_page THEN
    IF v_list='TBR_CLIENTES' THEN
      UPDATE persist07_sales.replication_state
      SET header_baseline_completed_at=CASE
            WHEN v_run.run_kind IN ('BASELINE','REBASELINE') THEN clock_timestamp()
            ELSE header_baseline_completed_at END,
          last_header_sync_at=clock_timestamp(),
          updated_at=clock_timestamp()
      WHERE scope=v_scope;
    ELSE
      UPDATE persist07_sales.replication_state
      SET detail_baseline_completed_at=CASE
            WHEN v_run.run_kind IN ('BASELINE','REBASELINE') THEN clock_timestamp()
            ELSE detail_baseline_completed_at END,
          last_detail_sync_at=clock_timestamp(),
          updated_at=clock_timestamp()
      WHERE scope=v_scope;
    END IF;

    UPDATE persist07_sales.replication_state
    SET baseline_ready_at=CASE
          WHEN header_baseline_completed_at IS NOT NULL
           AND detail_baseline_completed_at IS NOT NULL
          THEN coalesce(baseline_ready_at,clock_timestamp())
          ELSE NULL END,
        updated_at=clock_timestamp()
    WHERE scope=v_scope;
  END IF;

  v_result := jsonb_build_object(
    'run_id',p_run_id,
    'cursor_version',v_cursor_after,
    'page_count',v_run.page_count+1,
    'items',v_items_count,
    'issues',v_run_issues_count,
    'final_page',p_final_page,
    'replayed',false
  );

  INSERT INTO persist07_sales.sync_page_receipts(
    request_key,run_id,scope,source_list,payload_sha256,
    cursor_version_before,cursor_version_after,result_json
  ) VALUES(
    p_request_key,p_run_id,v_scope,v_list,v_payload_hash,
    p_expected_cursor_version,v_cursor_after,v_result
  );

  RETURN v_result;
END
$$;

CREATE FUNCTION persist07_sales_api.sync_fail(p_run_id uuid,p_error_code text)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_run persist07_sales.source_sync_runs%ROWTYPE;
BEGIN
  IF current_setting('role',true) IS DISTINCT FROM 'service_role' OR p_run_id IS NULL THEN
    RAISE EXCEPTION 'P07_SALES_SYNC_DENIED' USING ERRCODE='42501';
  END IF;
  UPDATE persist07_sales.source_sync_runs
  SET status='FAILED',completed_at=clock_timestamp(),
      error_code=CASE WHEN p_error_code ~ '^[A-Z0-9_]{1,80}$' THEN p_error_code ELSE 'UPSTREAM_ERROR' END
  WHERE run_id=p_run_id AND status='RUNNING'
  RETURNING * INTO v_run;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'P07_SALES_SYNC_RUN_NOT_ACTIVE' USING ERRCODE='55000';
  END IF;
  RETURN jsonb_build_object('run_id',v_run.run_id,'status',v_run.status,'error_code',v_run.error_code);
END
$$;

CREATE FUNCTION persist07_sales_api.sales_orders_read(p_search text,p_limit integer,p_offset integer)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE
  v_state persist07_sales.replication_state%ROWTYPE;
  v_total bigint := 0;
  v_global_blocking_issues bigint := 0;
  v_orders jsonb := '[]'::jsonb;
BEGIN
  IF NOT persist07_sales_api.can_read_orders() THEN
    RAISE EXCEPTION 'P07_SALES_FORBIDDEN' USING ERRCODE='42501';
  END IF;
  IF p_limit IS NULL OR p_limit<1 OR p_limit>100
     OR p_offset IS NULL OR p_offset<0 OR p_offset>5000
     OR (p_search IS NOT NULL AND length(p_search)>120)
  THEN
    RAISE EXCEPTION 'P07_SALES_BAD_QUERY' USING ERRCODE='22023';
  END IF;

  SELECT * INTO v_state
  FROM persist07_sales.replication_state
  WHERE scope='PRODUCTIVE';

  IF NOT FOUND OR v_state.baseline_ready_at IS NULL THEN
    RETURN jsonb_build_object(
      'baseline_ready',false,
      'open_blocking_issue_count',0,
      'last_header_sync_at',v_state.last_header_sync_at,
      'last_detail_sync_at',v_state.last_detail_sync_at,
      'orders', '[]'::jsonb,
      'total',0
    );
  END IF;

  SELECT count(*) INTO v_global_blocking_issues
  FROM persist07_sales.sales_order_sync_issues i
  WHERE i.scope='PRODUCTIVE' AND i.status='OPEN' AND i.severity='BLOCKING';

  SELECT count(*) INTO v_total
  FROM persist07_sales.sales_order_headers h
  WHERE h.scope='PRODUCTIVE'
    AND h.source_deleted_at IS NULL
    AND (
      p_search IS NULL
      OR h.display_label ILIKE '%'||p_search||'%'
      OR h.customer_name ILIKE '%'||p_search||'%'
    );

  SELECT coalesce(jsonb_agg(x.order_json ORDER BY x.display_label,x.external_id),'[]'::jsonb)
  INTO v_orders
  FROM (
    SELECT
      h.display_label,
      h.external_id,
      jsonb_build_object(
        'id',h.id,
        'external_id',h.external_id,
        'display_label',h.display_label,
        'customer_name',h.customer_name,
        'sales_status',h.sales_status,
        'source_revision',h.source_revision,
        'source_modified_at',h.source_modified_at,
        'header_overrides',coalesce((
          SELECT jsonb_agg(jsonb_build_object(
            'id',o.id,'field_key',o.field_key,'corrected_value',o.corrected_value,
            'reason',o.reason,'created_at',o.created_at,
            'audit',coalesce((
              SELECT jsonb_agg(jsonb_build_object(
                'event_type',e.event_type,'actor_profile_id',e.actor_profile_id,
                'reason',e.reason,'occurred_at',e.occurred_at
              ) ORDER BY e.occurred_at)
              FROM persist07_sales.sales_order_override_events e
              WHERE e.override_id=o.id
            ),'[]'::jsonb)
          ) ORDER BY o.field_key)
          FROM persist07_sales.sales_order_overrides o
          WHERE o.scope='PRODUCTIVE' AND o.header_id=h.id AND o.status='ACTIVE'
        ),'[]'::jsonb),
        'blocking_issue_count',(
          SELECT count(*)
          FROM persist07_sales.sales_order_sync_issues i
          WHERE i.scope='PRODUCTIVE' AND i.status='OPEN' AND i.severity='BLOCKING'
            AND (
              (i.source_list='TBR_CLIENTES' AND i.external_id=h.external_id)
              OR (i.source_list='TBR_CLIENTES_DETALLE' AND i.external_line_id IN (
                SELECT l.external_id FROM persist07_sales.sales_order_lines l WHERE l.header_id=h.id
              ))
            )
        ),
        'lines',coalesce((
          SELECT jsonb_agg(jsonb_build_object(
            'id',l.id,'external_id',l.external_id,'product_name',l.product_name,
            'bird_type',l.bird_type,'supplier_name',l.supplier_name,'unit',l.unit,
            'quantity',l.quantity,'female_quantity',l.female_quantity,
            'male_quantity',l.male_quantity,'presale_quantity',l.presale_quantity,
            'presale_female_quantity',l.presale_female_quantity,
            'presale_male_quantity',l.presale_male_quantity,
            'link_status',l.link_status,'source_revision',l.source_revision,
            'overrides',coalesce((
              SELECT jsonb_agg(jsonb_build_object(
                'id',o.id,'field_key',o.field_key,'corrected_value',o.corrected_value,
                'reason',o.reason,'created_at',o.created_at,
                'audit',coalesce((
                  SELECT jsonb_agg(jsonb_build_object(
                    'event_type',e.event_type,'actor_profile_id',e.actor_profile_id,
                    'reason',e.reason,'occurred_at',e.occurred_at
                  ) ORDER BY e.occurred_at)
                  FROM persist07_sales.sales_order_override_events e
                  WHERE e.override_id=o.id
                ),'[]'::jsonb)
              ) ORDER BY o.field_key)
              FROM persist07_sales.sales_order_overrides o
              WHERE o.scope='PRODUCTIVE' AND o.line_id=l.id AND o.status='ACTIVE'
            ),'[]'::jsonb)
          ) ORDER BY l.external_id)
          FROM persist07_sales.sales_order_lines l
          WHERE l.scope='PRODUCTIVE' AND l.header_id=h.id AND l.source_deleted_at IS NULL
        ),'[]'::jsonb)
      ) AS order_json
    FROM persist07_sales.sales_order_headers h
    WHERE h.scope='PRODUCTIVE'
      AND h.source_deleted_at IS NULL
      AND (
        p_search IS NULL
        OR h.display_label ILIKE '%'||p_search||'%'
        OR h.customer_name ILIKE '%'||p_search||'%'
      )
    ORDER BY h.display_label,h.external_id
    LIMIT p_limit OFFSET p_offset
  ) x;

  RETURN jsonb_build_object(
    'baseline_ready',true,
    'last_header_sync_at',v_state.last_header_sync_at,
    'last_detail_sync_at',v_state.last_detail_sync_at,
    'baseline_ready_at',v_state.baseline_ready_at,
    'open_blocking_issue_count',v_global_blocking_issues,
    'orders',v_orders,
    'total',v_total
  );
END
$$;

-- Override records are immutable except for one-way revocation. Every permitted
-- change writes an append-only audit event. No browser write RPC is installed.
CREATE FUNCTION persist07_sales_api.audit_override_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    INSERT INTO persist07_sales.sales_order_override_events(
      scope,override_id,event_type,actor_profile_id,reason,before_value,after_value
    ) VALUES(
      NEW.scope,NEW.id,'CREATED',NEW.created_by,NEW.reason,
      NEW.original_value,NEW.corrected_value
    );
    RETURN NEW;
  ELSIF TG_OP='UPDATE' THEN
    IF OLD.status<>'ACTIVE' OR NEW.status<>'REVOKED'
       OR NEW.revoked_by IS NULL OR NEW.revoked_at IS NULL
       OR NEW.revocation_reason IS NULL OR length(btrim(NEW.revocation_reason))=0
       OR (NEW.scope,NEW.header_id,NEW.line_id,NEW.field_key,NEW.original_value,
           NEW.corrected_value,NEW.reason,NEW.created_by,NEW.created_at)
          IS DISTINCT FROM
          (OLD.scope,OLD.header_id,OLD.line_id,OLD.field_key,OLD.original_value,
           OLD.corrected_value,OLD.reason,OLD.created_by,OLD.created_at)
    THEN
      RAISE EXCEPTION 'P07_SALES_OVERRIDE_IMMUTABLE' USING ERRCODE='42501';
    END IF;
    INSERT INTO persist07_sales.sales_order_override_events(
      scope,override_id,event_type,actor_profile_id,reason,before_value,after_value
    ) VALUES(
      NEW.scope,NEW.id,'REVOKED',NEW.revoked_by,NEW.revocation_reason,
      NEW.corrected_value,NEW.original_value
    );
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'P07_SALES_OVERRIDE_DELETE_DENIED' USING ERRCODE='42501';
END
$$;
CREATE TRIGGER sales_order_override_audit
AFTER INSERT OR UPDATE ON persist07_sales.sales_order_overrides
FOR EACH ROW EXECUTE FUNCTION persist07_sales_api.audit_override_change();

CREATE FUNCTION persist07_sales_api.prevent_override_audit_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path=''
AS $$
BEGIN
  RAISE EXCEPTION 'P07_SALES_OVERRIDE_AUDIT_APPEND_ONLY' USING ERRCODE='42501';
END
$$;
CREATE TRIGGER sales_order_override_events_append_only
BEFORE UPDATE OR DELETE ON persist07_sales.sales_order_override_events
FOR EACH ROW EXECUTE FUNCTION persist07_sales_api.prevent_override_audit_mutation();
REVOKE ALL ON FUNCTION persist07_sales_api.audit_override_change(),
  persist07_sales_api.prevent_override_audit_mutation()
FROM PUBLIC,anon,authenticated,service_role,aveliza_p07_sales_reader,aveliza_p07_sales_writer;

-- Set internal ACLs while the migration role still owns these functions.
-- The ACLs survive the ownership transfer that follows.
REVOKE ALL ON FUNCTION persist07_sales_api.sales_orders_read(text,integer,integer) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION persist07_sales_api.sales_orders_read(text,integer,integer) TO authenticated;
REVOKE ALL ON FUNCTION persist07_sales_api.sync_start(uuid,text,text,text),
  persist07_sales_api.sync_apply_page(uuid,uuid,bigint,text,jsonb,jsonb,boolean),
  persist07_sales_api.sync_fail(uuid,text)
FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION persist07_sales_api.sync_start(uuid,text,text,text),
  persist07_sales_api.sync_apply_page(uuid,uuid,bigint,text,jsonb,jsonb,boolean),
  persist07_sales_api.sync_fail(uuid,text)
TO service_role;

-- Transfer function ownership under managed Supabase postgres.
-- Temporarily add SET (without inheritance), perform OWNER changes, then revoke it.
GRANT CREATE ON SCHEMA persist07_sales_api TO aveliza_p07_sales_reader,aveliza_p07_sales_writer;
GRANT aveliza_p07_sales_reader,aveliza_p07_sales_writer TO CURRENT_USER
  WITH INHERIT FALSE, SET TRUE;
ALTER FUNCTION persist07_sales_api.sales_orders_read(text,integer,integer) OWNER TO aveliza_p07_sales_reader;
ALTER FUNCTION persist07_sales_api.sync_start(uuid,text,text,text) OWNER TO aveliza_p07_sales_writer;
ALTER FUNCTION persist07_sales_api.sync_apply_page(uuid,uuid,bigint,text,jsonb,jsonb,boolean) OWNER TO aveliza_p07_sales_writer;
ALTER FUNCTION persist07_sales_api.sync_fail(uuid,text) OWNER TO aveliza_p07_sales_writer;
REVOKE aveliza_p07_sales_reader,aveliza_p07_sales_writer FROM CURRENT_USER;
REVOKE CREATE ON SCHEMA persist07_sales_api FROM aveliza_p07_sales_reader,aveliza_p07_sales_writer;



CREATE FUNCTION public.p07_sales_orders_read(
  p_search text DEFAULT NULL,p_limit integer DEFAULT 50,p_offset integer DEFAULT 0
)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$ SELECT persist07_sales_api.sales_orders_read(p_search,p_limit,p_offset) $$;

CREATE FUNCTION public.p07_sales_sync_start(
  p_run_id uuid,p_scope text,p_source_list text,p_run_kind text
)
RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=''
AS $$ SELECT persist07_sales_api.sync_start(p_run_id,p_scope,p_source_list,p_run_kind) $$;

CREATE FUNCTION public.p07_sales_apply_page(
  p_run_id uuid,p_request_key uuid,p_expected_cursor_version bigint,
  p_next_cursor text,p_items jsonb,p_issues jsonb,p_final_page boolean
)
RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=''
AS $$ SELECT persist07_sales_api.sync_apply_page(
  p_run_id,p_request_key,p_expected_cursor_version,p_next_cursor,p_items,p_issues,p_final_page
) $$;

CREATE FUNCTION public.p07_sales_sync_fail(p_run_id uuid,p_error_code text)
RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=''
AS $$ SELECT persist07_sales_api.sync_fail(p_run_id,p_error_code) $$;

REVOKE ALL ON FUNCTION public.p07_sales_orders_read(text,integer,integer),
  public.p07_sales_sync_start(uuid,text,text,text),
  public.p07_sales_apply_page(uuid,uuid,bigint,text,jsonb,jsonb,boolean),
  public.p07_sales_sync_fail(uuid,text)
FROM PUBLIC,anon,service_role,authenticated;
GRANT EXECUTE ON FUNCTION public.p07_sales_orders_read(text,integer,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.p07_sales_sync_start(uuid,text,text,text),
  public.p07_sales_apply_page(uuid,uuid,bigint,text,jsonb,jsonb,boolean),
  public.p07_sales_sync_fail(uuid,text)
TO service_role;

-- Private API schema is not exposed through PostgREST. Roles receive only
-- the execute privileges required by the SECURITY INVOKER public wrappers.
GRANT USAGE ON SCHEMA persist07_sales_api TO authenticated,service_role;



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
REVOKE ALL ON FUNCTION persist07_sales_api.worker_step(text,text,uuid,text,jsonb) FROM service_role;
GRANT aveliza_p07_sales_writer TO CURRENT_USER WITH SET TRUE, INHERIT FALSE;
GRANT CREATE ON SCHEMA persist07_sales_api TO aveliza_p07_sales_writer;
ALTER FUNCTION persist07_sales_api.worker_step(text,text,uuid,text,jsonb) OWNER TO aveliza_p07_sales_writer;
REVOKE CREATE ON SCHEMA persist07_sales_api FROM aveliza_p07_sales_writer;
-- Revoke internal ingestion as its actual owner, while SET ROLE is available.
SET LOCAL ROLE aveliza_p07_sales_writer;
REVOKE EXECUTE ON FUNCTION persist07_sales_api.sync_start(uuid,text,text,text),
 persist07_sales_api.sync_apply_page(uuid,uuid,bigint,text,jsonb,jsonb,boolean),
 persist07_sales_api.sync_fail(uuid,text) FROM service_role;
RESET ROLE;
REVOKE aveliza_p07_sales_writer FROM CURRENT_USER;
CREATE FUNCTION public.p07_sales_worker_step(p_scope text,p_list text,p_fence uuid,p_op text,p_payload jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $$
 SELECT persist07_sales_api.worker_step(p_scope,p_list,p_fence,p_op,p_payload)
$$;
REVOKE ALL ON FUNCTION public.p07_sales_worker_step(text,text,uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.p07_sales_worker_step(text,text,uuid,text,jsonb) FROM service_role;
REVOKE EXECUTE ON FUNCTION public.p07_sales_sync_start(uuid,text,text,text),
 public.p07_sales_apply_page(uuid,uuid,bigint,text,jsonb,jsonb,boolean),
 public.p07_sales_sync_fail(uuid,text) FROM service_role;
