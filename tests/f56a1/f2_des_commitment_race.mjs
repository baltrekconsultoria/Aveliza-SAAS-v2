// AVZ-INT-04B: a reservation and a new commitment on the same synthetic bucket cannot both pass.
// Existing synthetic fixture after f2_des_differences.sql; psql children are terminated on timeout.
import {spawn} from 'node:child_process';import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
if(process.env.PGHOST!=='127.0.0.1'||!process.env.PGDATABASE?.includes('synthetic')||process.env.PES_ALLOW_DESTRUCTIVE_SYNTHETIC_TEST!=='1'||!process.env.PES_PSQL)throw Error('synthetic database guard');
const run=sql=>new Promise((resolve,reject)=>{const p=spawn(process.env.PES_PSQL,['-X','-q','-A','-t','-v','ON_ERROR_STOP=1'],{env:process.env});let out='',err='';const timer=setTimeout(()=>{p.kill();reject(Error('psql timeout '+out+' '+err));},15000);p.stdout.on('data',x=>out+=x);p.stderr.on('data',x=>err+=x);p.on('error',reject);p.on('close',code=>{clearTimeout(timer);resolve({code,out,err});});p.stdin.end(sql);});
const test=readFileSync('tests/f56a1/f2_des_synthetic_commitments.sql','utf8').replaceAll('\r\n','\n'),marker="set session authorization authenticator;set role authenticated;\nselect public.des_commit_free(6,'NO_COMMITMENT');";
assert.ok(test.includes(marker));let r=await run(test.split(marker)[0]);assert.equal(r.code,0,r.err);
const bucket='b1000000-0000-4000-8000-000000000001',wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const bind=(before,after)=>`set statement_timeout='10s';set session authorization authenticator;set role authenticated;begin;${before}select public.t_claims(2);select public.f2_eval_bind_synthetic_source('2026-12-01','c1','e1000000-0000-4000-8000-000000000001');${after}commit;`;
const commitment=(after='')=>`set statement_timeout='10s';begin;insert into f2_eval_private.des_source_commitments values('${bucket}','other-order','g',4);${after}commit;`;
const state=async()=>(await run(`select reserved_qty||':'||(select coalesce(sum(quantity),0) from f2_eval_private.des_source_commitments) from t2.inventory_buckets where id='${bucket}';`)).out.trim();
const reset=async()=>{const x=await run(`delete from f2_eval_private.des_source_commitments;delete from f2_eval_private.des_synthetic_ordinary_sources;update t2.inventory_buckets set reserved_qty=4 where id='${bucket}';`);assert.equal(x.code,0,x.err);};

// 1 · The reservation has already been checked but not committed when the commitment arrives.
const held=run(bind('set constraints all immediate;','select pg_sleep(2);'));await wait(600);const late=await run(commitment()),first=await held;
assert.equal(first.code,0,first.err);assert.notEqual(late.code,0,'commitment accepted over an uncommitted reservation: '+await state());assert.match(late.err,/DES_SOURCE_COMMITTED/);assert.equal(await state(),'7:0');
// 2 · The commitment has been checked but not committed when the reservation arrives.
await reset();const owner=run(commitment('set constraints all immediate;select pg_sleep(2);'));await wait(600);const second=await run(bind('','')),kept=await owner;
assert.equal(kept.code,0,kept.err);assert.notEqual(second.code,0);assert.match(second.err,/DES_SOURCE_COMMITTED/);assert.equal(await state(),'4:4');
// 3 · Two commitments that only fit one at a time: both inserts hold their key share on the bucket at once.
await reset();const insert=line=>`set statement_timeout='10s';begin;set constraints all immediate;insert into f2_eval_private.des_source_commitments values('${bucket}','other-order','${line}',4);select pg_sleep(2);commit;`;
const early=run(insert('g'));await wait(600);const [one,two]=await Promise.all([early,run(insert('h'))]);
assert.equal([one,two].filter(x=>x.code===0).length,1,'both commitments accepted: '+await state());assert.equal(await state(),'4:4');
console.log('DES_COMMITMENT_RACE_PASS: reservation and commitment are serialized on the source bucket');
