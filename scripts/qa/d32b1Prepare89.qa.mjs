// Prepares SQL files only; never opens a database or invokes the migrator.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, mkdir, readdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const fixtureName=process.env.D32B1_SQL_FIXTURE_NAME??'d32b1-sql-fixture-89';
assert.match(fixtureName,/^d32b1-sql-fixture-89(?:-[a-z0-9-]+)?$/);
const source='supabase/migrations', target=join('dist',fixtureName);
const formal='20261128194132_net09_ro_f3d_candidate.sql';
const names=(await readdir(source)).filter(n=>/^\d{14}_.+\.sql$/.test(n)).sort();
assert.equal(names.length,90);assert.equal(new Set(names.map(n=>n.slice(0,14))).size,90);assert.equal(names.at(-1),formal);
const expected={
  '20261128181532_persist07_sales_order_replica.sql':'bfbd2e9c74a90d271bf871be1144c847bf4fc06c',
  '20261128190329_persist07_worker_control.sql':'ae65c1016af944aa27e76f2a561afe877bb6bf6b',
  [formal]:'10298f4b0f81c6936dc1cae17468f4962b9f423d',
};
for(const [name,sha] of Object.entries(expected)){const raw=await readFile(join(source,name),'utf8');assert.doesNotMatch(raw,/\r(?!\n)/,'BARE_CR');const b=Buffer.from(raw.replaceAll('\r\n','\n'),'utf8');const h=createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');assert.equal(h,sha,`BLOB_${name}`);}
const baseline=names.filter(n=>n!==formal);assert.equal(baseline.length,89);
assert.equal(createHash('md5').update(baseline.map(n=>n.slice(0,14)).join(',')).digest('hex'),'89b720a5218e6a3374cece9edd474168');
const specs={
 '20260824210000_route_destinations_catalog.sql':['destinations',3],
 '20260826130000_route_origins_catalog.sql':['origins',5],
 '20260922204549_purchasing_companies_compatibility.sql':['purchasing_companies',6],
};
await mkdir(target,{recursive:true});assert.equal((await readdir(target)).length,0,'TARGET_NOT_EMPTY');
for(const name of baseline){let text=(await readFile(join(source,name),'utf8')).replaceAll('\r\n','\n');if(specs[name]){const [table,count]=specs[name];let found=0;const re=new RegExp(`^insert into public\\.${table} \\(name\\) values \\('(?:[^']|'')*'\\)`,'gm');text=text.replace(re,()=>`insert into public.${table} (name) values ('NET09 SYNTHETIC ${table} ${++found}')`);assert.equal(found,count,`SEED_DRIFT_${name}`);}await writeFile(join(target,name),text,{flag:'wx'});}
assert.equal((await readdir(target)).length,89);
console.log('D32B1_INVENTORY_90_AND_SYNTHETIC_89_FILES_PASS: no SQL executed');
