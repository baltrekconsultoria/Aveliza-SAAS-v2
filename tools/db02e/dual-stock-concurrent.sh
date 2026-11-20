#!/usr/bin/env bash
# DB02E: concurrent isolated QA only; no client database credentials.
set -euo pipefail
run_psql() {
  docker run --rm --network host -e PGPASSWORD=qa_only postgres:17 \
    psql -h 127.0.0.1 -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"
}
ACTOR=00000000-0000-4000-8000-000000000002
P=00000000-0000-4000-8000-000000000003
# Different keys compete for 10 crates + 100 birds. Exactly one 8/80 transfer.
run_psql -c "BEGIN; SELECT t2_qa.dual_transfer(
  '00000000-0000-4000-8000-000000000811',
  '00000000-0000-4000-8000-000000000603',
  '00000000-0000-4000-8000-000000000704',
  '$P','QA_COND_A','QA_ORIGIN_A',8,80,'$ACTOR');
  SELECT pg_sleep(2); COMMIT;" > /tmp/db02e-diff-a.log 2>&1 &
a=$!
run_psql -c "BEGIN; SELECT t2_qa.dual_transfer(
  '00000000-0000-4000-8000-000000000812',
  '00000000-0000-4000-8000-000000000603',
  '00000000-0000-4000-8000-000000000704',
  '$P','QA_COND_A','QA_ORIGIN_A',8,80,'$ACTOR');
  COMMIT;" > /tmp/db02e-diff-b.log 2>&1 &
b=$!
ra=0;rb=0
wait "$a" || ra=$?
wait "$b" || rb=$?
if ! { { [ "$ra" -eq 0 ] && [ "$rb" -ne 0 ]; } || { [ "$ra" -ne 0 ] && [ "$rb" -eq 0 ]; }; }; then
  echo 'DB02E FAIL: expected one successful transfer and one rejection' >&2
  cat /tmp/db02e-diff-a.log /tmp/db02e-diff-b.log >&2
  exit 1
fi
echo 'DB02E concurrent different keys: one atomic winner and one rejected'

# Same key+payload from two sessions: both succeed; one transfer only.
run_psql -c "BEGIN; SELECT t2_qa.dual_transfer(
  '00000000-0000-4000-8000-000000000813',
  '00000000-0000-4000-8000-000000000605',
  '00000000-0000-4000-8000-000000000706',
  '$P','QA_COND_A','QA_ORIGIN_A',5,50,'$ACTOR');
  SELECT pg_sleep(2); COMMIT;" > /tmp/db02e-same-a.log 2>&1 &
a=$!
run_psql -c "BEGIN; SELECT t2_qa.dual_transfer(
  '00000000-0000-4000-8000-000000000813',
  '00000000-0000-4000-8000-000000000605',
  '00000000-0000-4000-8000-000000000706',
  '$P','QA_COND_A','QA_ORIGIN_A',5,50,'$ACTOR'); COMMIT;" > /tmp/db02e-same-b.log 2>&1 &
b=$!
ra=0;rb=0
wait "$a" || ra=$?
wait "$b" || rb=$?
if [ "$ra" -ne 0 ] || [ "$rb" -ne 0 ]; then
  echo 'DB02E FAIL: identical requests must both return the same effect' >&2
  cat /tmp/db02e-same-a.log /tmp/db02e-same-b.log >&2
  exit 1
fi

run_psql <<'SQL'
DO $dual_concurrent$
DECLARE
  p uuid := '00000000-0000-4000-8000-000000000003';
BEGIN
  IF (SELECT count(*) FROM t2_qa.dual_transfers
      WHERE source_load_id='00000000-0000-4000-8000-000000000603')<>1
   OR (SELECT count(*) FROM t2_qa.dual_transfers
      WHERE source_load_id='00000000-0000-4000-8000-000000000605')<>1 THEN
     RAISE EXCEPTION 'QA FAIL: duplicate concurrent transfers';
  END IF;
  IF (SELECT crates FROM t2_qa.dual_current
     WHERE location_id='00000000-0000-4000-8000-000000000703'
       AND product_id=p)<>2
     OR (SELECT birds FROM t2_qa.dual_current
     WHERE location_id='00000000-0000-4000-8000-000000000703'
       AND product_id=p)<>20
     OR (SELECT crates FROM t2_qa.dual_current
     WHERE location_id='00000000-0000-4000-8000-000000000704'
       AND product_id=p)<>8
     OR (SELECT birds FROM t2_qa.dual_current
     WHERE location_id='00000000-0000-4000-8000-000000000704'
       AND product_id=p)<>80
     OR (SELECT crates FROM t2_qa.dual_current
     WHERE location_id='00000000-0000-4000-8000-000000000705'
       AND product_id=p)<>0
     OR (SELECT birds FROM t2_qa.dual_current
     WHERE location_id='00000000-0000-4000-8000-000000000705'
       AND product_id=p)<>0
     OR (SELECT crates FROM t2_qa.dual_current
     WHERE location_id='00000000-0000-4000-8000-000000000706'
       AND product_id=p)<>5
     OR (SELECT birds FROM t2_qa.dual_current
     WHERE location_id='00000000-0000-4000-8000-000000000706'
       AND product_id=p)<>50 THEN
    RAISE EXCEPTION 'QA FAIL: concurrent stock quantities wrong';
  END IF;
  IF EXISTS (SELECT 1 FROM t2_qa.dual_reconciliation_differences()) THEN
    RAISE EXCEPTION 'QA FAIL: dual quantities fail reconciliation';
  END IF;
  RAISE NOTICE 'DB02E concurrency PASS: crates+birds atomic, replay idempotent, no negatives';
END;
$dual_concurrent$;
SQL
