#!/usr/bin/env bash
# Disposable GitHub Actions PostgreSQL ONLY. No customer credentials.
set -euo pipefail
run_psql() {
  docker run --rm --network host -e PGPASSWORD=qa_only postgres:17 \
    psql -h 127.0.0.1 -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"
}
ACTOR=00000000-0000-4000-8000-000000000002
PRODUCT=00000000-0000-4000-8000-000000000003

# Two DIFFERENT idempotency requests compete for 10 jabas, 8 each:
# exactly one must succeed, the other must reject after the row lock.
run_psql -c "BEGIN; SELECT t2_qa.transfer_remainder(
  '00000000-0000-4000-8000-000000000401',
  '00000000-0000-4000-8000-000000000103',
  '00000000-0000-4000-8000-000000000205',
  '$PRODUCT',8,'JABAS','$ACTOR'); SELECT pg_sleep(2); COMMIT;" > /tmp/db02b-distinct-a.log 2>&1 &
a=$!
run_psql -c "BEGIN; SELECT t2_qa.transfer_remainder(
  '00000000-0000-4000-8000-000000000402',
  '00000000-0000-4000-8000-000000000103',
  '00000000-0000-4000-8000-000000000205',
  '$PRODUCT',8,'JABAS','$ACTOR'); SELECT pg_sleep(2); COMMIT;" > /tmp/db02b-distinct-b.log 2>&1 &
b=$!
ra=0; rb=0
wait "$a" || ra=$?
wait "$b" || rb=$?
if ! { { [ "$ra" -eq 0 ] && [ "$rb" -ne 0 ]; } || { [ "$ra" -ne 0 ] && [ "$rb" -eq 0 ]; }; }; then
  echo "DB02B FAIL: expected one winner and one overdraw loser" >&2
  cat /tmp/db02b-distinct-a.log /tmp/db02b-distinct-b.log >&2
  exit 1
fi
echo "DB02B distinct-key contention: exactly 1 success, 1 rejected"

# Two CONCURRENT calls with SAME key and SAME payload: both succeed,
# but only one movement and one stock posting must exist.
run_psql -c "BEGIN; SELECT t2_qa.transfer_remainder(
  '00000000-0000-4000-8000-000000000403',
  '00000000-0000-4000-8000-000000000105',
  '00000000-0000-4000-8000-000000000207',
  '$PRODUCT',5,'JABAS','$ACTOR'); SELECT pg_sleep(2); COMMIT;" > /tmp/db02b-same-a.log 2>&1 &
a=$!
run_psql -c "BEGIN; SELECT t2_qa.transfer_remainder(
  '00000000-0000-4000-8000-000000000403',
  '00000000-0000-4000-8000-000000000105',
  '00000000-0000-4000-8000-000000000207',
  '$PRODUCT',5,'JABAS','$ACTOR'); COMMIT;" > /tmp/db02b-same-b.log 2>&1 &
b=$!
ra=0; rb=0
wait "$a" || ra=$?
wait "$b" || rb=$?
if [ "$ra" -ne 0 ] || [ "$rb" -ne 0 ]; then
  echo "DB02B FAIL: same-key concurrent replay must succeed twice" >&2
  cat /tmp/db02b-same-a.log /tmp/db02b-same-b.log >&2
  exit 1
fi

run_psql <<'SQL'
DO $db02b_final$
DECLARE
  p uuid := '00000000-0000-4000-8000-000000000003';
  count_distinct integer;
  count_same integer;
BEGIN
  SELECT count(*) INTO count_distinct
  FROM t2.movements WHERE source_location_id='00000000-0000-4000-8000-000000000204'
    AND movement_kind='QA_REMAINDER';
  SELECT count(*) INTO count_same
  FROM t2.movements WHERE source_location_id='00000000-0000-4000-8000-000000000206'
    AND movement_kind='QA_REMAINDER';
  IF count_distinct <> 1 OR count_same <> 1 THEN
    RAISE EXCEPTION 'QA concurrent movements wrong: distinct %, same %',count_distinct,count_same;
  END IF;
  IF (SELECT quantity FROM t2_qa.current_positions
       WHERE location_id='00000000-0000-4000-8000-000000000204'
         AND product_id=p AND quantity_unit='JABAS') <> 2
     OR (SELECT quantity FROM t2_qa.current_positions
       WHERE location_id='00000000-0000-4000-8000-000000000205'
         AND product_id=p AND quantity_unit='JABAS') <> 8
     OR (SELECT quantity FROM t2_qa.current_positions
       WHERE location_id='00000000-0000-4000-8000-000000000206'
         AND product_id=p AND quantity_unit='JABAS') <> 0
     OR (SELECT quantity FROM t2_qa.current_positions
       WHERE location_id='00000000-0000-4000-8000-000000000207'
         AND product_id=p AND quantity_unit='JABAS') <> 5 THEN
    RAISE EXCEPTION 'QA concurrent quantities wrong';
  END IF;
  IF EXISTS (SELECT 1 FROM t2_qa.reconciliation_differences()) THEN
    RAISE EXCEPTION 'QA final opening+postings vs positions mismatch';
  END IF;
  RAISE NOTICE 'DB02B concurrency PASS: distinct keys reject overdraft; same key once; final reconciliation';
END;
$db02b_final$;
SQL
