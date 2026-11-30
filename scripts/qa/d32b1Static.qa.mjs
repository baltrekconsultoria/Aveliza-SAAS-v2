import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {join} from 'node:path';
const artifact=process.env.D32B_REVIEW_NAME??'d32b-review-synthetic';
assert.match(artifact,/^d32b-review-synthetic(?:-[a-z0-9-]+)?$/);
const root=join('dist',artifact).replaceAll('\\','/');
const config=await readFile('docs/f2/netlify.d32b1.synthetic.toml','utf8');
const active=await readFile('netlify.toml','utf8');
assert.match(active,/ignore\s*=\s*"exit 0"/);
assert.match(active,/connect-src 'none'/);
assert.doesNotMatch(config,/unsafe-inline|unsafe-eval|\[\[redirects\]\]/);
for(const path of ['/', '/index.html', '/net09/', '/net09/index.html', '/net09/t1-read-local.html']) {
  const parts=config.split('[[headers]]');const block=parts.find(x=>x.includes(`for = "${path}"`));assert.ok(block,`MISSING_HEADER_${path}`);
  assert.match(block,/Cache-Control = "no-store"/);
  assert.match(block,path.startsWith('/net09/')?/connect-src 'self' http:\/\/127\.0\.0\.1:54321/:/connect-src 'none'/);
}
const walk=async dir=>{const out=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);assert.ok(!e.isSymbolicLink(),'SYMLINK');if(e.isDirectory())out.push(...await walk(p));else out.push(p.replaceAll('\\','/'));}return out};
const files=await walk(root);const rel=files.map(p=>p.slice(root.length+1));
assert.ok(rel.includes('index.html')&&rel.includes('net09/index.html')&&rel.includes('net09/t1-read-local.html'));
assert.ok(!rel.some(p=>/(^|\/)(?:\.env[^/]*|_headers|_redirects|service-worker\.js|sw\.js|manifest(?:\.webmanifest|\.json))$/.test(p)));
assert.ok(!rel.some(p=>/(^|\/)(?:functions|edge-functions)\//.test(p)));
const html=await readFile(join(root,'net09/index.html'),'utf8');assert.match(html,/\/net09\/assets\//);
let js='';for(const path of files.filter(p=>p.endsWith('.js')))js+=await readFile(path,'utf8');
assert.doesNotMatch(js,/sb_secret_[A-Za-z0-9_-]{16,}/);
assert.doesNotMatch(js,/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/);
assert.doesNotMatch(js,/tvwjtuotawpamkgtiote\.supabase\.co/);
const modules=await readFile('dist/net09-f5a-modules.txt','utf8');
assert.match(modules,/net09-mock-auth-disabled/);assert.doesNotMatch(modules,/MockAuthAdapter\.[jt]sx?|\/src\/(?:qaDemo|.*fixtures?)\//i);
console.log('D32B1_STATIC_SYNTHETIC_BUNDLE_CONFIG_PASS');
