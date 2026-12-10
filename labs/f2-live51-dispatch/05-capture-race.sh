#!/usr/bin/env bash
set -euo pipefail
: "${F51_CONTAINER:?}" "${RUNNER_TEMP:?}"
psql=(docker exec -i "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1)
"${psql[@]}" -c "UPDATE f51_private.actor_scope SET revoked_at=NULL WHERE login='f51_fixture_alice'" >/dev/null
"${psql[@]}" -c "UPDATE f51_private.operation_scope SET revoked_at=NULL WHERE actor='00000000-0000-4000-8000-000000000011'" >/dev/null
holder="$RUNNER_TEMP/f51-holder.log"
waiter="$RUNNER_TEMP/f51-waiter.log"
docker exec -i -e PGAPPNAME=f51_capture_holder "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1 >"$holder" 2>&1 <<'SQL' &
SET SESSION AUTHORIZATION f51_fixture_alice;
BEGIN;
SELECT f51_api.capture('00000000-0000-4000-8000-000000000009','2026-12-01','p1','o2','t2',4);
SELECT pg_sleep(8);
COMMIT;
SQL
holder_pid=$!
for i in $(seq 1 60); do
  state=$(docker exec "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -Atc "SELECT count(*) FROM pg_stat_activity WHERE application_name='f51_capture_holder' AND wait_event='PgSleep'")
  [ "$state" = 1 ] && break
  [ "$i" -lt 60 ] || { echo F51_HOLDER_TIMEOUT; exit 1; }
  sleep .1
done
docker exec -i -e PGAPPNAME=f51_save_waiter "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1 >"$waiter" 2>&1 <<'SQL' &
SET SESSION AUTHORIZATION f51_fixture_alice;
SELECT f51_api.save_program('00000000-0000-4000-8000-000000000010','p1','2026-12-01','d1','r1','v1',1,20,'[{"order":"o1","truck":"t1","quantity":15},{"order":"o2","truck":"t2","quantity":5}]');
SQL
waiter_pid=$!
for i in $(seq 1 50); do
  state=$(docker exec "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -Atc "SELECT count(*) FROM pg_stat_activity w JOIN pg_stat_activity h ON h.pid=ANY(pg_blocking_pids(w.pid)) WHERE w.application_name='f51_save_waiter' AND h.application_name='f51_capture_holder'")
  [ "$state" = 1 ] && break
  [ "$i" -lt 50 ] || { echo F51_WAIT_NOT_OBSERVED; exit 1; }
  sleep .1
done
wait "$holder_pid"
if wait "$waiter_pid"; then echo F51_GUARD_FAILED; exit 1; fi
grep -q 'weighed assignment protected' "$waiter"
"${psql[@]}" -Atc "SELECT CASE WHEN (SELECT count(*) FROM f51_lab.weighings)=2 AND (SELECT revision FROM f31_ledger.program WHERE id='p1')=1 AND (SELECT quantity FROM f32_lab.assignments WHERE program_id='p1' AND order_id='o2' AND truck_id='t2')=10 THEN 'F51_CAPTURE_RACE_PASS' ELSE 'F51_CAPTURE_RACE_FAIL' END" | grep -qx F51_CAPTURE_RACE_PASS
echo F51_CAPTURE_RACE_PASS