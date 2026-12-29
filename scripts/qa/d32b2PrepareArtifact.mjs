// Prepares an isolated manual-draft context locally; never calls Netlify.
import assert from 'node:assert/strict';
import {cp,mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const profile=process.env.D32B2_PROFILE;
assert.ok(profile==='synthetic'||profile==='connected','INVALID_PROFILE');
const name=process.env.D32B2_ARTIFACT_NAME??`d32b2-${profile}`;
assert.match(name,new RegExp(`^d32b2-${profile}(?:-[a-z0-9-]+)?$`),'INVALID_ARTIFACT_NAME');
const raw=process.env.VITE_SUPABASE_URL??'';const key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY??'';
for(const [name,value] of Object.entries({VITE_AUTH_MODE:'supabase',VITE_QA_MODE:'false',VITE_ENABLE_T1_PURCHASE_READ:'true',VITE_ENABLE_NET09_MINIMAL_READ:'true',VITE_ENABLE_T2_PRODUCTIVE_RPC:'false',VITE_ENABLE_WAREHOUSE_T2_PREVIEW:'false'}))if(process.env[name]!==value)throw Error(`UNSAFE_FLAG_${name}`);
if(!/^https?:\/\/[A-Za-z0-9.:-]+$/.test(raw))throw Error('ORIGIN_INVALID');
const origin=new URL(raw);assert.equal(raw,origin.origin,'ORIGIN_MUST_BE_EXACT');
assert.equal(origin.username+origin.password+origin.search+origin.hash,'','ORIGIN_COMPONENTS_DENIED');
if(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error('PUBLISHABLE_KEY_REQUIRED');
if(profile==='synthetic') {
  assert.equal(raw,'http://127.0.0.1:54321','SYNTHETIC_ORIGIN_REQUIRED');
  if(key!=='sb_publishable_synthetic_only')throw Error('SYNTHETIC_KEY_REQUIRED');
} else {
  assert.equal(origin.protocol,'https:','CONNECTED_HTTPS_REQUIRED');
  if(process.env.D32B2_APPROVED_ORIGIN!==raw)throw Error('APPROVED_ORIGIN_MISMATCH');
  const source=await readFile('src/t1ReadLocal/main.tsx','utf8');
  const exact=source.match(/===\s*'(https:\/\/[^']+)'/)?.[1];assert.ok(exact,'SOURCE_ORIGIN_GUARD_MISSING');
  const dryRun=origin.hostname.endsWith('.invalid')&&key==='sb_publishable_synthetic_only';
  assert.ok(raw===exact||dryRun,'SOURCE_ORIGIN_MISMATCH');
  assert.ok(!origin.hostname.endsWith('.invalid')||dryRun,'INVALID_DRY_RUN');
}
const net08='dist-qa-standalone';
const net09=profile==='synthetic'?'dist/net09-d32b1-synthetic':'dist/net09-integrated';
const out=join('dist',name), site=join(out,'site');
const list=async dir=>{const out=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);assert.ok(!e.isSymbolicLink(),'SYMLINK_DENIED');if(e.isDirectory())out.push(...await list(p));else if(e.isFile())out.push(p);else throw Error('SPECIAL_FILE_DENIED');}return out};
const a=await list(net08),b=await list(net09);
for(const p of [...a,...b])assert.doesNotMatch(p.replaceAll('\\','/'),/(^|\/)(?:\.env[^/]*|_headers|_redirects|netlify\.toml|sw\.js|service-worker\.js|manifest(?:\.webmanifest|\.json))$/i,'UNEXPECTED_SOURCE_FILE');
const body=(await Promise.all(b.filter(p=>p.endsWith('.js')).map(p=>readFile(p,'utf8')))).join('\n');
const allText=(await Promise.all([...a,...b].filter(p=>/\.(?:js|css|html|json)$/.test(p)).map(p=>readFile(p,'utf8')))).join('\n');
assert.ok(body.includes(raw)&&body.includes(key),'BUNDLE_ENV_MISMATCH');
assert.ok(body.includes('MOCK_AUTH_DISABLED'),'BUNDLE_MOCK_BARRIER_MISSING');
for(const rpc of ['t1_ro_routes_by_date_v1','t1_ro_route_detail_v1'])assert.ok(body.includes(rpc),'RPC_MISSING');
if(/sb_secret_[A-Za-z0-9_-]{16,}|eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/.test(allText))throw Error('SECRET_PATTERN');
assert.ok(a.some(p=>p.endsWith('index.html'))&&!a.some(p=>p.replaceAll('\\','/').includes('/net09/')),'NET08_ENTRY_OR_COLLISION');
const html=await readFile(join(net09,'t1-read-local.html'),'utf8');assert.match(html,/["']\/net09\/assets\//,'NET09_BASE');
await mkdir(out,{recursive:true});assert.equal((await readdir(out)).length,0,'ARTIFACT_TARGET_NOT_EMPTY');
await mkdir(site);await cp(net08,site,{recursive:true,errorOnExist:true});await cp(net09,join(site,'net09'),{recursive:true,errorOnExist:true});
await writeFile(join(site,'net09/index.html'),html,{flag:'wx'});
const common="  X-Robots-Tag: noindex, nofollow\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer\n  Cache-Control: no-store\n";
const prefix="default-src 'self'; script-src 'self'; style-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'";
const block=(path,csp)=>`${path}\n  Content-Security-Policy: ${csp}\n`;
const headers=`/*\n${common}\n`+['/','/index.html'].map(p=>block(p,`${prefix}; connect-src 'none'`)).join('\n')+'\n'+['/net09/','/net09/index.html','/net09/t1-read-local.html'].map(p=>block(p,`${prefix}; connect-src ${origin.origin}`)).join('\n');
assert.doesNotMatch(headers,/unsafe-inline|unsafe-eval/);
await writeFile(join(site,'_headers'),headers,{flag:'wx'});
await writeFile(join(site,'_redirects'),'# No SPA catch-all; unknown paths must remain 404.\n',{flag:'wx'});
await writeFile(join(site,'404.html'),'<!doctype html><html lang="es"><meta charset="utf-8"><title>No encontrado</title><p>Recurso no encontrado.</p></html>\n',{flag:'wx'});
await writeFile(join(out,'build-profile.json'),JSON.stringify({profile,syntheticOnly:profile==='synthetic'||origin.hostname.endsWith('.invalid')})+'\n',{flag:'wx'});
await mkdir(join(out,'netlify/functions'),{recursive:true});await mkdir(join(out,'netlify/edge-functions'),{recursive:true});
await writeFile(join(out,'netlify.toml'),'[build]\n  publish = "site"\n  edge_functions = "netlify/edge-functions"\n  ignore = "exit 0"\n\n[functions]\n  directory = "netlify/functions"\n',{flag:'wx'});
assert.equal((await readdir(join(out,'netlify/functions'))).length,0);assert.equal((await readdir(join(out,'netlify/edge-functions'))).length,0);
console.log(`D32B2_ARTIFACT_${profile.toUpperCase()}_PREPARED_LOCAL_ONLY`);
