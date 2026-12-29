#!/usr/bin/env bash
# INT04 race harness, NEVER execute against a shared database.
set -euo pipefail
test "$PGHOST" = "127.0.0.1"
test "$PGDATABASE" = "aveliza_int04_disposable"
test "$PGUSER" = "postgres"
test -z "$(printenv SUPABASE_DB_URL || true)"
test -z "$(printenv DATABASE_URL || true)"
test "$(psql -Atqc 'SELECT current_database()')" = "aveliza_int04_disposable"

psql -v ON_ERROR_STOP=1 -f scripts/qa/int04ConcurrentFixture.disposable.sql
psql -v ON_ERROR_STOP=1 -f scripts/qa/int04ConcurrentA.disposable.sql > int04-race-a.log 2>&1 &
pid_a=$!
psql -v ON_ERROR_STOP=1 -f scripts/qa/int04ConcurrentB.disposable.sql > int04-race-b.log 2>&1 &
pid_b=$!
set +e
wait "$pid_a"; a=$?
wait "$pid_b"; b=$?
set -e
if [ "$a" -eq 0 ] && [ "$b" -ne 0 ]; then
  grep -q 'T2_INV_VERSION_CONFLICT' int04-race-b.log
elif [ "$a" -ne 0 ] && [ "$b" -eq 0 ]; then
  grep -q 'T2_INV_VERSION_CONFLICT' int04-race-a.log
else
  echo "INT04 race did not produce exactly one success and one VERSION_CONFLICT" >&2
  sed -n '1,80p' int04-race-a.log >&2
  sed -n '1,80p' int04-race-b.log >&2
  exit 2
fi

test "$(psql -Atqc 'SELECT count(*) FROM t2.inventory_reservations')" = "1"
test "$(psql -Atqc 'SELECT physical_qty FROM t2.inventory_buckets')" = "10"
test "$(psql -Atqc 'SELECT reserved_qty FROM t2.inventory_buckets')" = "8"
test "$(psql -Atqc 'SELECT sum(pending_qty) FROM t2.inventory_demands')" = "8"
test "$(psql -Atqc 'SELECT count(*) FROM t2.inventory_operation_receipts')" = "1"
test "$(psql -Atqc 'SELECT count(*) FROM t2.inventory_audit_events')" = "1"
echo "INT04_PG_CONCURRENT_RESERVATION_PASS: 1 success + 1 stale conflict, physical=10 reserved=8, audit=1"
