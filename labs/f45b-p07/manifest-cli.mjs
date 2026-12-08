// Run only after grouped approval, using files in an access-restricted directory.
import {readFileSync,writeFileSync} from 'node:fs';
import {isAbsolute,resolve} from 'node:path';
import {buildManifest} from './manifest-builder.mjs';
try {
 const [source,target,...extra]=process.argv.slice(2);
 if(!source||!target||extra.length||!isAbsolute(source)||!isAbsolute(target)||resolve(source)===resolve(target))throw Error('INVALID_PATH');
 const input=JSON.parse(readFileSync(source,'utf8'));
 const result=buildManifest(input);
 writeFileSync(target,JSON.stringify(result),{flag:'wx',mode:0o600});
 console.log(`F49B_MANIFEST_CREATED eligible=${result.eligible} withheld_revoked=${result.withheld_revoked} md5=${result.fingerprint_md5}`);
}catch(error){const code=typeof error?.message==='string'&&/^[A-Z_]+$/.test(error.message)?error.message:'IO_OR_INPUT_ERROR';console.error(`F49B_MANIFEST_FAILED ${code}`);process.exitCode=1}
