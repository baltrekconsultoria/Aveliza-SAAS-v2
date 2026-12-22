// Run only after installing PES-02, PES-02C and empty MAE candidates in a local synthetic database.
import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
if(process.env.PGHOST!=='127.0.0.1'||!process.env.PGDATABASE?.includes('synthetic')||process.env.PES_ALLOW_DESTRUCTIVE_SYNTHETIC_TEST!=='1')throw Error('synthetic database guard');
const psql=process.env.PES_PSQL;if(!psql)throw Error('PES_PSQL required');
const run=file=>new Promise((resolve,reject)=>{const p=spawn(psql,['-X','-q','-v','ON_ERROR_STOP=1','-f',file],{env:process.env});let out='',err='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d);p.on('error',reject);p.on('close',code=>resolve({code,out,err}));});
const site='supabase/candidates/20261221100000_f2_site_capture_lock.rollback.sql';
const capture='supabase/candidates/20261219100000_f2_evaluation_confirmed_capture.rollback.sql';
const master='supabase/candidates/20261221110000_f2_independent_masters.rollback.sql';
let r=await run(site);assert.notEqual(r.code,0);assert.match(r.err,/F2_SITE_MASTER_DEPENDENCY/);
r=await run(capture);assert.notEqual(r.code,0);assert.match(r.err,/F2_CAPTURE_DEPENDENCY/);
for(const file of [master,site,capture]){r=await run(file);assert.equal(r.code,0,r.err)}
console.log('F2_CANDIDATE_ROLLBACK_ORDER_PASS');
