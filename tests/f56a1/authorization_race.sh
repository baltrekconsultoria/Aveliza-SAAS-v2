#!/usr/bin/env bash
set -euo pipefail
tmp="$(mktemp -d)"
trap 'rm -f "$tmp"/holder "$tmp"/waiter; rmdir "$tmp"' EXIT
actor=00000000-0000-0000-0000-000000000001
psql -X -v ON_ERROR_STOP=1 -c "insert into f56_planning.reference_scopes values ('$actor','2026-12-11','WRITE','resource','fixture-race',clock_timestamp()+interval '1 hour',null)" >/dev/null
wait_sleep() {
 for n in $(seq 1 60); do
  if psql -X -Atc "select count(*) from pg_stat_activity where application_name='$1' and wait_event='PgSleep'" | grep -qx 1; then return; fi
  sleep .1
 done
 echo F56A4_HOLDER_TIMEOUT; exit 1
}
wait_blocked() {
 for n in $(seq 1 50); do
  if psql -X -Atc "select count(*) from pg_stat_activity w join pg_stat_activity h on h.pid=any(pg_blocking_pids(w.pid)) where w.application_name='$1' and h.application_name='$2'" | grep -qx 1; then return; fi
  sleep .1
 done
 echo F56A4_WAIT_NOT_OBSERVED; exit 1
}
# An authorization which wins first keeps its scope through commit.
PGAPPNAME=f56a4_scope_holder psql -X -v ON_ERROR_STOP=1 -At >"$tmp/holder" 2>&1 <<SQL &
begin;
select pg_advisory_xact_lock(31856,3);
select f56_planning.require_reference('$actor','2026-12-11','WRITE','resource','fixture-race');
select pg_sleep(5);
commit;
SQL
holder=$!
wait_sleep f56a4_scope_holder
PGAPPNAME=f56a4_revoke_waiter psql -X -v ON_ERROR_STOP=1 -At >"$tmp/waiter" 2>&1 <<SQL &
begin;
select pg_advisory_xact_lock(31856,3);
update f56_planning.reference_scopes set revoked_at=clock_timestamp() where actor_id='$actor' and reference='fixture-race';
commit;
SQL
waiter=$!
wait_blocked f56a4_revoke_waiter f56a4_scope_holder
wait "$holder"; wait "$waiter"
# When revocation wins, the subsequent authorization must fail.
psql -X -v ON_ERROR_STOP=1 -c "update f56_planning.reference_scopes set revoked_at=null where actor_id='$actor' and reference='fixture-race'" >/dev/null
PGAPPNAME=f56a4_revoke_holder psql -X -v ON_ERROR_STOP=1 -At >"$tmp/holder" 2>&1 <<SQL &
begin;
select pg_advisory_xact_lock(31856,3);
update f56_planning.reference_scopes set revoked_at=clock_timestamp() where actor_id='$actor' and reference='fixture-race';
select pg_sleep(5);
commit;
SQL
holder=$!
wait_sleep f56a4_revoke_holder
PGAPPNAME=f56a4_scope_waiter psql -X -v ON_ERROR_STOP=1 -At >"$tmp/waiter" 2>&1 <<SQL &
begin;
select pg_advisory_xact_lock(31856,3);
select f56_planning.require_reference('$actor','2026-12-11','WRITE','resource','fixture-race');
commit;
SQL
waiter=$!
wait_blocked f56a4_scope_waiter f56a4_revoke_holder
wait "$holder"
if wait "$waiter"; then echo F56A4_REVOKED_SCOPE_ACCEPTED; exit 1; fi
grep -q 'planning.scope_denied' "$tmp/waiter"
psql -X -v ON_ERROR_STOP=1 -c "delete from f56_planning.reference_scopes where actor_id='$actor' and reference='fixture-race'" >/dev/null
echo F56A4_SCOPE_RACES_PASS