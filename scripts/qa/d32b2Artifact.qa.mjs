import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';

const suffix=process.env.D32B2_TEST_SUFFIX??'test';assert.match(suffix,/^test(?:-[a-z0-9-]+)?$/);
const active=await readFile('netlify.toml','utf8');assert.match(active,/ignore\s*=\s*"exit 0"/);assert.match(active,/connect-src 'none'/);
for(const [profile,origin] of [['synthetic','http://127.0.0.1:54321'],['connected','https://synthetic.example.invalid']]) {
  const dir=join('dist',`d32b2-${profile}-${suffix}`),site=join(dir,'site');
  const headers=await readFile(join(site,'_headers'),'utf8'),cfg=await readFile(join(dir,'netlify.toml'),'utf8');
  const redirects=await readFile(join(site,'_redirects'),'utf8');
  assert.match(cfg,/ignore = "exit 0"/);assert.match(cfg,/edge_functions = "netlify\/edge-functions"/);
  assert.doesNotMatch(cfg,/\[\[headers\]\]|\[\[redirects\]\]/);assert.doesNotMatch(headers,/unsafe-inline|unsafe-eval/);
  assert.ok(redirects.split('\n').every(x=>!x.trim()||x.trim().startsWith('#')),'CATCH_ALL_DENIED');
  for(const p of ['/','/index.html','/net09/','/net09/index.html','/net09/t1-read-local.html']) {
    const blocks=headers.split(/\n\s*\n/).filter(x=>x.startsWith(p+'\n'));assert.equal(blocks.length,1,`HEADER_COUNT_${p}`);
    const expected=p.startsWith('/net09/')?`connect-src ${origin}`:"connect-src 'none'";assert.ok(blocks[0].includes(expected),'CSP_ORIGIN');
  }
  const global=headers.split(/\n\s*\n/)[0];assert.doesNotMatch(global,/Content-Security-Policy/,'GLOBAL_CSP_OVERLAP');assert.match(global,/Cache-Control: no-store/);
  assert.equal(await readFile(join(site,'net09/index.html'),'utf8'),await readFile(join(site,'net09/t1-read-local.html'),'utf8'));
  assert.equal((await readdir(join(dir,'netlify/functions'))).length,0);assert.equal((await readdir(join(dir,'netlify/edge-functions'))).length,0);
  assert.equal(JSON.parse(await readFile(join(dir,'build-profile.json'),'utf8')).syntheticOnly,true);
  assert.ok((await readFile(join(site,'404.html'),'utf8')).includes('No encontrado'));
  const walk=async dir=>{const out=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);assert.ok(!e.isSymbolicLink());if(e.isDirectory())out.push(...await walk(p));else out.push(p.replaceAll('\\','/'));}return out};
  const files=await walk(site);assert.ok(!files.some(p=>/(^|\/)(?:\.env[^/]*|sw\.js|service-worker\.js|manifest\.webmanifest)$|\/(?:functions|edge-functions)\//i.test(p)));
  const body=(await Promise.all(files.filter(p=>/\.(?:html|js|css|json)$/.test(p)).map(p=>readFile(p,'utf8')))).join('\n');
  if(/sb_secret_[A-Za-z0-9_-]{16,}|eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/.test(body))throw Error('SECRET_PATTERN');
}
const base={...process.env,VITE_AUTH_MODE:'supabase',VITE_QA_MODE:'false',VITE_ENABLE_T1_PURCHASE_READ:'true',VITE_ENABLE_NET09_MINIMAL_READ:'true',VITE_ENABLE_T2_PRODUCTIVE_RPC:'false',VITE_ENABLE_WAREHOUSE_T2_PREVIEW:'false',D32B2_PROFILE:'connected',D32B2_ARTIFACT_NAME:'d32b2-connected-negative',VITE_SUPABASE_URL:'https://synthetic.example.invalid',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_synthetic_only',D32B2_APPROVED_ORIGIN:'https://other.example.invalid'};
const bad=spawnSync(process.execPath,['scripts/qa/d32b2PrepareArtifact.mjs'],{env:base,encoding:'utf8'});assert.notEqual(bad.status,0);assert.match(bad.stderr,/APPROVED_ORIGIN_MISMATCH/);
const secret=spawnSync(process.execPath,['scripts/qa/d32b2PrepareArtifact.mjs'],{env:{...base,D32B2_APPROVED_ORIGIN:base.VITE_SUPABASE_URL,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_secret_not_permitted'},encoding:'utf8'});assert.notEqual(secret.status,0);assert.match(secret.stderr,/PUBLISHABLE_KEY_REQUIRED/);
const flags=spawnSync(process.execPath,['scripts/qa/d32b2PrepareArtifact.mjs'],{env:{...base,D32B2_APPROVED_ORIGIN:base.VITE_SUPABASE_URL,VITE_ENABLE_T2_PRODUCTIVE_RPC:'true'},encoding:'utf8'});assert.notEqual(flags.status,0);assert.match(flags.stderr,/UNSAFE_FLAG_VITE_ENABLE_T2_PRODUCTIVE_RPC/);
console.log('D32B2_ARTIFACT_STRUCTURE_NEGATIVE_PASS');
