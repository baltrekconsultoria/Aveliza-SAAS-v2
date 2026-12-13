#!/usr/bin/env bash
set -euo pipefail
tmp="$(mktemp -d)"
trap 'rm -f "$tmp"/holder "$tmp"/waiter; rmdir "$tmp"' EXIT
wait_sleep(){ for n in $(seq 1 80); do if psql -X -Atc "select count(*) from pg_stat_activity where application_name='$1' and wait_event='PgSleep'" | grep -qx 1; then return; fi; sleep .1; done; echo F56A8_HOLDER_TIMEOUT; exit 1; }
wait_blocked(){ for n in $(seq 1 80); do if psql -X -Atc "select count(*) from pg_stat_activity w join pg_stat_activity h on h.pid=any(pg_blocking_pids(w.pid)) where w.application_name='$1' and h.application_name='$2'" | grep -qx 1; then return; fi; sleep .1; done; echo F56A8_WAIT_NOT_OBSERVED; exit 1; }
read -r -d '' SAVE_SQL <<'SQL' || true
set session authorization authenticator;
set role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","aud":"authenticated","is_anonymous":false,"sub":"00000000-0000-0000-0000-000000000001","session_id":"70000000-0000-0000-0000-000000000001","exp":4102444800}',false);
select public.f56a8_qa_save(gen_random_uuid(),'2026-01-01',jsonb_build_array(jsonb_build_object('id',p.id,'expected',r.revision,'distributions',coalesce((select jsonb_agg(to_jsonb(d)||jsonb_build_object('demand_version',1,'supply_version',1,'compatibility_version',1,'assignments',coalesce((select jsonb_agg(to_jsonb(a)||jsonb_build_object('capacity_version',1)) from f56_planning.assignments a where a.program_id=d.program_id and a.revision=d.revision and a.distribution_id=d.id),'[]'::jsonb))) from f56_planning.distributions d where d.program_id=p.id and d.revision=r.revision),'[]'::jsonb)))) from f56_planning.programs p join lateral (select max(revision) revision from f56_planning.revisions where program_id=p.id) r on true where p.id='20000000-0000-0000-0000-000000000009';
SQL
# Capacity update commits first: same quantity but a new version must reject the waiting writer.
PGAPPNAME=f56a8_cap_holder psql -X -v ON_ERROR_STOP=1 -At >"$tmp/holder" 2>&1 <<'SQL' &
begin;
update f56_planning.qa_limits set version=2 where kind='resource' and reference='QA-A';
select pg_sleep(4);
commit;
SQL
holder=$!; wait_sleep f56a8_cap_holder
PGAPPNAME=f56a8_writer_waiter psql -X -v ON_ERROR_STOP=1 -At >"$tmp/waiter" 2>&1 <<<"$SAVE_SQL" &
waiter=$!; wait_blocked f56a8_writer_waiter f56a8_cap_holder; wait "$holder"
if wait "$waiter"; then echo F56A8_STALE_CAPACITY_ACCEPTED; exit 1; fi
grep -q 'qa.stale_capacity' "$tmp/waiter"
psql -X -v ON_ERROR_STOP=1 -c "update f56_planning.qa_limits set version=1 where kind='resource' and reference='QA-A'" >/dev/null
# Writer holds a shared lock until commit; the updater must wait.
PGAPPNAME=f56a8_writer_holder psql -X -v ON_ERROR_STOP=1 -At >"$tmp/holder" 2>&1 <<SQL &
begin;
$SAVE_SQL
select pg_sleep(4);
commit;
SQL
holder=$!; wait_sleep f56a8_writer_holder
PGAPPNAME=f56a8_cap_waiter psql -X -v ON_ERROR_STOP=1 -At >"$tmp/waiter" 2>&1 <<'SQL' &
update f56_planning.qa_limits set version=2 where kind='resource' and reference='QA-A';
SQL
waiter=$!; wait_blocked f56a8_cap_waiter f56a8_writer_holder; wait "$holder"; wait "$waiter"
psql -X -v ON_ERROR_STOP=1 -c "update f56_planning.qa_limits set version=1 where kind='resource' and reference='QA-A'" >/dev/null
echo F56A8_CAPACITY_VERSION_RACES_PASS
