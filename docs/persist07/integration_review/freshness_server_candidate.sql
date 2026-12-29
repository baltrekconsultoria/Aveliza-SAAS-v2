-- REVIEW ONLY. Apply in disposable PostgreSQL after the exact PERSIST-07 candidate.
-- No public wrapper or new grants. Future command owners need explicitly reviewed ACL/RLS.
BEGIN;
CREATE FUNCTION persist07_sales_api.assert_productive_freshness()
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $$
DECLARE s persist07_sales.replication_state%ROWTYPE;
        t timestamptz;
BEGIN
  SELECT * INTO s FROM persist07_sales.replication_state
  WHERE scope='PRODUCTIVE' FOR SHARE;
  IF NOT FOUND OR s.baseline_ready_at IS NULL OR s.header_baseline_completed_at IS NULL
    OR s.detail_baseline_completed_at IS NULL THEN
    RAISE EXCEPTION 'P07_BASELINE_PENDING' USING ERRCODE='55000';
  END IF;
  t := clock_timestamp();
  IF s.last_header_sync_at IS NULL OR s.last_detail_sync_at IS NULL
    OR NOT isfinite(s.baseline_ready_at) OR NOT isfinite(s.header_baseline_completed_at)
    OR NOT isfinite(s.detail_baseline_completed_at) OR NOT isfinite(s.last_header_sync_at)
    OR NOT isfinite(s.last_detail_sync_at)
    OR greatest(s.baseline_ready_at,s.header_baseline_completed_at,s.detail_baseline_completed_at,
      s.last_header_sync_at,s.last_detail_sync_at)>t
    OR s.baseline_ready_at<greatest(s.header_baseline_completed_at,s.detail_baseline_completed_at)
    OR s.last_header_sync_at<s.header_baseline_completed_at
    OR s.last_detail_sync_at<s.detail_baseline_completed_at THEN
    RAISE EXCEPTION 'P07_INVALID_FRESHNESS' USING ERRCODE='55000';
  END IF;
  IF t-least(s.last_header_sync_at,s.last_detail_sync_at)>interval '15 minutes' THEN
    RAISE EXCEPTION 'P07_SALES_STALE' USING ERRCODE='55000';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION persist07_sales_api.assert_productive_freshness() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
