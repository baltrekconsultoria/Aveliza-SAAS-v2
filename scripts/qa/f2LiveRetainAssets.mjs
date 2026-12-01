// Carry forward only the hashed assets of explicitly identified earlier builds.
// This lets an already open or cached page finish loading after an atomic deploy.
import assert from 'node:assert/strict';
import {readdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
const [target,...sources]=process.argv.slice(2);assert.ok(target&&sources.length>0,'EXPECTED_TARGET_AND_SOURCES');
const dest=resolve(target,'assets');let count=0;
for(const source of sources){for(const name of await readdir(resolve(source,'assets'))){
 if(!/^(?:f2-live-[A-Za-z0-9_-]+\.(?:css|js)|LiveApp-[A-Za-z0-9_-]+\.js)$/.test(name))throw Error('UNEXPECTED_PRIOR_ASSET');
 const bytes=await readFile(resolve(source,'assets',name)),path=join(dest,name);
 try{await writeFile(path,bytes,{flag:'wx'});count++;}catch(error){if(error.code!=='EEXIST')throw error;assert.deepEqual(await readFile(path),bytes,'ASSET_HASH_COLLISION');}
}}
console.log(`F2_LIVE_PRIOR_ASSETS_RETAINED: ${count}`);
