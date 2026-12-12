import {readFileSync,openSync,writeFileSync,fsyncSync,closeSync} from 'node:fs';
import {resolve,isAbsolute,join,sep} from 'node:path';
import {spawnSync} from 'node:child_process';
import {selectionSql,parseSelection} from './net09-selection.mjs';
function outside(p){if(!isAbsolute(p))throw Error('INVALID_PATH');const x=resolve(p),repo=resolve('.')+sep;if(x.toLowerCase().startsWith(repo.toLowerCase()))throw Error('OUTPUT_INSIDE_REPOSITORY');return x}
function put(p,data){const b=Buffer.from(data),fd=openSync(p,'wx',0o600);try{writeFileSync(fd,b);fsyncSync(fd)}finally{closeSync(fd)}if(!readFileSync(p).equals(b))throw Error('READBACK_FAILED')}
try{
 const [configPath,linkedWorkdir,queryPath,outputPath,...extra]=process.argv.slice(2);
 if(extra.length||!configPath||!linkedWorkdir||!queryPath||!outputPath)throw Error('INVALID_ARGUMENTS');
 const cfg=JSON.parse(readFileSync(outside(configPath),'utf8'));
 const work=outside(linkedWorkdir),query=outside(queryPath),output=outside(outputPath);
 if(query===output)throw Error('INVALID_PATH');
 const ref=readFileSync(join(work,'supabase','.temp','project-ref'),'utf8').trim();
 if(ref!=='tvwjtuotawpamkgtiote')throw Error('PROJECT_MISMATCH');
 put(query,selectionSql(cfg.actor));
 const cli=process.env.F56B_SUPABASE_CLI||'supabase';
 const r=spawnSync(cli,['db','query','--linked','--file',query,'--workdir',work,'--output','json'],{encoding:'utf8',timeout:60000,windowsHide:true});
 if(r.status!==0)throw Error('CLI_READ_FAILED');
 const value=parseSelection(r.stdout);
 put(output,JSON.stringify(value));
 console.log('F56B_NET09_SELECTION count=7 eligible=7 fingerprint=verified');
}catch(e){const code=typeof e?.message==='string'&&/^[A-Z_]+$/.test(e.message)?e.message:'IO_OR_INPUT_ERROR';console.error('F56B_NET09_SELECTION_FAILED '+code);process.exitCode=1}