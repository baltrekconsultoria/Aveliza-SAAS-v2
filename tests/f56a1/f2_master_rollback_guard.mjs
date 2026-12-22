// Requires the existing local synthetic fixture with all candidates and a saved T2 capture.
import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
if(process.env.PGHOST!=='127.0.0.1'||!process.env.PGDATABASE?.includes('synthetic')||process.env.PES_ALLOW_DESTRUCTIVE_SYNTHETIC_TEST!=='1')throw Error('synthetic database guard');
const psql=process.env.PES_PSQL;if(!psql)throw Error('PES_PSQL required');
const run=args=>new Promise((resolve,reject)=>{const p=spawn(psql,['-X','-q','-v','ON_ERROR_STOP=1',...args],{env:process.env});let out='',err='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d);p.on('error',reject);p.on('close',code=>resolve({code,out,err}));});
const file='supabase/candidates/20261221110000_f2_independent_masters.rollback.sql';
let r=await run(['-f',file]);assert.notEqual(r.code,0);assert.match(r.err,/F2_MASTER_DATA_PRESENT/);
r=await run(['-t','-A','-c','select count(*) from public.f2_vehicles']);assert.equal(r.code,0);assert.ok(Number(r.out.trim())>0,'failed rollback preserved master data');
r=await run(['-c','truncate f2_eval_private.session_current,f2_eval_private.session_history,public.f2_driver_vehicle_assignments,public.f2_driver_sites,public.f2_vehicle_sites,public.f2_drivers,public.f2_vehicles']);assert.equal(r.code,0,r.err);
r=await run(['-f',file]);assert.notEqual(r.code,0);assert.match(r.err,/F2_MASTER_REFERENCED/);
r=await run(['-t','-A','-c','select count(*) from f2_eval_private.receipts']);assert.equal(r.code,0);assert.ok(Number(r.out.trim())>0,'failed rollback preserved receipts');
r=await run(['-c','truncate f2_eval_private.receipts']);assert.equal(r.code,0,r.err);
r=await run(['-f',file]);assert.equal(r.code,0,r.err);
r=await run(['-t','-A','-c',"select public.f2_eval_vehicle_active('f1000000-0000-4000-8000-000000000001')"]);assert.equal(r.out.trim(),'t');
console.log('F2_MASTER_ROLLBACK_GUARDS_PASS: data and receipts preserved, T1 lookup restored');
