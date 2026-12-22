// AVZ-ENTREGA-03: configures the synthetic QA day from a private JSON file (see f2DesQaSetup.example.json).
//   node scripts/ops/f2DesQaSetup.mjs --config <file> --host <PGHOST>            dry run: checks everything, keeps nothing
//   ... --apply                                                                  writes (requires prior authorization)
//   ... --close --apply                                                          revokes the day's access; deletes nothing
//   node scripts/ops/f2DesQaSetup.mjs --status --day 2026-12-01 --host <PGHOST>  read-only state of the day
// --local instead of --host: the running local QA stack. --transient-role: see f2DesQaProvision.mjs.
// Connection through PG*; no password is read here. PES_PSQL: path of psql when it is not on PATH.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {parseReport,runSql} from './f2DesQaProvision.mjs';

const read=name=>readFileSync(new URL('./'+name,import.meta.url),'utf8').replaceAll('\r\n','\n');
const quote=value=>`'${String(value).replaceAll('\\','\\\\').replaceAll("'","\\'")}'`;
export function setupScript({config,close=false,apply=false,transientRole=false}){
 const args=JSON.stringify({mode:close?'close':'apply',config,transientRole});
 return `\\set args ${quote(args)}\n\\set apply ${apply?'true':'false'}\n${read('f2DesQaSetup.sql')}`;
}
export function statusScript(day){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day??''))throw new Error('--day is required.');
 return `\\set day ${quote(day)}\n${read('f2DesQaStatus.sql')}`;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const args=process.argv.slice(2),value=name=>{const i=args.indexOf('--'+name);return i<0?undefined:args[i+1];},has=name=>args.includes('--'+name);
 const target={local:has('local'),host:value('host')};
 if(has('status'))console.log(JSON.stringify(parseReport(runSql(statusScript(value('day')),target)),null,1));
 else{
  if(!value('config'))throw new Error('--config <private json> is required.');
  const config=JSON.parse(readFileSync(value('config'),'utf8'));
  const report=parseReport(runSql(setupScript({config,close:has('close'),apply:has('apply'),transientRole:has('transient-role')}),target));
  console.table(report.items);
  for(const w of report.warnings)console.log('AVISO:',w);
  console.log(`${has('apply')?'QA_SETUP_DONE':'DRY RUN, nothing kept'} · ${report.mode} · day ${report.day}${report.transientRole?' · transient role used and restored':''}`);
 }
}
