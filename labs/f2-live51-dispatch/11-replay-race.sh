#!/usr/bin/env bash
set -euo pipefail
: "${F51_CONTAINER:?}" "${RUNNER_TEMP:?}"
pg=(docker exec -i "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1)
"${pg[@]}" -c "INSERT INTO f51_private.operation_scope VALUES ('00000000-0000-4000-8000-000000000011','2026-12-01','save','program','p8',clock_timestamp()+interval '1 day',NULL)" >/dev/null
sql="SELECT f51_api.save_batch('00000000-0000-4000-8000-000000000203','2026-12-01','[{\"id\":\"p8\",\"demand\":\"d3\",\"resource\":\"r5\",\"source\":\"v3\",\"expected\":0,\"quantity\":0,\"assignments\":[]}]');"
docker exec -i -e PGAPPNAME=f54_replay_holder "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1 >"$RUNNER_TEMP/f54-replay-holder.log" 2>&1 <<SQL &
SET SESSION AUTHORIZATION f51_fixture_alice;
BEGIN;
$sql
SELECT pg_sleep(8);
COMMIT;
SQL
holder=$!
for i in $(seq 1 60); do
 state=$("${pg[@]}" -Atc "SELECT count(*) FROM pg_stat_activity WHERE application_name='f54_replay_holder' AND wait_event='PgSleep'")
 [ "$state" = 1 ] && break
 [ "$i" -lt 60 ] || { echo F54_REPLAY_HOLDER_TIMEOUT; exit 1; }
 sleep .1
done
docker exec -i -e PGAPPNAME=f54_replay_waiter "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1 >"$RUNNER_TEMP/f54-replay-waiter.log" 2>&1 <<SQL &
SET SESSION AUTHORIZATION f51_fixture_alice;
$sql
SQL
waiter=$!
for i in $(seq 1 50); do
 state=$("${pg[@]}" -Atc "SELECT count(*) FROM pg_stat_activity w JOIN pg_stat_activity h ON h.pid=ANY(pg_blocking_pids(w.pid)) WHERE w.application_name='f54_replay_waiter' AND h.application_name='f54_replay_holder'")
 [ "$state" = 1 ] && break
 [ "$i" -lt 50 ] || { echo F54_REPLAY_WAIT_NOT_OBSERVED; exit 1; }
 sleep .1
done
wait "$holder"
wait "$waiter"
grep -q '"replayed": true' "$RUNNER_TEMP/f54-replay-waiter.log"
"${pg[@]}" -Atc "SELECT CASE WHEN (SELECT count(*) FROM f51_private.batch_receipts WHERE request='00000000-0000-4000-8000-000000000203')=1 AND (SELECT count(*) FROM f32_lab.program_history WHERE program_id='p8')=1 THEN 'F54_REPLAY_RACE_PASS' ELSE 'F54_REPLAY_RACE_FAIL' END" | grep -qx F54_REPLAY_RACE_PASS
echo F54_REPLAY_RACE_PASS