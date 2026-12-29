// Read-only verification of the two isolated artifacts. No staging or deployment.
import {readdir,readFile,lstat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const cwd=process.cwd(),git=spawnSync('git',['-c',`safe.directory=${cwd.replaceAll('\\','/')}`,'rev-parse','HEAD'],{cwd,encoding:'utf8'});
assert.equal(git.status,0);const sha=git.stdout.trim();
for(const [dir,entry] of [['f2-live42a-release-connected','index.html'],['f2-live42a-release-demo','f2-live22-demo.html']]){
 const root=resolve(cwd,'dist',dir),site=join(root,'site'),manifest=JSON.parse(await readFile(join(root,'manifest.json'),'utf8'));
 assert.equal(manifest.commit,sha,'Artifact is not from HEAD');
 const rootEntries=(await readdir(site,{withFileTypes:true}));assert.ok(rootEntries.every(x=>!x.isSymbolicLink()));
 const expected=dir.includes('connected')?['assets',entry,'vercel.json']:['.htaccess','assets',entry];assert.deepEqual(rootEntries.map(x=>x.name).sort(),expected.sort());
 const assets=await readdir(join(site,'assets'),{withFileTypes:true});assert.ok(assets.length&&assets.every(x=>x.isFile()&&/^[A-Za-z0-9_-]+\.(js|css)$/.test(x.name)));
 const files=[entry,...(dir.includes('connected')?['vercel.json']:['.htaccess']),...assets.map(x=>'assets/'+x.name)].sort();assert.deepEqual(Object.keys(manifest.siteFiles).sort(),files);
 for(const name of files){const path=join(site,name);assert.ok((await lstat(path)).isFile());assert.equal(createHash('sha256').update(await readFile(path)).digest('hex'),manifest.siteFiles[name]);}
 if(dir.includes('connected')){const cfg=JSON.parse(await readFile(join(site,'vercel.json'),'utf8'));assert.equal(cfg.framework,null);assert.equal(cfg.buildCommand,'');assert.equal(cfg.installCommand,'');assert.equal(cfg.outputDirectory,'.');assert.ok(cfg.headers.some(h=>h.headers?.some(x=>x.key==='Content-Security-Policy'&&x.value.includes("script-src 'self'"))));assert.ok(cfg.rewrites.some(x=>x.source==='/reset-password'&&x.destination==='/index.html'));for(const name of files.filter(x=>x!=='vercel.json'))assert.equal(createHash('sha256').update(await readFile(join(root,'build',name))).digest('hex'),manifest.siteFiles[name]);const audit=spawnSync(process.execPath,['scripts/qa/f2LiveArtifact.qa.mjs',join(root,'build')],{cwd,stdio:'inherit'});assert.equal(audit.status,0,'Connected artifact audit failed');}
 else assert.equal(manifest.mode,'synthetic-only');
 console.log(`${dir}: ${files.length} files verified for ${sha}`);
}
console.log('F2_LIVE42A_PREFLIGHT_PASS: isolated artifacts; no staging or deployment');
