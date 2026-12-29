// AVZ-ENTREGA-01: one administrative command that accredits a synthetic receipt for the confirmed assignments of a QA day.
// Local QA stack (nothing but synthetic data, no membership changes):
//   node scripts/ops/f2DesQaProvision.mjs --local --day 2026-12-01 --receipt eval-receipt --product PRODUCT-QA
// Remote (requires prior authorization; connection through PG*; this script reads no password):
//   node scripts/ops/f2DesQaProvision.mjs --host <value of PGHOST> --day ... --receipt ... --product ... [--transient-role]
// Options: --owner <uuid> · --lines <lineId,...> · --origin-ref QA:<text> · --category <text> (synthetic category, needed
// to relocate delivery returns) · --dry-run (checks everything, keeps nothing).
// --transient-role: when the role cannot use the private tables, inherit f2_eval_executor inside this transaction only.
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const SQL=new URL('./f2DesQaProvision.sql',import.meta.url);
/** The script for `psql`, and its two variables. */
export function provisionScript({day,receipt,product,owner,lines,originRef,category,transientRole=false,apply=true}){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day??'')||!receipt||!product)throw new Error('--day, --receipt and --product are required.');
 const args=JSON.stringify({day,receipt,product,owner,lines,originRef,category,transientRole});
 // `\set` keeps the value out of the SQL text: psql quotes it where it is used.
 return `\\set args '${args.replaceAll('\\','\\\\').replaceAll("'","\\'")}'\n\\set apply ${apply?'true':'false'}\n${readFileSync(SQL,'utf8').replaceAll('\r\n','\n')}`;
}
export function parseReport(out){
 const line=out.split('\n').find(l=>l.startsWith('{"'));
 if(!line)throw new Error('No report from the database.');
 return JSON.parse(line);
}

/** Runs a script with `psql` against the local QA stack, or against PGHOST when `host` repeats it. Exits on failure. */
export function runSql(script,{local,host}){
 const psql=['-X','-q','-A','-t','-v','ON_ERROR_STOP=1'];
 let run;
 if(local){
  const found=spawnSync('docker',['ps','--filter','name=des-eval-','--format','{{.Names}}'],{encoding:'utf8'}).stdout.split('\n').filter(n=>n.endsWith('-db'));
  if(found.length!==1)throw new Error(`--local needs exactly one running QA stack; found ${found.length}.`);
  // The administrator of the throwaway database; its password stays inside the container.
  run=spawnSync('docker',['exec','-i',found[0],'sh','-c',`PGPASSWORD="$POSTGRES_PASSWORD" exec psql ${psql.join(' ')} -h 127.0.0.1 -U supabase_admin -d postgres`],{input:script,encoding:'utf8',timeout:120_000});
 }else{
  if(!process.env.PGHOST||host!==process.env.PGHOST)throw new Error('Refused: use --local, or --host repeating PGHOST.');
  run=spawnSync(process.env.PES_PSQL||'psql',psql,{input:script,encoding:'utf8',timeout:120_000});
 }
 if(run.status!==0){console.error((run.stderr||run.stdout||String(run.error)).slice(-800));process.exit(1);}
 return run.stdout;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const args=process.argv.slice(2),value=name=>{const i=args.indexOf('--'+name);return i<0?undefined:args[i+1];},has=name=>args.includes('--'+name);
 const script=provisionScript({day:value('day'),receipt:value('receipt'),product:value('product'),owner:value('owner'),
  lines:value('lines')?.split(',').filter(Boolean),originRef:value('origin-ref'),category:value('category'),transientRole:has('transient-role'),apply:!has('dry-run')});
 const out=runSql(script,{local:has('local'),host:value('host')});
 const report=parseReport(out);
 console.table(report.sources);
 console.log(`${has('dry-run')?'DRY RUN, nothing kept':'DES_QA_PROVISION_DONE'} · day ${report.day} · receipt ${report.receipt} · crates required ${report.required} of ${report.available} available`
  +`${report.transientRole?' · transient role used and restored':''} · new ${report.sources.filter(s=>!s.replayed).length}, already there ${report.sources.filter(s=>s.replayed).length}`);
}
