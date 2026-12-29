// Reuse the DES-02A.4 stock-race fixture; replace only its terminal action with ordinary binding.
import {readFileSync} from 'node:fs';import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
if(process.env.PGHOST!=='127.0.0.1'||!process.env.PGDATABASE?.includes('synthetic')||process.env.PES_ALLOW_DESTRUCTIVE_SYNTHETIC_TEST!=='1'||!process.env.PES_PSQL)throw Error('synthetic database guard');
let src=readFileSync('tests/f56a1/f2_des_synthetic_stock_race.mjs','utf8');
const a=src.indexOf('insert into f2_eval_private.des_synthetic_ordinary_sources values');const b=src.indexOf(';`;',a);assert.ok(a>0&&b>a);src=src.slice(0,a)+src.slice(b+1);
const cut=src.indexOf('const exit=(actor,truck)=>');assert.ok(cut>0);src=src.slice(0,cut)+String.raw`
const bind=(actor)=>`+'`'+String.raw`set statement_timeout='8s';set session authorization authenticator;set role authenticated;begin;select public.t_claims(\${actor});select public.f2_eval_bind_synthetic_source('2026-12-01','base\${actor}','e3000000-0000-4000-8000-00000000000\${actor}');commit;`+'`'+String.raw`;
const both=await Promise.all([run(bind(1)),run(bind(2))]);assert.equal(both.filter(x=>x.code===0).length,1,JSON.stringify(both));assert.ok(both.find(x=>x.code!==0)?.err.includes('DES_ORDINARY_UNAVAILABLE'),JSON.stringify(both));r=await run("select reserved_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000001';select count(*) from f2_eval_private.des_synthetic_ordinary_sources where status='reserved'");assert.equal(r.code,0,r.err);assert.equal(r.out.trim().replaceAll('\r',''),'6\n1');console.log('DES_ORDINARY_BIND_RACE_PASS');`;
src=src.replaceAll('\\${actor}','${actor}');
const result=await new Promise((resolve,reject)=>{const p=spawn(process.execPath,['--input-type=module'],{env:process.env});let out='',err='';const t=setTimeout(()=>{p.kill();reject(Error('race timeout'))},25000);p.stdout.on('data',x=>out+=x);p.stderr.on('data',x=>err+=x);p.on('error',reject);p.on('close',code=>{clearTimeout(t);resolve({code,out,err})});p.stdin.end(src)});
assert.equal(result.code,0,result.err);console.log(result.out.trim());
