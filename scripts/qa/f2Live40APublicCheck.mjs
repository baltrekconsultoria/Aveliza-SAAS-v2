// Execute only after explicit publication authorization and the single deploy.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const origin='https://avelizafase2.vercel.app';
const manifest=JSON.parse(await readFile(resolve('dist/f2-live40a-v2-connected/manifest.json'),'utf8'));
const local=spawnSync(process.execPath,['scripts/qa/f2Live40APreflight.mjs'],{stdio:'inherit'});assert.equal(local.status,0,'Local preflight failed');
const get=async path=>fetch(origin+path,{redirect:'manual',cache:'no-store'});
async function check(path,key,mime){const r=await get(path);assert.equal(r.status,200,`${path}: HTTP`);assert.match(r.headers.get('content-type')??'',mime,`${path}: MIME`);const body=Buffer.from(await r.arrayBuffer());assert.equal(createHash('sha256').update(body).digest('hex'),manifest.siteFiles[key],`${path}: SHA-256`);return r;}
const home=await check('/','index.html',/^text\/html/i);const csp=home.headers.get('content-security-policy')??'';
for(const rule of ["default-src 'self'","script-src 'self'","style-src 'self'","frame-ancestors 'none'"])assert.ok(csp.includes(rule),rule);
assert.doesNotMatch(csp,/unsafe-inline|unsafe-eval/);assert.ok(csp.includes('https://tvwjtuotawpamkgtiote.supabase.co'));
assert.equal(home.headers.get('x-content-type-options'),'nosniff');assert.equal(home.headers.get('x-frame-options'),'DENY');assert.match(home.headers.get('cache-control')??'',/no-store/);
for(const path of Object.keys(manifest.siteFiles).filter(x=>x.startsWith('assets/')))await check('/'+path,path,path.endsWith('.js')?/(javascript|ecmascript)/i:/^text\/css/i);
for(const path of ['/forgot-password','/reset-password']){const r=await get(path);assert.equal(r.status,200,path);assert.match(r.headers.get('content-type')??'',/^text\/html/i);}
for(const path of ['/.env.local','/.vercel/project.json','/.git/config','/assets/LiveApp-BVp5EP1V.js']){const r=await get(path);assert.ok(r.status===403||r.status===404,`${path}: ${r.status}`);}
console.log('F2_LIVE40A_PUBLIC_PASS: exact HTML/assets, MIME, CSP, routes and restricted files; no credentials or commercial requests');
