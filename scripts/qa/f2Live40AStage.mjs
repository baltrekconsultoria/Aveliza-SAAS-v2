// Explicit local preparation only; creates a new, isolated directory. Never deploys.
import {existsSync,constants} from 'node:fs';
import {mkdir,readFile,writeFile,copyFile,readdir,lstat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
assert.ok(process.argv.length===3&&['--prepare','--verify'].includes(process.argv[2]),'Use --prepare or --verify');
const cwd=process.cwd(),root=resolve(cwd,'dist/f2-live40a-v2-connected'),manifest=JSON.parse(await readFile(join(root,'manifest.json'),'utf8'));
const check=spawnSync(process.execPath,['scripts/qa/f2Live40APreflight.mjs'],{cwd,stdio:'inherit'});assert.equal(check.status,0,'Preflight failed');
const target=resolve(cwd,`../F2-LIVE-VERCEL/publicacion-40a-${manifest.commit.slice(0,7)}`);
const project=await readFile(resolve(cwd,'../F2-LIVE-VERCEL/publicacion-36a-cb76991/.vercel/project.json'));
const data=JSON.parse(project);assert.equal(data.projectName,'avelizafase2');assert.equal(data.projectId,'prj_hnC9KWiuNVTCaGOKWSJxfZUdSFXF');assert.equal(data.orgId,'team_L3xyguh5vtsdvJHJsjX4FLVR');
const ignore='/*\n!/index.html\n!/vercel.json\n!/assets\n!/assets/**\n';
if(process.argv[2]==='--prepare'){
 assert.ok(!existsSync(target),'Existing directory must be preserved');await mkdir(target);await mkdir(join(target,'assets'));await mkdir(join(target,'.vercel'));
 await writeFile(join(target,'.vercel/project.json'),project,{flag:'wx'});await writeFile(join(target,'.vercelignore'),ignore,{flag:'wx'});
 for(const rel of Object.keys(manifest.siteFiles))await copyFile(join(root,'site',rel),join(target,rel),constants.COPYFILE_EXCL);
}
assert.deepEqual((await readdir(target)).sort(),['.vercel','.vercelignore','assets','index.html','vercel.json'].sort());
for(const dir of [target,join(target,'.vercel'),join(target,'assets')])assert.ok((await lstat(dir)).isDirectory(),'Expected real directory');
for(const file of [join(target,'.vercelignore'),join(target,'.vercel/project.json')])assert.ok((await lstat(file)).isFile(),'Expected regular metadata file');
assert.deepEqual(await readdir(join(target,'.vercel')),['project.json']);assert.deepEqual(JSON.parse(await readFile(join(target,'.vercel/project.json'),'utf8')),data);assert.equal(await readFile(join(target,'.vercelignore'),'utf8'),ignore);
assert.deepEqual((await readdir(join(target,'assets'))).sort(),Object.keys(manifest.siteFiles).filter(x=>x.startsWith('assets/')).map(x=>x.slice(7)).sort());
for(const rel of Object.keys(manifest.siteFiles)){const path=join(target,rel);assert.ok((await lstat(path)).isFile());assert.equal(createHash('sha256').update(await readFile(path)).digest('hex'),manifest.siteFiles[rel]);}
console.log(`F2_LIVE40A_STAGE_VERIFIED: ${target}; no deployment performed`);
