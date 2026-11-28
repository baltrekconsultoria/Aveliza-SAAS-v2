-- REVIEW ONLY. Apply after replica in disposable full-chain PG17; not a migration.
-- Existing P06 commands explicitly support SYNTHETIC_QA only.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'net09_ro_disposable' OR current_setting('net09.local_test',true) IS DISTINCT FROM 'yes' THEN RAISE EXCEPTION 'P07_FRESHNESS_DISPOSABLE_ONLY'; END IF;
END $$;
GRANT USAGE ON SCHEMA persist07_sales,persist07_sales_api TO aveliza_p06_cloud_writer;
GRANT SELECT ON persist07_sales.replication_state TO aveliza_p06_cloud_writer;
GRANT SELECT(scope,source_list,cursor_state) ON persist07_sales.source_cursors TO aveliza_p06_cloud_writer;
GRANT SELECT(scope,status) ON persist07_sales.source_sync_runs TO aveliza_p06_cloud_writer;
CREATE POLICY p07_fresh_qa_state ON persist07_sales.replication_state FOR SELECT TO aveliza_p06_cloud_writer USING(scope='SYNTHETIC_QA');
CREATE POLICY p07_fresh_qa_cursors ON persist07_sales.source_cursors FOR SELECT TO aveliza_p06_cloud_writer USING(scope='SYNTHETIC_QA');
CREATE POLICY p07_fresh_qa_runs ON persist07_sales.source_sync_runs FOR SELECT TO aveliza_p06_cloud_writer USING(scope='SYNTHETIC_QA');
CREATE FUNCTION persist07_sales_api.assert_qa_fresh() RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path='' AS $$
DECLARE s persist07_sales.replication_state%ROWTYPE; t timestamptz;
BEGIN
 PERFORM pg_catalog.pg_advisory_xact_lock(260625, 7347);
 IF current_setting('transaction_isolation') <> 'read committed' THEN RAISE EXCEPTION 'P07_FRESHNESS_ISOLATION'; END IF;
 t:=clock_timestamp();
 SELECT * INTO s FROM persist07_sales.replication_state WHERE scope='SYNTHETIC_QA';
 IF NOT FOUND OR s.baseline_ready_at IS NULL OR s.header_baseline_completed_at IS NULL OR s.detail_baseline_completed_at IS NULL
 OR s.last_header_sync_at IS NULL OR s.last_detail_sync_at IS NULL
 OR NOT isfinite(s.baseline_ready_at) OR NOT isfinite(s.header_baseline_completed_at) OR NOT isfinite(s.detail_baseline_completed_at)
 OR NOT isfinite(s.last_header_sync_at) OR NOT isfinite(s.last_detail_sync_at)
 OR s.baseline_ready_at>t OR s.last_header_sync_at>t OR s.last_detail_sync_at>t
 OR s.baseline_ready_at<greatest(s.header_baseline_completed_at,s.detail_baseline_completed_at)
 OR s.last_header_sync_at<s.header_baseline_completed_at OR s.last_detail_sync_at<s.detail_baseline_completed_at
 OR t-least(s.last_header_sync_at,s.last_detail_sync_at)>interval '15 minutes'
 OR (SELECT count(*) FROM persist07_sales.source_cursors WHERE scope='SYNTHETIC_QA' AND cursor_state='DELTA')<>2
 OR EXISTS(SELECT 1 FROM persist07_sales.source_sync_runs WHERE scope='SYNTHETIC_QA' AND status='RUNNING')
 THEN RAISE EXCEPTION 'P07_SALES_NOT_FRESH' USING ERRCODE='55000'; END IF;
END $$;
REVOKE ALL ON FUNCTION persist07_sales_api.assert_qa_fresh() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION persist07_sales_api.assert_qa_fresh() TO aveliza_p06_cloud_writer;
-- Temporary membership to replace existing owned functions; no public API changes.
GRANT aveliza_p07_sales_writer TO CURRENT_USER WITH SET TRUE, INHERIT FALSE;
GRANT CREATE ON SCHEMA persist07_sales_api TO aveliza_p07_sales_writer;
SET LOCAL ROLE aveliza_p07_sales_writer;
CREATE OR REPLACE FUNCTION persist07_sales_api.sync_start(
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
  PERFORM pg_catalog.pg_advisory_xact_lock(260625, 7347);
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

CREATE OR REPLACE FUNCTION persist07_sales_api.sync_apply_page(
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
  PERFORM pg_catalog.pg_advisory_xact_lock(260625, 7347);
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

CREATE OR REPLACE FUNCTION persist07_sales_api.sync_fail(p_run_id uuid,p_error_code text)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_run persist07_sales.source_sync_runs%ROWTYPE;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(260625, 7347);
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
RESET ROLE;
REVOKE CREATE ON SCHEMA persist07_sales_api FROM aveliza_p07_sales_writer;
REVOKE aveliza_p07_sales_writer FROM CURRENT_USER;
CREATE OR REPLACE FUNCTION persist06_cloud_ops.command(a uuid,op text,p jsonb,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE l uuid; target uuid; aid uuid; rid uuid; lv bigint; tv bigint; cr text; tc text; av bigint; rv bigint; why text; h text;
 src persist06_cloud_ops.loads%ROWTYPE; dst persist06_cloud_ops.loads%ROWTYPE; ass persist06_cloud_ops.assignments%ROWTYPE;
 res persist06_cloud_inventory.inventory_reservations%ROWTYPE; prior persist06_cloud_ops.receipts%ROWTYPE; q bigint; used numeric; result jsonb; inner_result jsonb;
BEGIN
 IF a IS NULL OR k IS NULL OR op IS NULL OR op NOT IN ('ASSIGN','CANCEL','REASSIGN') OR p IS NULL OR jsonb_typeof(p)<>'object' OR octet_length(p::text)>65536 THEN RAISE EXCEPTION 'P06_BAD_REQUEST'; END IF;
 l:=(p->>'load_id')::uuid; aid:=(p->>'assignment_id')::uuid; lv:=(p->>'expected_load_version')::bigint; cr:=p->>'capacity_revision';
 target:=CASE WHEN op='REASSIGN' THEN (p->>'target_load_id')::uuid END;
 IF l IS NULL OR aid IS NULL OR lv IS NULL OR cr IS NULL OR (op='REASSIGN' AND (target IS NULL OR target=l)) THEN RAISE EXCEPTION 'P06_BAD_REQUEST'; END IF;
 -- Same transaction-wide lock as INT04, before any row lock. No live role granted.
 PERFORM pg_advisory_xact_lock(260625,6332);
 IF NOT persist06_cloud_ops.allowed(a,l,op) OR (target IS NOT NULL AND NOT persist06_cloud_ops.allowed(a,target,op)) THEN RAISE EXCEPTION 'P06_FORBIDDEN'; END IF;
 h:=encode(extensions.digest(convert_to(a::text||':'||op||':'||p::text,'UTF8'),'sha256'),'hex');
 SELECT * INTO prior FROM persist06_cloud_ops.receipts WHERE request_key=k;
 IF FOUND THEN
  IF prior.actor<>a OR prior.fingerprint<>h THEN RAISE EXCEPTION 'P06_KEY_CONFLICT'; END IF;
  RETURN prior.result||jsonb_build_object('replayed',true);
 END IF;
 IF op IN ('ASSIGN','REASSIGN') THEN PERFORM persist07_sales_api.assert_qa_fresh(); END IF;
 IF EXISTS(SELECT 1 FROM persist06_cloud_inventory.inventory_operation_receipts WHERE request_key=k) THEN RAISE EXCEPTION 'P06_KEY_CONFLICT'; END IF;
 IF to_regclass('persist06_cloud_ops.reception_receipts') IS NOT NULL THEN
  IF EXISTS(SELECT 1 FROM persist06_cloud_ops.reception_receipts WHERE request_key=k) THEN RAISE EXCEPTION 'P06_KEY_CONFLICT'; END IF;
 END IF;
 IF to_regclass('persist06_cloud_ops.route_events') IS NOT NULL THEN
  IF EXISTS(SELECT 1 FROM persist06_cloud_ops.route_events WHERE request_key=k) THEN RAISE EXCEPTION 'P06_KEY_CONFLICT'; END IF;
 END IF;
 PERFORM 1 FROM persist06_cloud_ops.loads WHERE id IN(l,target) ORDER BY id FOR UPDATE;
 SELECT * INTO src FROM persist06_cloud_ops.loads WHERE id=l;
 IF NOT FOUND OR src.state<>'PLANNING' OR src.version<>lv OR src.capacity_revision<>cr THEN RAISE EXCEPTION 'P06_LOAD_CONFLICT'; END IF;
 IF op='ASSIGN' THEN
  rid:=(p->>'reservation_id')::uuid;
  IF rid IS NULL OR jsonb_typeof(p->'lines') IS DISTINCT FROM 'array' OR EXISTS(SELECT 1 FROM persist06_cloud_ops.assignments WHERE id=aid OR reservation_id=rid) THEN RAISE EXCEPTION 'P06_BAD_ASSIGNMENT'; END IF;
  IF jsonb_array_length(p->'lines') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'P06_BAD_ASSIGNMENT'; END IF;
  -- First integrated slice uses native JABAS only, not inferred density.
  IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p->'lines') x(demand_id uuid,bucket_id uuid,quantity bigint,source_revision text)
    LEFT JOIN persist06_cloud_inventory.inventory_buckets b ON b.id=x.bucket_id LEFT JOIN persist06_cloud_inventory.inventory_demands d ON d.id=x.demand_id
    LEFT JOIN persist06_cloud_ops.demand_sources ds ON ds.demand_id=x.demand_id
    WHERE b.id IS NULL OR d.id IS NULL OR ds.demand_id IS NULL OR b.scope_id<>'SYNTHETIC_QA' OR b.unit<>'JABAS' OR d.unit<>'JABAS'
      OR x.quantity IS NULL OR x.quantity NOT BETWEEN 1 AND 100000 OR x.source_revision IS DISTINCT FROM ds.revision) THEN RAISE EXCEPTION 'P06_SOURCE_OR_UNIT'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p->'lines') x(demand_id uuid,bucket_id uuid)
   WHERE NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.dispatch_offers o WHERE o.load_id=l AND o.demand_id=x.demand_id AND o.bucket_id=x.bucket_id)) THEN RAISE EXCEPTION 'P06_CLOUD_OFFER_DENIED'; END IF;
  SELECT sum(x.quantity) INTO q FROM jsonb_to_recordset(p->'lines') x(quantity bigint);
  SELECT coalesce(sum(jabas),0) INTO used FROM persist06_cloud_ops.assignments WHERE load_id=l AND state='ACTIVE';
  IF used+q>src.capacity_jabas THEN RAISE EXCEPTION 'P06_CAPACITY'; END IF;
  SELECT persist06_cloud_inventory.private_inventory_command(a,'RESERVE',jsonb_build_object('reservation_id',rid,'lines',p->'lines'),k) INTO inner_result;
  IF inner_result->>'ok' IS DISTINCT FROM 'true' OR inner_result->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'P06_ENGINE_RESULT'; END IF;
  INSERT INTO persist06_cloud_ops.assignments(id,load_id,reservation_id,jabas) VALUES(aid,l,rid,q);
 ELSE
  av:=(p->>'expected_assignment_version')::bigint; rv:=(p->>'expected_reservation_version')::bigint; why:=nullif(btrim(p->>'reason'),'');
  IF av IS NULL OR rv IS NULL OR why IS NULL OR length(why)>500 THEN RAISE EXCEPTION 'P06_BAD_REQUEST'; END IF;
  SELECT * INTO ass FROM persist06_cloud_ops.assignments WHERE id=aid FOR UPDATE;
  IF NOT FOUND OR ass.load_id<>l OR ass.state<>'ACTIVE' OR ass.version<>av THEN RAISE EXCEPTION 'P06_ASSIGNMENT_CONFLICT'; END IF;
  SELECT * INTO res FROM persist06_cloud_inventory.inventory_reservations WHERE id=ass.reservation_id FOR UPDATE;
  IF NOT FOUND OR res.status<>'RESERVED' OR res.version<>rv THEN RAISE EXCEPTION 'P06_RESERVATION_LOCKED'; END IF;
  rid:=ass.reservation_id;
  IF op='CANCEL' THEN
   SELECT persist06_cloud_inventory.private_inventory_command(a,'UNDO',jsonb_build_object('reservation_id',rid,'expected_version',rv,'reason',why),k) INTO inner_result;
   IF inner_result->>'ok' IS DISTINCT FROM 'true' OR inner_result->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'P06_ENGINE_RESULT'; END IF;
   UPDATE persist06_cloud_ops.assignments SET state='CANCELLED',version=version+1 WHERE id=aid;
  ELSE
   tv:=(p->>'expected_target_version')::bigint; tc:=p->>'target_capacity_revision';
   SELECT * INTO dst FROM persist06_cloud_ops.loads WHERE id=target;
   IF NOT FOUND OR tv IS NULL OR tc IS NULL OR dst.state<>'PLANNING' OR dst.version<>tv OR dst.capacity_revision<>tc THEN RAISE EXCEPTION 'P06_TARGET_CONFLICT'; END IF;
   SELECT coalesce(sum(jabas),0) INTO used FROM persist06_cloud_ops.assignments WHERE load_id=target AND state='ACTIVE';
   IF used+ass.jabas>dst.capacity_jabas THEN RAISE EXCEPTION 'P06_CAPACITY'; END IF;
   UPDATE persist06_cloud_ops.assignments SET load_id=target,version=version+1 WHERE id=aid;
   UPDATE persist06_cloud_ops.loads SET version=version+1 WHERE id=target;
  END IF;
 END IF;
 UPDATE persist06_cloud_ops.loads SET version=version+1 WHERE id=l;
 result:=jsonb_build_object('ok',true,'request_key',k,'operation',op,'assignment_id',aid,'reservation_id',rid,'replayed',false);
 INSERT INTO persist06_cloud_ops.receipts(request_key,actor,operation,load_id,target_load_id,fingerprint,result) VALUES(k,a,op,l,target,h,result);
 INSERT INTO persist06_cloud_ops.audit(request_key,assignment_id,reason) VALUES(k,aid,why);
 RETURN result;
END $$;

CREATE OR REPLACE FUNCTION persist06_cloud_ops.route_command(a uuid,op text,p jsonb,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r uuid; sid uuid; lid uuid; ev uuid; delivery uuid; recipient uuid; hk uuid; dest uuid; v bigint; lv bigint; q bigint:=0; loaded bigint; available numeric; n numeric; why text; h text; outcome text; observed timestamptz; src text; expected_stop uuid; seq bigint; ret_id uuid; inner_key uuid; x jsonb; result jsonb;
 run persist06_cloud_ops.route_runs%ROWTYPE; stop persist06_cloud_ops.route_stops%ROWTYPE; line persist06_cloud_ops.route_lines%ROWTYPE; prior persist06_cloud_ops.route_events%ROWTYPE; delivered persist06_cloud_ops.route_events%ROWTYPE; hold persist06_cloud_ops.route_handoffs%ROWTYPE; rec persist06_cloud_ops.route_recipients%ROWTYPE; bucket persist06_cloud_inventory.inventory_buckets%ROWTYPE; demand persist06_cloud_inventory.inventory_demands%ROWTYPE; target persist06_cloud_inventory.inventory_demands%ROWTYPE;
BEGIN
 IF a IS NULL OR k IS NULL OR op IS NULL OR op NOT IN ('ARRIVE','DELIVER','RETURN','RELOCATE','HANDOFF','ACCEPT') OR p IS NULL OR jsonb_typeof(p)<>'object' OR octet_length(p::text)>65536 THEN RAISE EXCEPTION 'P06D_BAD_REQUEST'; END IF;
 r:=(p->>'route_id')::uuid; sid:=(p->>'stop_id')::uuid; v:=(p->>'expected_route_version')::bigint; why:=nullif(btrim(p->>'reason'),'');
 IF r IS NULL OR sid IS NULL OR v IS NULL OR length(why)>500 THEN RAISE EXCEPTION 'P06D_BAD_REQUEST'; END IF;
 PERFORM pg_advisory_xact_lock(260625,6332);
 IF NOT persist06_cloud_ops.route_allowed(a,r,op) THEN RAISE EXCEPTION 'P06D_FORBIDDEN'; END IF;
 h:=encode(extensions.digest(convert_to(a::text||':'||op||':'||p::text,'UTF8'),'sha256'),'hex');
 SELECT * INTO prior FROM persist06_cloud_ops.route_events WHERE request_key=k;
 IF FOUND THEN
  IF prior.actor<>a OR prior.fingerprint<>h THEN RAISE EXCEPTION 'P06D_KEY_CONFLICT'; END IF;
  RETURN prior.result||jsonb_build_object('replayed',true);
 END IF;
 IF op ='RELOCATE' THEN PERFORM persist07_sales_api.assert_qa_fresh(); END IF;
 IF EXISTS(SELECT 1 FROM persist06_cloud_ops.receipts WHERE request_key=k) OR EXISTS(SELECT 1 FROM persist06_cloud_ops.reception_receipts WHERE request_key=k) OR EXISTS(SELECT 1 FROM persist06_cloud_inventory.inventory_operation_receipts WHERE request_key=k) THEN RAISE EXCEPTION 'P06D_KEY_CONFLICT'; END IF;
 SELECT * INTO run FROM persist06_cloud_ops.route_runs WHERE id=r FOR UPDATE;
 IF NOT FOUND OR run.version<>v OR NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.loads WHERE id=run.load_id AND state='LOCKED') THEN RAISE EXCEPTION 'P06D_ROUTE_CONFLICT'; END IF;
 SELECT * INTO stop FROM persist06_cloud_ops.route_stops WHERE id=sid AND route_id=r FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'P06D_STOP_CONFLICT'; END IF;
 IF op='ARRIVE' THEN
  observed:=(p->>'observed_at')::timestamptz; src:=p->>'source';
  SELECT id INTO expected_stop FROM persist06_cloud_ops.route_stops WHERE route_id=r AND actual_sequence IS NULL ORDER BY planned_sequence LIMIT 1;
  IF stop.actual_sequence IS NOT NULL OR observed IS NULL OR NOT isfinite(observed) OR src IS NULL OR src NOT IN ('AUTO','MANUAL') OR ((src='MANUAL' OR expected_stop IS DISTINCT FROM sid) AND why IS NULL) THEN RAISE EXCEPTION 'P06D_ARRIVAL_INVALID'; END IF;
  SELECT coalesce(max(actual_sequence),0)+1 INTO seq FROM persist06_cloud_ops.route_stops WHERE route_id=r;
  UPDATE persist06_cloud_ops.route_stops SET actual_sequence=seq,observed_at=observed,arrival_source=src WHERE id=sid;
 ELSE
  lid:=(p->>'line_id')::uuid; lv:=(p->>'expected_line_version')::bigint;
  SELECT * INTO line FROM persist06_cloud_ops.route_lines WHERE id=lid AND stop_id=sid FOR UPDATE;
  IF NOT FOUND OR lv IS DISTINCT FROM line.version OR stop.actual_sequence IS NULL OR NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.assignments aa JOIN persist06_cloud_inventory.inventory_reservations rr ON rr.id=aa.reservation_id WHERE aa.id=line.assignment_id AND aa.load_id=run.load_id AND aa.reservation_id=line.reservation_id AND aa.state='ACTIVE' AND rr.status='DEPARTED') THEN RAISE EXCEPTION 'P06D_LINE_CONFLICT'; END IF;
  SELECT quantity INTO loaded FROM persist06_cloud_inventory.inventory_reservation_lines WHERE reservation_id=line.reservation_id AND demand_id=line.demand_id AND bucket_id=line.bucket_id;
  SELECT * INTO bucket FROM persist06_cloud_inventory.inventory_buckets WHERE id=line.bucket_id;
  SELECT * INTO demand FROM persist06_cloud_inventory.inventory_demands WHERE id=line.demand_id;
  IF loaded IS NULL OR bucket.scope_id<>'SYNTHETIC_QA' OR bucket.unit<>'JABAS' OR demand.external_order_id<>stop.order_ref THEN RAISE EXCEPTION 'P06D_LINE_CONFLICT'; END IF;
  SELECT loaded+coalesce(sum(CASE WHEN operation='RETURN' THEN quantity WHEN operation IN ('DELIVER','RELOCATE','HANDOFF') THEN -quantity ELSE 0 END),0) INTO available FROM persist06_cloud_ops.route_events WHERE line_id=lid;
  IF available<0 THEN RAISE EXCEPTION 'P06D_BALANCE'; END IF;
  IF op='ACCEPT' THEN
   hk:=(p->>'handoff_id')::uuid; dest:=(p->>'destination_bucket_id')::uuid;
   SELECT * INTO hold FROM persist06_cloud_ops.route_handoffs WHERE id=hk AND line_id=lid FOR UPDATE;
   IF NOT FOUND OR hold.accepted_key IS NOT NULL OR dest IS NULL OR (p->>'expected_destination_version') IS NULL OR why IS NULL THEN RAISE EXCEPTION 'P06D_HANDOFF_INVALID'; END IF;
   IF NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.route_return_targets rt WHERE rt.line_id=lid AND rt.destination_bucket_id=dest) THEN RAISE EXCEPTION 'P06_CLOUD_RETURN_TARGET'; END IF;
   -- Trusted manager accepts actual return; both INT04 calls share this transaction.
   ret_id:=gen_random_uuid(); inner_key:=gen_random_uuid();
   x:=persist06_cloud_inventory.private_inventory_command(a,'RETURN_REQUEST',jsonb_build_object('return_id',ret_id,'reservation_id',line.reservation_id,'demand_id',line.demand_id,'source_bucket_id',line.bucket_id,'destination_bucket_id',dest,'quantity',hold.quantity,'reason',why),inner_key);
   IF x->>'ok' IS DISTINCT FROM 'true' OR x->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'P06D_ENGINE'; END IF;
   x:=persist06_cloud_inventory.private_inventory_command(a,'RETURN_ACCEPT',jsonb_build_object('return_id',ret_id,'expected_destination_version',(p->>'expected_destination_version')::bigint),k);
   IF x->>'ok' IS DISTINCT FROM 'true' OR x->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'P06D_ENGINE'; END IF;
   q:=hold.quantity;
  ELSE
   q:=(p->>'quantity')::bigint;
   IF q IS NULL OR q<0 OR q>100000 OR p->>'unit' IS DISTINCT FROM bucket.unit THEN RAISE EXCEPTION 'P06D_QUANTITY'; END IF;
   IF op='DELIVER' THEN
    outcome:=p->>'outcome'; ev:=(p->>'evidence_id')::uuid;
    IF EXISTS(SELECT 1 FROM persist06_cloud_ops.route_events WHERE line_id=lid AND operation='DELIVER') OR outcome IS NULL OR outcome NOT IN ('ENTREGADO','PARCIAL','RECHAZADO') OR q>available OR (outcome='ENTREGADO' AND (q=0 OR q<>available)) OR (outcome='PARCIAL' AND (q=0 OR q>=available)) OR (outcome='RECHAZADO' AND q<>0) THEN RAISE EXCEPTION 'P06D_DELIVERY_INVALID'; END IF;
    IF (outcome<>'ENTREGADO' AND (why IS NULL OR ev IS NULL)) OR (ev IS NOT NULL AND NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.route_evidence WHERE id=ev AND route_id=r AND purpose='DELIVERY' AND fixture_only)) THEN RAISE EXCEPTION 'P06D_EVIDENCE'; END IF;
   ELSIF op='RETURN' THEN
    delivery:=(p->>'delivery_key')::uuid; ev:=(p->>'evidence_id')::uuid;
    SELECT * INTO delivered FROM persist06_cloud_ops.route_events WHERE request_key=delivery AND operation='DELIVER' AND line_id=lid AND route_id=r;
    IF NOT FOUND OR q=0 OR q+(SELECT coalesce(sum(quantity),0) FROM persist06_cloud_ops.route_events WHERE operation='RETURN' AND delivery_key=delivery)>delivered.quantity THEN RAISE EXCEPTION 'P06D_RETURN_INVALID'; END IF;
    IF why IS NULL OR ev IS NULL OR NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.route_evidence WHERE id=ev AND route_id=r AND purpose='RETURN' AND fixture_only) THEN RAISE EXCEPTION 'P06D_EVIDENCE'; END IF;
   ELSIF op='RELOCATE' THEN
    recipient:=(p->>'recipient_id')::uuid;
    SELECT * INTO rec FROM persist06_cloud_ops.route_recipients WHERE id=recipient;
    IF NOT FOUND OR q=0 OR q>available OR why IS NULL OR p->>'source_revision' IS DISTINCT FROM rec.source_revision OR NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.route_stops s WHERE s.id=rec.stop_id AND s.route_id=r AND s.customer_ref<>stop.customer_ref AND s.actual_sequence IS NOT NULL) THEN RAISE EXCEPTION 'P06D_RELOCATION_INVALID'; END IF;
    SELECT * INTO target FROM persist06_cloud_inventory.inventory_demands WHERE id=rec.source_demand_id FOR UPDATE;
    IF NOT FOUND OR target.version IS DISTINCT FROM (p->>'expected_recipient_version')::bigint OR target.pending_qty<q OR (target.product_ref,target.variant_ref,target.size_ref,target.sex,target.condition_ref,target.unit) IS DISTINCT FROM (demand.product_ref,demand.variant_ref,demand.size_ref,demand.sex,demand.condition_ref,demand.unit) OR NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.route_stops WHERE id=rec.stop_id AND order_ref=target.external_order_id) THEN RAISE EXCEPTION 'P06D_RELOCATION_INVALID'; END IF;
    UPDATE persist06_cloud_inventory.inventory_demands SET pending_qty=pending_qty-q,version=version+1 WHERE id=target.id;
   ELSE
    IF q=0 OR q>available OR why IS NULL THEN RAISE EXCEPTION 'P06D_HANDOFF_INVALID'; END IF;
   END IF;
  END IF;
  UPDATE persist06_cloud_ops.route_lines SET version=version+1 WHERE id=lid;
 END IF;
 UPDATE persist06_cloud_ops.route_runs SET version=version+1 WHERE id=r;
 result:=jsonb_build_object('ok',true,'request_key',k,'operation',op,'route_id',r,'line_id',lid,'replayed',false);
 INSERT INTO persist06_cloud_ops.route_events(request_key,route_id,stop_id,line_id,actor,operation,quantity,delivery_key,recipient_id,evidence_id,reason,outcome,fingerprint,result) VALUES(k,r,sid,lid,a,op,q,delivery,recipient,ev,why,outcome,h,result);
 IF op='HANDOFF' THEN INSERT INTO persist06_cloud_ops.route_handoffs(id,line_id,quantity) VALUES(k,lid,q);
 ELSIF op='ACCEPT' THEN UPDATE persist06_cloud_ops.route_handoffs SET accepted_key=k,inventory_return_id=ret_id WHERE id=hk; END IF;
 RETURN result;
END $$;
COMMIT;
