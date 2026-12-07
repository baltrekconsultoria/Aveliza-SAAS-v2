-- REVIEW CANDIDATE: requires explicit operator approval before installation.
-- In detail BASELINE, updated_at now changes only on the affected lines.
-- Mapping-issue metadata remains global and header/delta processing remains global.
SELECT pg_catalog.pg_advisory_xact_lock(260625,7347);
DO $preflight$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM persist07_sales.worker_control WHERE singleton AND NOT enabled)
     OR EXISTS (SELECT 1 FROM persist07_sales.worker_recovery WHERE expires_at > clock_timestamp())
     OR (SELECT count(*) FROM persist07_sales.worker_recovery WHERE pending IS NOT NULL) <> 1
     OR NOT EXISTS (SELECT 1 FROM persist07_sales.worker_recovery WHERE scope='PRODUCTIVE' AND source_list='TBR_CLIENTES_DETALLE' AND pending IS NOT NULL)
     OR (SELECT baseline_ready_at IS NOT NULL FROM persist07_sales.replication_state WHERE scope='PRODUCTIVE') IS DISTINCT FROM false
     OR md5(replace(pg_get_functiondef('persist07_sales_api.sync_apply_page(uuid,uuid,bigint,text,jsonb,jsonb,boolean)'::regprocedure),chr(13),'')) IS DISTINCT FROM '3542404e59a2f91f3b6fab9ab5118b7a'
     OR has_schema_privilege('aveliza_p07_sales_writer','persist07_sales_api','CREATE')
     OR pg_has_role(current_user,'aveliza_p07_sales_writer','SET')
  THEN RAISE EXCEPTION 'P07_INCREMENTAL_PREFLIGHT_FAILED'; END IF;
END
$preflight$;
GRANT aveliza_p07_sales_writer TO CURRENT_USER WITH SET TRUE, INHERIT FALSE;
GRANT CREATE ON SCHEMA persist07_sales_api TO aveliza_p07_sales_writer;
SET LOCAL ROLE aveliza_p07_sales_writer;
CREATE OR REPLACE FUNCTION persist07_sales_api.sync_apply_page(p_run_id uuid, p_request_key uuid, p_expected_cursor_version bigint, p_next_cursor text, p_items jsonb, p_issues jsonb, p_final_page boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  -- Serialize both source lists within a scope: otherwise a detail page can
  -- observe a stale header while a header page reconciles concurrently.
  PERFORM pg_advisory_xact_lock(hashtextextended('persist07_sales.sync_apply_page:'||v_scope,0));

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
  IF v_list='TBR_CLIENTES_DETALLE' AND v_run.run_kind='BASELINE' THEN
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
      AND l.external_id IN (SELECT btrim(x.value->>'external_id') FROM jsonb_array_elements(p_items) x)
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

  ELSE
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

  END IF;

  -- Preserve all existing mapping-issue metadata while processing the same
  -- unique fingerprints in one statement instead of one statement per line.
  INSERT INTO persist07_sales.sales_order_sync_issues(
    scope,source_list,external_line_id,source_revision,issue_code,severity,
    issue_fingerprint,details,source_sync_run_id
  )
  SELECT v_scope,'TBR_CLIENTES_DETALLE',l.external_id,l.source_revision,m.issue_code,'BLOCKING',
    encode(extensions.digest(convert_to(v_scope||'|TBR_CLIENTES_DETALLE|'||l.external_id||'|'||
      m.issue_code||'|'||coalesce(l.source_revision,''),'UTF8'),'sha256'),'hex'),
    jsonb_build_object('display_label',l.display_label,'link_status',l.link_status),p_run_id
  FROM persist07_sales.sales_order_lines l
  CROSS JOIN LATERAL (SELECT CASE l.link_status WHEN 'ORPHAN' THEN 'orphan_detail_title'
    WHEN 'AMBIGUOUS' THEN 'duplicate_header_title' ELSE 'customer_mismatch' END AS issue_code) m
  WHERE l.scope=v_scope AND l.source_deleted_at IS NULL
    AND l.link_status IN ('ORPHAN','AMBIGUOUS','CUSTOMER_MISMATCH')
  ON CONFLICT(issue_fingerprint) DO UPDATE SET
    severity='BLOCKING',status='OPEN',details=EXCLUDED.details,
    occurrence_count=persist07_sales.sales_order_sync_issues.occurrence_count
      + CASE WHEN persist07_sales.sales_order_sync_issues.source_sync_run_id IS DISTINCT FROM EXCLUDED.source_sync_run_id THEN 1 ELSE 0 END,
    last_seen_at=clock_timestamp(),resolved_at=NULL,source_sync_run_id=p_run_id;
  GET DIAGNOSTICS v_mapping_issues_count = ROW_COUNT;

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
$function$;

RESET ROLE;
REVOKE CREATE ON SCHEMA persist07_sales_api FROM aveliza_p07_sales_writer;
REVOKE aveliza_p07_sales_writer FROM CURRENT_USER;



