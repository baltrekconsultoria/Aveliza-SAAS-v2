'use strict';
// Static DB-02-E decision regression; does not connect to Supabase or any cloud service.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const f=path.join(root,'tools/db02d/readiness-gates.json');
const gates=JSON.parse(fs.readFileSync(f,'utf8'));
const note=fs.readFileSync(path.join(root,'docs/db02e/DB02E_CLIENT_ANSWERS_20261120.md'),'utf8');
assert.equal(gates.decision,'NO_GO_FOR_STAGING_CREATION_OR_MIGRATION_WITHOUT_EXPLICIT_APPROVAL');
assert.equal(gates.staging_created,false);
assert.equal(gates.production_ddl_applied,false);
assert.equal(gates.production_migrations_applied,false);
assert.deepEqual(gates.existing_app_roles,['administrator','buyer','t1_programmer','driver','qa_viewer']);
assert.match(note,/jabas y cantidades/i);
assert.match(note,/condici[oó]n\/procedencia|condici[oó]n y procedencia/i);
assert.match(note,/Auxiliar o Chofer/);
assert.match(note,/Administrador existente/);
for(const id of ['P01','P02','P06']){
 const g=gates.gates.find(x=>x.id===id);
 assert.ok(g, id+' missing');
 assert.equal(g.status,'open',id+' must remain open until complete contract');
 assert.equal(g.partial_evidence,'docs/db02e/DB02E_CLIENT_ANSWERS_20261120.md');
 assert.ok(Array.isArray(g.confirmed_subdecisions)&&g.confirmed_subdecisions.length>=2,id+' missing decisions');
 assert.ok(Array.isArray(g.open_points)&&g.open_points.length>=2,id+' missing open items');
}
assert.ok(Object.values(gates.approvals).every(x=>x===null),'No assumed approvals');
console.log('DB02E PASS: source decisions captured, partial gates OPEN, staging and production NO-GO.');
