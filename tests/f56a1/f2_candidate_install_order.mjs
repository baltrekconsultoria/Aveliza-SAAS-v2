// Existing local synthetic T2-11 fixture; candidates must initially be absent.
import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
if(process.env.PGHOST!=='127.0.0.1'||!process.env.PGDATABASE?.includes('synthetic')||process.env.PES_ALLOW_DESTRUCTIVE_SYNTHETIC_TEST!=='1')throw Error('synthetic database guard');
const psql=process.env.PES_PSQL;if(!psql)throw Error('PES_PSQL required');
const run=args=>new Promise((resolve,reject)=>{const p=spawn(psql,['-X','-q','-v','ON_ERROR_STOP=1',...args],{env:process.env});let out='',err='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d);p.on('error',reject);p.on('close',code=>resolve({code,out,err}));});
const capture='supabase/candidates/20261219100000_f2_evaluation_confirmed_capture.sql',site='supabase/candidates/20261221100000_f2_site_capture_lock.sql',master='supabase/candidates/20261221110000_f2_independent_masters.sql';
const sql=async q=>{const r=await run(['-c',q]);assert.equal(r.code,0,r.err)};
const install=async f=>{const r=await run(['-f',f]);assert.equal(r.code,0,r.err)};
const refuse=async(f,reason)=>{const r=await run(['-f',f]);assert.notEqual(r.code,0);assert.match(r.err,reason)};
await refuse(master,/F2_MASTER_PREREQUISITE/);await refuse(site,/F2_SITE_PREREQUISITE/);
await sql('alter table f2_eval_private.session_current disable trigger f2_eval_z_truck_confirmation');
try{await refuse(capture,/F2_CAPTURE_PREREQUISITE/)}finally{await sql('alter table f2_eval_private.session_current enable trigger f2_eval_z_truck_confirmation')}
await install(capture);
await sql('alter table f2_eval_private.session_current disable trigger f2_eval_y_confirmed_capture');
try{await refuse(site,/F2_SITE_PREREQUISITE/)}finally{await sql('alter table f2_eval_private.session_current enable trigger f2_eval_y_confirmed_capture')}
await install(site);
await sql('alter table public.sites disable trigger f2_eval_site_set_barrier');
try{await refuse(master,/F2_MASTER_PREREQUISITE/)}finally{await sql('alter table public.sites enable trigger f2_eval_site_set_barrier')}
await install(master);console.log('F2_CANDIDATE_INSTALL_ORDER_PASS');
