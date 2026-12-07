import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
if(process.env.F45B_CONFIRM!=='127.0.0.1:58644-disposable') throw Error('disposable confirmation required');
const psql=process.env.F45B_PSQL;if(!psql)throw Error('psql required');
const args=['-X','-q','-A','-t','-h','127.0.0.1','-p','58644','-U','f45bqa','-d','f45b_test','-v','ON_ERROR_STOP=1'];
function run(sql,vars={}){return spawnSync(psql,[...args,...Object.entries(vars).flatMap(([k,v])=>['-v',`${k}=${v}`])],{input:sql,encoding:'utf8',timeout:10000});}
const file=n=>readFileSync(new URL(n,import.meta.url),'utf8');
assert.equal(run(file('./net09-fixture.sql')).status,0);
const actor='00000000-0000-4000-8000-000000000001';
const a={route_id:'00000000-0000-4000-8000-000000000101',purchase_order_id:'00000000-0000-4000-8000-000000000201',action:'renew',expected_expires_at:'2026-12-01T00:00:00Z'};
const b={route_id:'00000000-0000-4000-8000-000000000102',purchase_order_id:'00000000-0000-4000-8000-000000000202',action:'create'};
const expiry=new Date(Date.now()+3600000).toISOString();
const vars={actor_id:actor,expires_at:expiry,pairs_json:JSON.stringify([a,b])};
const sql=file('./NET09_RENOVACION_BORRADOR.sql');
let r=run(sql.replace('ROLLBACK;',"SELECT 'APPLIED='||count(*) FROM f45b_before; ROLLBACK;"),vars);
assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/APPLIED=2/);
assert.equal(run("SELECT count(*) FROM net09_t1_private.route_grants").stdout.trim(),'1');
const before=[{actor,route_id:a.route_id,purchase_id:a.purchase_order_id,action:'renew',prior_expiry:a.expected_expires_at,new_expiry:expiry},{actor,route_id:b.route_id,purchase_id:b.purchase_order_id,action:'create',prior_expiry:null,new_expiry:expiry}];
const reverse=file('./NET09_REVERSION_BORRADOR.sql');
const chained=sql.replace('ROLLBACK;','')+'\n'+reverse.replace('BEGIN;','').replace('ROLLBACK;',"SELECT 'RESTORED='||count(*) FROM net09_t1_private.route_grants WHERE (route_id='00000000-0000-4000-8000-000000000101' AND expires_at='2026-12-01 00:00+00' AND revoked_at IS NULL) OR (route_id='00000000-0000-4000-8000-000000000102' AND revoked_at IS NOT NULL); ROLLBACK;");
r=run(chained,{...vars,before_json:JSON.stringify(before)});assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/RESTORED=2/);
const changed=before.map((x,i)=>i?x:{...x,new_expiry:'2026-01-01T00:00:00Z'});
r=run(chained,{...vars,before_json:JSON.stringify(changed)});assert.notEqual(r.status,0,'reversion accepted altered version');
for(const pairs of [[{...a,expected_expires_at:'2026-01-01T00:00:00Z'}],[{...b,purchase_order_id:a.purchase_order_id}],[a,a],[{...b,route_id:'00000000-0000-4000-8000-000000000103',purchase_order_id:'00000000-0000-4000-8000-000000000203'}]]){
 r=run(sql,{...vars,pairs_json:JSON.stringify(pairs)});assert.notEqual(r.status,0,'invalid pair accepted');
}
for(const changes of [{actor_id:'00000000-0000-4000-8000-000000000099'},{expires_at:'2020-01-01T00:00:00Z'},{expires_at:new Date(Date.now()+30*3600000).toISOString()}]){
 r=run(sql,{...vars,...changes});assert.notEqual(r.status,0,'invalid identity or expiry accepted');
}
assert.equal(run("UPDATE net09_t1_private.route_grants SET revoked_at=now()").status,0);
r=run(sql,{...vars,pairs_json:JSON.stringify([a])});assert.notEqual(r.status,0,'revoked grant accepted');
console.log('F45B_NET09_FIXTURE_PASS renewal creation reversion rollback and denials');
