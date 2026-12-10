import {test} from 'node:test';import assert from 'node:assert/strict';import {buildManifest} from './manifest-builder.mjs';
const base=()=>({from:'2026-11-01',through:'2026-12-07',approval:{everyExportedRowAuthorized:true},coverage:{complete:true,source:'TBR_CLIENTES'},rows:[{id:'2',day:'2026-11-01'},{id:'10',day:'2026-12-07'},{id:'8',day:'2026-12-01'}],existing:[{id:'10',day:'2026-12-07',revoked:false,expires:'2026-12-06T00:00:00Z'},{id:'8',day:'2026-12-01',revoked:true,expires:'2026-12-06T00:00:00Z'}]});
test('constructs batch while preserving revoked grants',()=>{const out=buildManifest(base());assert.equal(out.eligible,2);assert.equal(out.withheld_revoked,1);assert.equal(out.manifest[0].action,'create');assert.equal(out.manifest[1].action,'renew');assert.match(out.fingerprint_md5,/^[a-f0-9]{32}$/)});
test('fails closed on unconfirmed scope, partial coverage, bad dates or duplicate headers',()=>{for(const change of [x=>x.approval.everyExportedRowAuthorized=false,x=>x.coverage.complete=false,x=>x.rows[0].day=null,x=>x.rows[0].day='2026-02-30',x=>x.rows[0].day='2026-10-31',x=>x.rows.push({id:'2',day:'2026-12-01'})]){const x=base();change(x);assert.throws(()=>buildManifest(x));}});

test('selected days retain unverified source coverage without broadening scope',()=>{
 const x=base();x.rows=[{id:'8',day:'2026-12-01'}];
 x.existing=[];
 x.coverage={source:'TBR_CLIENTES',complete:false,mode:'selected_days_from_unverified_export',selectionReviewed:true,sourceCoverage:'unverified',selectedDays:['2026-12-01'],sourceSha256:'a'.repeat(64)};
 const out=buildManifest(x);assert.equal(out.eligible,1);assert.equal(out.coverage.sourceCoverage,'unverified');assert.deepEqual(out.coverage.selectedDays,['2026-12-01']);
 for(const mutate of [y=>y.coverage.selectionReviewed=false,y=>y.coverage.complete=true,y=>y.coverage.sourceSha256='bad',y=>y.rows[0].day='2026-12-02']){const y=structuredClone(x);mutate(y);assert.throws(()=>buildManifest(y))}
});