#!/usr/bin/env bash
set -euo pipefail
: "${F51_CONTAINER:?}" "${RUNNER_TEMP:?}"
pg=(docker exec -i "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1)
"${pg[@]}" >/dev/null <<'SQL'
UPDATE f51_private.actor_scope SET revoked_at=NULL WHERE login='f51_fixture_alice';
INSERT INTO f31_ledger.day_lock VALUES ('2026-12-02');
INSERT INTO f31_ledger.demand VALUES ('d3','v3','male','JABAS',20);
INSERT INTO f31_ledger.resource VALUES ('r5','source-cross','male','JABAS',25);
INSERT INTO f31_ledger.resource_ledger VALUES ('r5',0);
INSERT INTO f32_lab.resource_state(resource_id) VALUES ('r5');
INSERT INTO f51_private.resource_destination VALUES ('r5','00000000-0000-4000-8000-000000000021');
INSERT INTO f51_private.actor_scope VALUES ('f51_fixture_bob','2026-12-02','00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000021',clock_timestamp()+interval '1 day',NULL);
INSERT INTO f51_private.operation_scope(actor,day,operation,kind,reference,expires_at)
 SELECT a.actor,a.day,'save',r.kind,r.reference,clock_timestamp()+interval '1 day'
 FROM (VALUES ('00000000-0000-4000-8000-000000000011'::uuid,'2026-12-01'::date),('00000000-0000-4000-8000-000000000012'::uuid,'2026-12-02'::date)) a(actor,day)
 CROSS JOIN (VALUES ('program','p4'),('program','p5'),('program','p6'),('program','p7'),('demand','d1'),('demand','d3'),('resource','r1'),('resource','r5')) r(kind,reference)
 ON CONFLICT(actor,day,operation,kind,reference) DO UPDATE SET revoked_at=NULL,expires_at=EXCLUDED.expires_at;
SQL
docker exec -i -e PGAPPNAME=f54_cross_holder "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1 >"$RUNNER_TEMP/f54-cross-holder.log" 2>&1 <<'SQL' &
SET SESSION AUTHORIZATION f51_fixture_alice;
BEGIN;
SELECT f51_api.save_batch('00000000-0000-4000-8000-000000000201','2026-12-01','[{"id":"p4","demand":"d1","resource":"r1","source":"v1","expected":0,"quantity":0,"assignments":[]},{"id":"p5","demand":"d3","resource":"r5","source":"v3","expected":0,"quantity":0,"assignments":[]}]');
SELECT pg_sleep(8);
COMMIT;
SQL
holder=$!
for i in $(seq 1 60); do
 state=$("${pg[@]}" -Atc "SELECT count(*) FROM pg_stat_activity WHERE application_name='f54_cross_holder' AND wait_event='PgSleep'")
 [ "$state" = 1 ] && break
 [ "$i" -lt 60 ] || { echo F54_HOLDER_TIMEOUT; exit 1; }
 sleep .1
done
docker exec -i -e PGAPPNAME=f54_cross_waiter "$F51_CONTAINER" psql -X -U postgres -d f2_ledger_f31_qa52 -p 58491 -v ON_ERROR_STOP=1 >"$RUNNER_TEMP/f54-cross-waiter.log" 2>&1 <<'SQL' &
SET SESSION AUTHORIZATION f51_fixture_bob;
SELECT f51_api.save_batch('00000000-0000-4000-8000-000000000202','2026-12-02','[{"id":"p6","demand":"d1","resource":"r5","source":"v1","expected":0,"quantity":0,"assignments":[]},{"id":"p7","demand":"d3","resource":"r1","source":"v3","expected":0,"quantity":0,"assignments":[]}]');
SQL
waiter=$!
for i in $(seq 1 50); do
 state=$("${pg[@]}" -Atc "SELECT count(*) FROM pg_stat_activity w JOIN pg_stat_activity h ON h.pid=ANY(pg_blocking_pids(w.pid)) WHERE w.application_name='f54_cross_waiter' AND h.application_name='f54_cross_holder'")
 [ "$state" = 1 ] && break
 [ "$i" -lt 50 ] || { echo F54_CROSS_WAIT_NOT_OBSERVED; exit 1; }
 sleep .1
done
wait "$holder"
wait "$waiter"
"${pg[@]}" -Atc "SELECT CASE WHEN (SELECT count(*) FROM f31_ledger.program WHERE id IN ('p4','p5','p6','p7'))=4 AND (SELECT allocated FROM f31_ledger.resource_ledger WHERE resource_id='r1')=25 AND (SELECT allocated FROM f31_ledger.resource_ledger WHERE resource_id='r5')=0 THEN 'F54_CROSS_DAY_PASS' ELSE 'F54_CROSS_DAY_FAIL' END" | grep -qx F54_CROSS_DAY_PASS
echo F54_CROSS_DAY_PASS