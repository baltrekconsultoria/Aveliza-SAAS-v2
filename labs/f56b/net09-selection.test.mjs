import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {selectionSql,parseSelection} from './net09-selection.mjs';
const pairs=Array.from({length:7},(_,i)=>({route_id:'15000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),purchase_order_id:'13000000-0000-4000-8000-000000000001',action:'renew',expected_expires_at:'2026-12-02T23:00:00Z'}));
const fingerprint=createHash('md5').update(pairs.map(x=>x.route_id+':'+x.purchase_order_id).sort().join(',')).digest('hex');
test('readonly query uses one statement and validates actor',()=>{
 const q=selectionSql('00000000-0000-4000-8000-000000000001');
 assert.doesNotMatch(q,/^BEGIN|^COMMIT|^SET LOCAL/m);assert.ok(q.includes('2026-12-01'));assert.throws(()=>selectionSql("not-a-uuid"));
});
test('parse only an exact seven-pair unrevoked synthetic response',()=>{
 const x={count:7,eligible:7,fingerprint,pairs};
 assert.equal(parseSelection(JSON.stringify({rows:[{jsonb_build_object:x}]}),fingerprint).pairs.length,7);
 assert.throws(()=>parseSelection(JSON.stringify({rows:[{jsonb_build_object:x}]})));
 for(const mutate of [v=>v.eligible=6,v=>v.pairs[0].action='create',v=>v.pairs.pop(),v=>v.pairs[0].expected_expires_at='2026-12-03T23:00:00Z']){const v=structuredClone(x);mutate(v);assert.throws(()=>parseSelection(JSON.stringify({rows:[{jsonb_build_object:v}]}),fingerprint))}
});