import {readFileSync,openSync,writeFileSync,fsyncSync,closeSync} from 'node:fs';
import {resolve,isAbsolute,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {prepareCliBatch} from './cli-plan.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
function privatePath(p){if(!isAbsolute(p))throw Error('INVALID_PATH');const x=resolve(p),repo=resolve('.')+sep;if(x.toLowerCase().startsWith(repo.toLowerCase()))throw Error('OUTPUT_INSIDE_REPOSITORY');return x}
function put(path,bytes){const fd=openSync(path,'wx',0o600);try{writeFileSync(fd,bytes);fsyncSync(fd)}finally{closeSync(fd)}if(!readFileSync(path).equals(Buffer.from(bytes)))throw Error('READBACK_FAILED')}
try{
 const [kind,configPath,approvedPath,freshnessPath,outputPrefix,...extra]=process.argv.slice(2);
 if(extra.length||!['p07','net09'].includes(kind)||!configPath||!approvedPath||!outputPrefix)throw Error('INVALID_ARGUMENTS');
 const cfg=JSON.parse(readFileSync(privatePath(configPath),'utf8'));
 const raw=readFileSync(privatePath(approvedPath));const approved=JSON.parse(raw);
 if(kind==='p07'){
  if(!freshnessPath||freshnessPath==='-')throw Error('FRESHNESS_REQUIRED');
  const receipt=JSON.parse(readFileSync(privatePath(freshnessPath),'utf8'));
  if(receipt.manifest_sha256!==sha(raw)||receipt.day!=='2026-12-01'||receipt.count!==270||receipt.unchanged!==270||receipt.coverage!=='unverified'||!Number.isFinite(Date.parse(receipt.completed_at)))throw Error('FRESHNESS_MISMATCH');
 }else if(freshnessPath!=='-')throw Error('INVALID_ARGUMENTS');
 const plan=prepareCliBatch({kind,actor:cfg.actor,expiry:cfg.expiry,approvalReference:cfg.approvalReference,approved,transport:cfg.transport??'single'});
 const prefix=privatePath(outputPrefix);
 const before=Buffer.from(JSON.stringify(plan.before));
 const grant=Buffer.from(plan.grantSql);const reverse=Buffer.from(plan.reverseSql);
 put(prefix+'-before.json',before);
 put(prefix+'-grant.sql',grant);
 put(prefix+'-reverse.sql',reverse);
 console.log('F56B_CLI_PREPARED kind='+kind+' before_sha256='+sha(before)+' grant_sha256='+sha(grant)+' reverse_sha256='+sha(reverse));
}catch(e){const code=typeof e?.message==='string'&&/^[A-Z_]+$/.test(e.message)?e.message:'IO_OR_INPUT_ERROR';console.error('F56B_CLI_PREPARE_FAILED '+code);process.exitCode=1}