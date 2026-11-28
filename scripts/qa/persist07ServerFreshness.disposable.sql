\set ON_ERROR_STOP on
BEGIN;
-- Test fixture only: all changes rolled back.
INSERT INTO persist07_sales.replication_state(scope,header_baseline_completed_at,detail_baseline_completed_at,baseline_ready_at,last_header_sync_at,last_detail_sync_at)
VALUES ('PRODUCTIVE',now()-interval '1 hour',now()-interval '1 hour',now()-interval '1 hour',now(),now());
SET LOCAL ROLE aveliza_p06_cloud_writer;
DO $$ BEGIN
 BEGIN PERFORM persist07_sales_api.assert_qa_fresh(); RAISE EXCEPTION 'EXPECTED_DENIAL'; EXCEPTION WHEN SQLSTATE '55000' THEN NULL; END;
END $$;
RESET ROLE;
INSERT INTO persist07_sales.replication_state(scope,header_baseline_completed_at,detail_baseline_completed_at,baseline_ready_at,last_header_sync_at,last_detail_sync_at)
VALUES ('SYNTHETIC_QA',now()-interval '1 hour',now()-interval '1 hour',now()-interval '1 hour',now()-interval '5 minutes',now()-interval '5 minutes');
INSERT INTO persist07_sales.source_cursors(scope,source_list,cursor_state,cursor_url)
VALUES ('SYNTHETIC_QA','TBR_CLIENTES','DELTA','https://graph.microsoft.com/v1.0/sites/qa/lists/h/items/delta?token=a'),
('SYNTHETIC_QA','TBR_CLIENTES_DETALLE','DELTA','https://graph.microsoft.com/v1.0/sites/qa/lists/d/items/delta?token=b');
SET LOCAL ROLE aveliza_p06_cloud_writer;
SELECT persist07_sales_api.assert_qa_fresh();
RESET ROLE;
UPDATE persist07_sales.replication_state SET last_detail_sync_at=now()-interval '16 minutes' WHERE scope='SYNTHETIC_QA';
SET LOCAL ROLE aveliza_p06_cloud_writer;
DO $$ BEGIN
 BEGIN PERFORM persist07_sales_api.assert_qa_fresh(); RAISE EXCEPTION 'EXPECTED_DENIAL'; EXCEPTION WHEN SQLSTATE '55000' THEN NULL; END;
END $$;
RESET ROLE;
UPDATE persist07_sales.replication_state SET last_detail_sync_at=now()-interval '1 minute' WHERE scope='SYNTHETIC_QA';
UPDATE persist07_sales.source_cursors SET cursor_state='NEXT_PAGE' WHERE scope='SYNTHETIC_QA' AND source_list='TBR_CLIENTES';
SET LOCAL ROLE aveliza_p06_cloud_writer;
DO $$ BEGIN
 BEGIN PERFORM persist07_sales_api.assert_qa_fresh(); RAISE EXCEPTION 'EXPECTED_DENIAL'; EXCEPTION WHEN SQLSTATE '55000' THEN NULL; END;
END $$;
RESET ROLE;
ROLLBACK;
SELECT 'P07_SERVER_FRESHNESS_GUARD_PASS';
