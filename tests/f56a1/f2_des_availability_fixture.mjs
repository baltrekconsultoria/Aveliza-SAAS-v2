// Install only the exact existing INT04 bucket/arrival/receipt schema in the established synthetic database.
import {spawn} from 'node:child_process';import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
if(process.env.PGHOST!=='127.0.0.1'||!process.env.PGDATABASE?.includes('synthetic')||process.env.PES_ALLOW_DESTRUCTIVE_SYNTHETIC_TEST!=='1'||!process.env.PES_PSQL)throw Error('synthetic database guard');
const run=sql=>new Promise((resolve,reject)=>{const p=spawn(process.env.PES_PSQL,['-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-c',sql],{env:process.env});let out='',err='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d);p.on('error',reject);p.on('close',code=>resolve({code,out,err}));});
const migration=readFileSync('supabase/migrations/20261124181241_t2_int04_a1_schema_only.sql','utf8');
const table=name=>{const start=migration.indexOf('CREATE TABLE t2.'+name+' (');const end=migration.indexOf('\n);',start);assert.ok(start>=0&&end>start,name);return migration.slice(start,end+3)};
let r=await run("select coalesce(to_regnamespace('t2')::text,'ABSENT')");assert.equal(r.code,0,r.err);assert.equal(r.out.trim(),'ABSENT','do not overwrite an existing schema');
r=await run('begin; create schema t2; '+['inventory_buckets','inventory_arrivals','inventory_receipts'].map(table).join('\n')+' commit;');assert.equal(r.code,0,r.err);
console.log('DES_AVAILABILITY_REUSED_T2_SCHEMA_PASS');
