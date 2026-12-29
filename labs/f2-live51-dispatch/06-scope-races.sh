#!/usr/bin/env bash
set -euo pipefail
: "${F51_CONTAINER:?}" "${RUNNER_TEMP:?}"
pg=(docker exec "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1)
wait_sleep() {
 for i in $(seq 1 60); do
  state=$("${pg[@]}" -Atc "SELECT count(*) FROM pg_stat_activity WHERE application_name='$1' AND wait_event='PgSleep'")
  [ "$state" = 1 ] && return
  sleep .1
 done
 echo F51_HOLDER_TIMEOUT; exit 1
}
wait_blocked() {
 for i in $(seq 1 50); do
  state=$("${pg[@]}" -Atc "SELECT count(*) FROM pg_stat_activity w JOIN pg_stat_activity h ON h.pid=ANY(pg_blocking_pids(w.pid)) WHERE w.application_name='$1' AND h.application_name='$2'")
  [ "$state" = 1 ] && return
  sleep .1
 done
 echo F51_WAIT_NOT_OBSERVED; exit 1
}
# Destination change takes the same row lock used by authorization.
docker exec -i -e PGAPPNAME=f51_dest_holder "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1 >"$RUNNER_TEMP/f51-dest-holder.log" 2>&1 <<'SQL' &
BEGIN;
UPDATE f51_private.resource_destination SET destination='00000000-0000-4000-8000-000000000022' WHERE resource='r1';
SELECT pg_sleep(8);
COMMIT;
SQL
holder=$!
wait_sleep f51_dest_holder
docker exec -i -e PGAPPNAME=f51_dest_waiter "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1 >"$RUNNER_TEMP/f51-dest-waiter.log" 2>&1 <<'SQL' &
SET SESSION AUTHORIZATION f51_fixture_alice;
SELECT f51_api.read_program('2026-12-01','p1');
SQL
waiter=$!
wait_blocked f51_dest_waiter f51_dest_holder
wait "$holder"
if wait "$waiter"; then echo F51_DESTINATION_RACE_FAILED; exit 1; fi
grep -q 'destination unverified or different' "$RUNNER_TEMP/f51-dest-waiter.log"
"${pg[@]}" -c "UPDATE f51_private.resource_destination SET destination='00000000-0000-4000-8000-000000000021' WHERE resource='r1'" >/dev/null
# The synthetic revoker explicitly follows the common day-lock protocol.
docker exec -i -e PGAPPNAME=f51_revoke_holder "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1 >"$RUNNER_TEMP/f51-revoke-holder.log" 2>&1 <<'SQL' &
BEGIN;
SELECT day FROM f31_ledger.day_lock WHERE day='2026-12-01' FOR UPDATE;
UPDATE f51_private.actor_scope SET revoked_at=clock_timestamp() WHERE login='f51_fixture_alice';
SELECT pg_sleep(8);
COMMIT;
SQL
holder=$!
wait_sleep f51_revoke_holder
docker exec -i -e PGAPPNAME=f51_revoke_waiter "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1 >"$RUNNER_TEMP/f51-revoke-waiter.log" 2>&1 <<'SQL' &
SET SESSION AUTHORIZATION f51_fixture_alice;
SELECT f51_api.read_program('2026-12-01','p1');
SQL
waiter=$!
wait_blocked f51_revoke_waiter f51_revoke_holder
wait "$holder"
if wait "$waiter"; then echo F51_REVOCATION_RACE_FAILED; exit 1; fi
grep -q 'scope denied' "$RUNNER_TEMP/f51-revoke-waiter.log"
# Reverse order: an already-authorized reader holds destination until it commits.
"${pg[@]}" -c "UPDATE f51_private.actor_scope SET revoked_at=NULL WHERE login='f51_fixture_alice'" >/dev/null
docker exec -i -e PGAPPNAME=f51_read_dest_holder "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1 >"$RUNNER_TEMP/f51-read-dest-holder.log" 2>&1 <<'SQL' &
SET SESSION AUTHORIZATION f51_fixture_alice;
BEGIN;
SELECT f51_api.read_program('2026-12-01','p1');
SELECT pg_sleep(8);
COMMIT;
SQL
holder=$!
wait_sleep f51_read_dest_holder
docker exec -i -e PGAPPNAME=f51_dest_update_waiter "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1 >"$RUNNER_TEMP/f51-dest-update-waiter.log" 2>&1 <<'SQL' &
UPDATE f51_private.resource_destination SET destination='00000000-0000-4000-8000-000000000022' WHERE resource='r1';
SQL
waiter=$!
wait_blocked f51_dest_update_waiter f51_read_dest_holder
wait "$holder"
wait "$waiter"
"${pg[@]}" -c "UPDATE f51_private.resource_destination SET destination='00000000-0000-4000-8000-000000000021' WHERE resource='r1'" >/dev/null
# Reverse order: the revoker waits for an already-authorized reader.
docker exec -i -e PGAPPNAME=f51_read_scope_holder "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1 >"$RUNNER_TEMP/f51-read-scope-holder.log" 2>&1 <<'SQL' &
SET SESSION AUTHORIZATION f51_fixture_alice;
BEGIN;
SELECT f51_api.read_program('2026-12-01','p1');
SELECT pg_sleep(8);
COMMIT;
SQL
holder=$!
wait_sleep f51_read_scope_holder
docker exec -i -e PGAPPNAME=f51_revoke_update_waiter "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1 >"$RUNNER_TEMP/f51-revoke-update-waiter.log" 2>&1 <<'SQL' &
BEGIN;
SELECT day FROM f31_ledger.day_lock WHERE day='2026-12-01' FOR UPDATE;
UPDATE f51_private.actor_scope SET revoked_at=clock_timestamp() WHERE login='f51_fixture_alice';
COMMIT;
SQL
waiter=$!
wait_blocked f51_revoke_update_waiter f51_read_scope_holder
wait "$holder"
wait "$waiter"
if docker exec -i "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1 >"$RUNNER_TEMP/f51-post-revoke.log" 2>&1 <<'SQL'
SET SESSION AUTHORIZATION f51_fixture_alice;
SELECT f51_api.read_program('2026-12-01','p1');
SQL
then echo F51_POST_REVOCATION_FAILED; exit 1; fi
grep -q 'scope denied' "$RUNNER_TEMP/f51-post-revoke.log"
echo F51_DESTINATION_AND_REVOCATION_RACES_BOTH_ORDERS_PASS