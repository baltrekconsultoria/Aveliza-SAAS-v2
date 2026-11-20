'use strict';
// DB-02-D. Static, read-only gate validation: no DB network or runtime secrets.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const p=path.join(__dirname,'readiness-gates.json');
const m=JSON.parse(fs.readFileSync(p,'utf8'));
const expectedRoles=['administrator','buyer','t1_programmer','driver','qa_viewer'];
const allowed=new Set(['confirmed','verified_isolated','open','partially_documented','draft','backlog_gate_for_weighing']);
const ids=new Set();
assert.equal(m.schema_version,'db02d.readiness.v1');
assert.equal(m.mode,'documentation_only');
assert.equal(m.staging_created,false,'Staging cannot be claimed without its own approved implementation');
assert.equal(m.production_ddl_applied,false);
assert.equal(m.production_migrations_applied,false);
assert.deepEqual(m.existing_app_roles,expectedRoles,'Do not expand existing app roles');
assert.deepEqual(m.allowed_data_sources_in_test,['fabricated']);
assert.equal(m.no_offline_scope,true);
assert.equal(m.decision,'NO_GO_FOR_STAGING_CREATION_OR_MIGRATION_WITHOUT_EXPLICIT_APPROVAL');
assert.ok(Array.isArray(m.gates)&&m.gates.length>=15);
for(const g of m.gates){
  assert.match(g.id,/^[GP]\d{2}$/,'Invalid gate ID');
  assert.ok(!ids.has(g.id),'Duplicate gate '+g.id);
  ids.add(g.id);
  assert.ok(allowed.has(g.status),'Unexpected status '+g.id+':'+g.status);
  assert.ok(['release','staging','migration','real_weighing'].includes(g.blocking_for));
  assert.ok(g.title && typeof g.owner==='string' && g.owner.length>1);
  if(['confirmed','verified_isolated'].includes(g.status)){
    assert.ok(g.evidence && typeof g.evidence==='string','Evidence required for '+g.id);
  }
  if(g.evidence && !/^https:\/\//.test(g.evidence)){
    assert.ok(!g.evidence.includes('..'),'Escaping repository path forbidden '+g.id);
    assert.ok(fs.existsSync(path.join(root,g.evidence)),'Missing evidence '+g.evidence);
  }
}
for(const id of ['G01','G02','G03','G04','G05','P01','P02','P03','P04','P05','P06','P07','P08','P09','P10','P11','P12','P13']){
  assert.ok(ids.has(id),'Required gate missing: '+id);
}
for(const id of ['P01','P02','P04','P06','P07','P08','P10','P11','P13']){
  assert.equal(m.gates.find(g=>g.id===id).status,'open','Cannot silently approve '+id);
}
assert.equal(m.gates.find(g=>g.id==='P12').status,'backlog_gate_for_weighing');
assert.equal(m.gates.find(g=>g.id==='G05').status,'verified_isolated');
assert.ok(Object.keys(m.approvals).length===5);
assert.ok(Object.values(m.approvals).every(v=>v===null),'No unrecorded approval allowed');
for(const file of ['DB02D_CONTRACT_CLOSURE.md','DB02D_STAGING_RUNBOOK.md','DB02D_RELEASE_GATES.md']){
 const txt=fs.readFileSync(path.join(root,'docs/db02d',file),'utf8');
 assert.ok(txt.length>2500,'Incomplete DB02D document '+file);
 assert.match(txt,/NO-GO/,'Must state NO-GO '+file);
}
for(const [file,regex] of [
 ['docs/db02a/T2_SCHEMA_DRAFT_DO_NOT_APPLY.sql',/DO \$db02a_no_execute\$/],
 ['docs/db02b/DB02B_QA_TRANSACTIONS_DO_NOT_APPLY.sql',/DO \$db02b_no_execute\$/],
 ['docs/db02c/DB02C_QA_AUTH_CORRECTIONS_DO_NOT_APPLY.sql',/DO \$db02c_no_execute\$/],
]){
 assert.match(fs.readFileSync(path.join(root,file),'utf8'),regex,'Existing QA guard unexpectedly removed');
}
const critical=m.gates.filter(g=>['open','draft','partially_documented'].includes(g.status)).length;
assert.ok(critical>=10,'Unresolved gates must not be hidden');
console.log('DB02D DOCUMENTATION PASS; release/staging/migration = NO-GO; '+m.gates.length+' gates; '+critical+' unresolved; no new roles, no prod writes, no staging claimed.');
