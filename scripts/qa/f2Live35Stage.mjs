// Read-only preflight by default. --apply changes local publication files; never deploys.
import {readdir,readFile,copyFile,lstat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const cwd=process.cwd(),site=resolve(cwd,'dist/f2-live35-connected/site'),manifest=JSON.parse(await readFile(resolve(cwd,'dist/f2-live35-connected/manifest.json'),'utf8'));
const base=resolve(cwd,'../F2-LIVE-VERCEL/artefacto-4b32538'),target=resolve(cwd,'../F2-LIVE-VERCEL/publicacion');
const hash=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
const regular=async p=>assert.ok((await lstat(p)).isFile(),'Expected regular file');
const names=async dir=>{const entries=await readdir(join(dir,'assets'),{withFileTypes:true});assert.ok(entries.every(e=>e.isFile()&&/^[A-Za-z0-9_-]+\.(js|css)$/.test(e.name)));return entries.map(e=>e.name).sort()};
assert.match(manifest.commit,/^[0-9a-f]{40}$/);const entries=await readdir(target,{withFileTypes:true});const allowed=['.vercel','.env.local','.gitignore','.vercelignore','assets','index.html','vercel.json'];assert.ok(entries.every(x=>allowed.includes(x.name)&&!x.isSymbolicLink()),'Unexpected publication entry');
const project=JSON.parse(await readFile(join(target,'.vercel/project.json'),'utf8'));assert.equal(project.projectId,'prj_hnC9KWiuNVTCaGOKWSJxfZUdSFXF');assert.equal(project.orgId,'team_L3xyguh5vtsdvJHJsjX4FLVR');assert.equal(project.projectName,'avelizafase2');
assert.equal((await readFile(join(target,'.vercelignore'),'utf8')).replace(/\r\n/g,'\n'),'/*\n!/index.html\n!/vercel.json\n!/assets\n!/assets/**\n');
const current=await names(target),old=await names(base),next=await names(site);assert.deepEqual(current,old,'Publication assets differ from last known package');
assert.deepEqual(Object.keys(manifest.siteFiles).sort(),['index.html','vercel.json',...next.map(x=>'assets/'+x)].sort());
for(const rel of Object.keys(manifest.siteFiles)){await regular(join(site,rel));assert.equal(await hash(join(site,rel)),manifest.siteFiles[rel],'Candidate hash mismatch')}
for(const rel of ['index.html','vercel.json']){await regular(join(target,rel));assert.equal(await hash(join(target,rel)),await hash(join(base,rel)),'Previous publication changed')}
assert.equal(await hash(join(site,'vercel.json')),await hash(join(base,'vercel.json')),'Vercel config changed');
for(const name of old)assert.equal(await hash(join(target,'assets',name)),await hash(join(base,'assets',name)),'Existing asset changed');
for(const name of next.filter(x=>old.includes(x)))assert.equal(await hash(join(site,'assets',name)),await hash(join(base,'assets',name)),'Asset filename collision');
const additions=next.filter(x=>!old.includes(x));console.log(`F2_LIVE35_PREFLIGHT_PASS: ${manifest.commit}, ${old.length} prior assets, ${additions.length} additions; .env.local not read`);
if(process.argv.includes('--apply')){for(const name of additions)await copyFile(join(site,'assets',name),join(target,'assets',name),constants.COPYFILE_EXCL);for(const name of additions)assert.equal(await hash(join(target,'assets',name)),manifest.siteFiles['assets/'+name]);await copyFile(join(site,'index.html'),join(target,'index.html'));assert.equal(await hash(join(target,'index.html')),manifest.siteFiles['index.html']);console.log('LOCAL_STAGE_PASS: no deletion, deployment not executed');}
