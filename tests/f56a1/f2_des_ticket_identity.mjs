// Execute only in the established synthetic PostgreSQL fixture.
import assert from 'node:assert/strict';import {spawn} from 'node:child_process';
if(process.env.PGHOST!=='127.0.0.1'||!process.env.PGDATABASE?.includes('synthetic')||process.env.PES_ALLOW_DESTRUCTIVE_SYNTHETIC_TEST!=='1'||!process.env.PES_PSQL)throw Error('synthetic database guard');
const run=sql=>new Promise((resolve,reject)=>{const p=spawn(process.env.PES_PSQL,['-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-c',sql],{env:process.env});let out='',err='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d);p.on('error',reject);p.on('close',code=>resolve({code,out:out.trim(),err}));});
const site='5a000000-0000-4000-8000-000000000001', call=(source,id)=>`set role f2_eval_executor; select f2_eval_private.des_allocate_ticket('${site}','M1','${source}','${id}')::text`;
let r=await run(`set role f2_eval_executor; insert into f2_eval_private.des_ticket_modules values('${site}','QA','M1',true)`);assert.equal(r.code,0,r.err);
const req=n=>`cd000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const same=await Promise.all(Array.from({length:8},()=>run(call('same',req(1)))));for(const x of same)assert.equal(x.code,0,x.err);assert.equal(new Set(same.map(x=>JSON.parse(x.out).identifier)).size,1);assert.equal(same.map(x=>JSON.parse(x.out)).filter(x=>!x.replayed).length,1);
const sameSource=await Promise.all(Array.from({length:5},(_,i)=>run(call('same-source',req(50+i)))));for(const x of sameSource)assert.equal(x.code,0,x.err);assert.equal(new Set(sameSource.map(x=>JSON.parse(x.out).identifier)).size,1);
const parallel=await Promise.all(Array.from({length:12},(_,i)=>run(call('source-'+i,req(i+2)))));for(const x of parallel)assert.equal(x.code,0,x.err);assert.equal(new Set(parallel.map(x=>JSON.parse(x.out).identifier)).size,12);
r=await run(call('same',req(33)));assert.equal(r.code,0,r.err);assert.equal(JSON.parse(r.out).identifier,JSON.parse(same[0].out).identifier);
r=await run(call('different',req(1)));assert.notEqual(r.code,0);assert.match(r.err,/DES_TICKET_REQUEST_CONFLICT/);
r=await run(`set role f2_eval_executor; select f2_eval_private.des_allocate_ticket('${site}','M2','other','${req(34)}')`);assert.notEqual(r.code,0);assert.match(r.err,/DES_TICKET_MODULE_UNAVAILABLE/);
r=await run('set role f2_eval_executor; select count(*),count(distinct identifier),min(number),max(number) from f2_eval_private.des_tickets');assert.equal(r.out,'14|14|1|14');
console.log('DES_TICKET_IDENTITY_PASS: 8 same-request and 5 same-source concurrent, 12 distinct concurrent, retry/conflict and missing module');
