#!/usr/bin/env bash
set -euo pipefail
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
actor=00000000-0000-0000-0000-000000000001
psql -X -v ON_ERROR_STOP=1 -At >"$tmp/first" 2>&1 <<SQL &
begin;
select f56_planning.save_batch('$actor','80000000-0000-0000-0000-000000000001','2026-12-11',public.test_items(4));
select pg_sleep(3);
commit;
SQL
first=$!
for n in $(seq 1 40); do
  if psql -X -Atc "select count(*) from pg_locks where locktype='advisory' and classid=31856 and granted" | grep -qx 1; then break; fi
  sleep 0.1
done
test "$(psql -X -Atc "select count(*) from pg_locks where locktype='advisory' and classid=31856 and granted")" = 1
psql -X -v ON_ERROR_STOP=1 -At >"$tmp/second" 2>&1 <<SQL &
select f56_planning.save_batch('$actor','80000000-0000-0000-0000-000000000002','2026-12-12',jsonb_set(jsonb_set(public.test_items(0),'{0,id}','"20000000-0000-0000-0000-000000000002"'),'{0,expected}','0'));
SQL
second=$!
for n in $(seq 1 20); do
  if psql -X -Atc "select count(*) from pg_locks where locktype='advisory' and classid=31856 and not granted" | grep -qx 1; then break; fi
  sleep 0.1
done
test "$(psql -X -Atc "select count(*) from pg_locks where locktype='advisory' and classid=31856 and not granted")" = 1
wait "$first"
wait "$second"
echo F56A3_CROSS_DAY_PASS

psql -X -v ON_ERROR_STOP=1 -c 'grant usage on schema f56_planning,auth to authenticated; grant execute on function f56_planning.require_live_identity() to authenticated; grant select,update on auth.sessions,public.profiles to authenticated' >/dev/null
psql -X -v ON_ERROR_STOP=1 -At >"$tmp/identity" 2>&1 <<'SQL' &
begin;
set session authorization authenticator;
set role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","aud":"authenticated","is_anonymous":false,"sub":"00000000-0000-0000-0000-000000000001","session_id":"70000000-0000-0000-0000-000000000001","exp":4102444800}',true);
select f56_planning.require_live_identity();
select pg_sleep(3);
commit;
SQL
first=$!
for n in $(seq 1 40); do
  if psql -X -Atc "select count(*) from pg_stat_activity where query like 'select pg_sleep(3)%' and state='active'" | grep -qx 1; then break; fi
  sleep 0.1
done
psql -X -v ON_ERROR_STOP=1 -c "delete from auth.sessions where id='70000000-0000-0000-0000-000000000001'" >"$tmp/revoke" 2>&1 &
second=$!
for n in $(seq 1 20); do
  if psql -X -Atc "select count(*) from pg_stat_activity where wait_event_type='Lock' and query like 'delete from auth.sessions%'" | grep -qx 1; then break; fi
  sleep 0.1
done
test "$(psql -X -Atc "select count(*) from pg_stat_activity where wait_event_type='Lock' and query like 'delete from auth.sessions%'")" = 1
wait "$first"
wait "$second"
psql -X -v ON_ERROR_STOP=1 -c 'revoke execute on function f56_planning.require_live_identity() from authenticated; revoke usage on schema f56_planning,auth from authenticated; revoke select,update on auth.sessions,public.profiles from authenticated' >/dev/null
echo F56A3_REVOCATION_RACE_PASS
