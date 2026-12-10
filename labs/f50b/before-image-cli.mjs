import {readFileSync,openSync,writeFileSync,fsyncSync,closeSync} from 'node:fs';import {isAbsolute,resolve} from 'node:path';import {buildBeforeImages} from './before-image.mjs';
try{
 const [source,target,...rest]=process.argv.slice(2);
 if(!source||!target||rest.length||!isAbsolute(source)||!isAbsolute(target)||resolve(source)===resolve(target))throw Error('INVALID_PATH');
 const result=buildBeforeImages(JSON.parse(readFileSync(source,'utf8')));
 const json=JSON.stringify(result); const fd=openSync(target,'wx',0o600); try{writeFileSync(fd,json);fsyncSync(fd)}finally{closeSync(fd)} if(readFileSync(target,'utf8')!==json)throw Error('IMAGE_READBACK_FAILED');
 console.log(`F50B_BEFORE_IMAGE_CREATED orders=${result.p07.length} routes=${result.net09.length}`);
}catch(error){const code=typeof error?.message==='string'&&/^[A-Z_]+$/.test(error.message)?error.message:'IO_OR_INPUT_ERROR';console.error(`F50B_BEFORE_IMAGE_FAILED ${code}`);process.exitCode=1}
