#!/usr/bin/env bash
set -euo pipefail
tmp="$(mktemp -d)"
trap 'rm -f "$tmp"/holder "$tmp"/waiter; rmdir "$tmp"' EXIT
wait_sleep() {
 for n in $(seq 1 60); do
  if psql -X -Atc "select count(*) from pg_stat_activity where application_name='$1' and wait_event='PgSleep'" | grep -qx 1; then return; fi
  sleep .1
 done
 echo F56A5_HOLDER_TIMEOUT; exit 1
}
wait_blocked() {
 for n in $(seq 1 50); do
  if psql -X -Atc "select count(*) from pg_stat_activity w join pg_stat_activity h on h.pid=any(pg_blocking_pids(w.pid)) where w.application_name='$1' and h.application_name='$2'" | grep -qx 1; then return; fi
  sleep .1
 done
 echo F56A5_WAIT_NOT_OBSERVED; exit 1
}
# Reference first: the changed assignment cannot commit afterwards.
PGAPPNAME=f56a5_ref_holder psql -X -v ON_ERROR_STOP=1 -At >"$tmp/holder" 2>&1 <<'SQL' &
begin;
insert into f56_planning.dispatch_weighing_refs(event_id,program_id,revision,assignment_id)
values('90000000-0000-0000-0000-000000000005','20000000-0000-0000-0000-000000000002',1,'50000000-0000-0000-0000-000000000001');
select pg_sleep(5);
commit;
SQL
holder=$!
wait_sleep f56a5_ref_holder
PGAPPNAME=f56a5_writer_waiter psql -X -v ON_ERROR_STOP=1 -At >"$tmp/waiter" 2>&1 <<'SQL' &
select f56_planning.save_batch('00000000-0000-0000-0000-000000000001','90000000-0000-0000-0000-000000000006','2026-12-12',
 jsonb_set(jsonb_set(jsonb_set(public.test_items(1),'{0,id}','"20000000-0000-0000-0000-000000000002"'),'{0,expected}','1'),'{0,distributions,0,assignments,0,quantity}','9'));
SQL
waiter=$!
wait_blocked f56a5_writer_waiter f56a5_ref_holder
wait "$holder"
if wait "$waiter"; then echo F56A5_WEIGHED_EDIT_ACCEPTED; exit 1; fi
grep -q 'planning.weighed_assignment_protected' "$tmp/waiter"
test "$(psql -X -Atc "select max(revision) from f56_planning.revisions where program_id='20000000-0000-0000-0000-000000000002'")" = 1
# Writer first: a later reference to the prior revision is rejected as stale.
PGAPPNAME=f56a5_writer_holder psql -X -v ON_ERROR_STOP=1 -At >"$tmp/holder" 2>&1 <<'SQL' &
begin;
select f56_planning.save_batch('00000000-0000-0000-0000-000000000001','90000000-0000-0000-0000-000000000007','2026-12-12',
 jsonb_set(jsonb_set(public.test_items(1),'{0,id}','"20000000-0000-0000-0000-000000000002"'),'{0,expected}','1'));
select pg_sleep(5);
commit;
SQL
holder=$!
wait_sleep f56a5_writer_holder
PGAPPNAME=f56a5_ref_waiter psql -X -v ON_ERROR_STOP=1 -At >"$tmp/waiter" 2>&1 <<'SQL' &
insert into f56_planning.dispatch_weighing_refs(event_id,program_id,revision,assignment_id)
values('90000000-0000-0000-0000-000000000008','20000000-0000-0000-0000-000000000002',1,'50000000-0000-0000-0000-000000000001');
SQL
waiter=$!
wait_blocked f56a5_ref_waiter f56a5_writer_holder
wait "$holder"
if wait "$waiter"; then echo F56A5_STALE_REFERENCE_ACCEPTED; exit 1; fi
grep -q 'planning.stale_weighing_reference' "$tmp/waiter"
echo F56A5_DISPATCH_RACES_PASS