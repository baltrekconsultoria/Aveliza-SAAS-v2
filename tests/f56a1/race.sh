#!/usr/bin/env bash
set -euo pipefail
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
actor=00000000-0000-0000-0000-000000000001
request=60000000-0000-0000-0000-000000000003
query="select f56_planning.save_batch('$actor','$request','2026-12-11',public.test_items(2));"
psql -X -v ON_ERROR_STOP=1 -At >"$tmp/first" 2>&1 <<SQL &
begin;
$query
select pg_sleep(3);
commit;
SQL
first=$!
for n in $(seq 1 40); do
  if psql -X -Atc "select count(*) from pg_locks where locktype='advisory' and granted" | grep -qx 1; then break; fi
  sleep 0.1
done
test "$(psql -X -Atc "select count(*) from pg_locks where locktype='advisory' and granted")" = 1
psql -X -v ON_ERROR_STOP=1 -Atc "$query" >"$tmp/second" &
second=$!
wait "$first"
wait "$second"
grep -q '"replayed": false' "$tmp/first"
grep -q '"replayed": true' "$tmp/second"
test "$(psql -X -Atc "select count(*) from f56_planning.revisions where program_id='20000000-0000-0000-0000-000000000001' and revision=3")" = 1
echo F56A2_REPLAY_RACE_PASS

first_query="select f56_planning.save_batch('$actor','60000000-0000-0000-0000-000000000004','2026-12-11',public.test_items(3));"
second_query="select f56_planning.save_batch('$actor','60000000-0000-0000-0000-000000000005','2026-12-11',public.test_items(3));"
psql -X -v ON_ERROR_STOP=1 -At >"$tmp/first-stale" 2>&1 <<SQL &
begin;
$first_query
select pg_sleep(3);
commit;
SQL
first=$!
for n in $(seq 1 40); do
  if psql -X -Atc "select count(*) from pg_locks where locktype='advisory' and granted" | grep -qx 1; then break; fi
  sleep 0.1
done
test "$(psql -X -Atc "select count(*) from pg_locks where locktype='advisory' and granted")" = 1
if psql -X -v ON_ERROR_STOP=1 -Atc "$second_query" >"$tmp/second-stale" 2>&1; then
  echo 'stale concurrent request was accepted' >&2
  exit 1
fi
wait "$first"
grep -q 'planning.stale_revision' "$tmp/second-stale"
test "$(psql -X -Atc "select count(*) from f56_planning.revisions where program_id='20000000-0000-0000-0000-000000000001' and revision=4")" = 1
echo F56A2_STALE_RACE_PASS
