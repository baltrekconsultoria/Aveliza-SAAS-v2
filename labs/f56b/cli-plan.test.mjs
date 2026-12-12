import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {prepareCliBatch} from './cli-plan.mjs';
const md5=s=>createHash('md5').update(s).digest('hex');
const actor='00000000-0000-4000-8000-000000000001', now=Date.UTC(2026,11,12),expiry='2026-12-12T12:00:00Z';
const manifest=()=>{
 const rows=Array.from({length:270},(_,i)=>({header_id:String(1000+i),delivery_date:'2026-12-01',action:'create'}));
 const canonical=rows.map(x=>x.delivery_date+':'+x.header_id).sort().join(',');
 return {eligible:270,withheld_revoked:0,coverage:{sourceCoverage:'unverified',selectedDays:['2026-12-01']},manifest:rows,fingerprint_md5:md5(canonical)};
};
const pairs=()=>{
 const p=Array.from({length:7},(_,i)=>({route_id:'15000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),purchase_order_id:'13000000-0000-4000-8000-000000000001',action:'renew',expected_expires_at:'2026-12-02T23:00:00Z'}));
 return {count:7,eligible:7,pairs:p,fingerprint:md5(p.map(x=>x.route_id+':'+x.purchase_order_id).sort().join(','))};
};
test('P07 plan preserves locked before-image and exact 270 creates',()=>{
 const p=prepareCliBatch({kind:'p07',actor,expiry,approvalReference:'synthetic',approved:manifest(),now});
 assert.equal(p.before.p07.length,270);assert.match(p.grantSql,/F56B_BEFORE_IMAGE_MISMATCH/);assert.match(p.grantSql,/^DO \u0024f56b_outer\u0024 BEGIN/);
 assert.ok(!p.grantSql.includes(":'actor_id'"));assert.match(p.reverseSql,/^DO \u0024f56b_outer\u0024 BEGIN/);
 const m=manifest();m.manifest[0].delivery_date='2026-12-02';assert.throws(()=>prepareCliBatch({kind:'p07',actor,expiry,approvalReference:'synthetic',approved:m,now}));
});
test('NET09 keeps seven renewals with fingerprint and one-day restriction',()=>{
 const v=pairs();const p=prepareCliBatch({kind:'net09',actor,expiry,approvalReference:'synthetic',approved:v,now},v.fingerprint);
 assert.equal(p.before.net09.length,7);assert.match(p.grantSql,/r.route_date <> DATE '2026-12-01'/);assert.match(p.grantSql,/F56B_BEFORE_IMAGE_MISMATCH/);
 assert.throws(()=>prepareCliBatch({kind:'net09',actor,expiry,approvalReference:'synthetic',approved:v,now}));
 v.pairs[0].action='create';assert.throws(()=>prepareCliBatch({kind:'net09',actor,expiry,approvalReference:'synthetic',approved:v,now},v.fingerprint));
});test('transaction transport keeps timeout before work and strips psql meta-commands',()=>{
 for(const kind of ['p07','net09']){
  const data=kind==='p07'?manifest():pairs();
  const p=prepareCliBatch({kind,actor,expiry,approvalReference:'synthetic',approved:data,now,transport:'transaction'},data.fingerprint);
  for(const sql of [p.grantSql,p.reverseSql]){
   assert.match(sql,/\bBEGIN;\s*SET LOCAL statement_timeout\s*=\s*'15s';/);
   assert.match(sql,/COMMIT;\s*$/);assert.doesNotMatch(sql,/^\\(?:set|o|pset)\b/m);
  }
 }
});
