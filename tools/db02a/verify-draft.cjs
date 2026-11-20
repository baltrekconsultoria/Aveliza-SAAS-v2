'use strict';
// DB-02-A: static lint only. Never connects to any database.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const ddl=fs.readFileSync(path.resolve(__dirname,'../../docs/db02a/T2_SCHEMA_DRAFT_DO_NOT_APPLY.sql'),'utf8');
const tables=['loads','locations','operation_requests','movements','movement_lines',
  'load_events','weighing_evidence','control_checks','empty_certifications',
  'departure_approvals','audit_events'];
const found=[...ddl.matchAll(/^CREATE TABLE t2\.([a-z_]+) \(/gm)].map(x=>x[1]);
assert.deepEqual(found,tables,'Unexpected T2 table order or missing table');
assert.match(ddl,/^BEGIN;\s*DO \$db02a_no_execute\$[\s\S]*RAISE EXCEPTION[\s\S]*\$db02a_no_execute\$;/m,'Fail-closed guard missing');
assert.match(ddl,/\nROLLBACK;\s*$/,'Rollback missing');
for(const name of tables){
  assert.match(ddl,new RegExp('^ALTER TABLE t2\\.'+name+' ENABLE ROW LEVEL SECURITY;$','m'),'RLS missing for '+name);
  assert.match(ddl,new RegExp('^ALTER TABLE t2\\.'+name+' FORCE ROW LEVEL SECURITY;$','m'),'FORCE RLS missing for '+name);
}
assert.equal((ddl.match(/^CREATE TABLE /gm)||[]).length,tables.length);
assert.doesNotMatch(ddl,/^GRANT\s+/im,'GRANT forbidden in design');
assert.doesNotMatch(ddl,/^CREATE\s+POLICY/im,'Policies forbidden in design');
assert.doesNotMatch(ddl,/^CREATE\s+(OR REPLACE\s+)?FUNCTION/im,'Functions forbidden in design');
assert.doesNotMatch(ddl,/^INSERT\s+INTO/im,'Seed data forbidden in design');
assert.match(ddl,/^REVOKE ALL ON SCHEMA t2 FROM PUBLIC, anon, authenticated;$/m);
assert.match(ddl,/^REVOKE ALL ON ALL TABLES IN SCHEMA t2 FROM PUBLIC, anon, authenticated;$/m);
assert.match(ddl,/t2_locations_target_ck/);
assert.match(ddl,/t2_movements_distinct_endpoints_ck/);
assert.match(ddl,/t2_movement_lines_quantity_ck/);
assert.match(ddl,/t2_control_target_ck/);
assert.doesNotMatch(ddl,/^CREATE TABLE public\./m,'Existing T1 table must not change');
console.log('DB02A static PASS: '+tables.length+' tables, RLS+FORCE+REVOKE, guard, no grants/policies/functions.');
