import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
const dir=mkdtempSync(join(tmpdir(),'d33b2-test-'));
const marker='NEVER_PRINT_SYNTHETIC_SECRET';
try {
  const log=join(dir,'start.log');
  writeFileSync(log,`failed to pull ${marker}\nport is already allocated\nunhealthy health check\nmigration error\nconfiguration invalid\ncontainer service failed\n`);
  const d=spawnSync(process.execPath,['scripts/qa/d33b2StartDiagnostic.mjs',log],{encoding:'utf8'});
  assert.equal(d.status,0); assert.ok(!d.stdout.includes(marker));
  for (const code of ['IMAGE','PORT','HEALTH','MIGRATION','CONFIG','SERVICE']) assert.ok(d.stdout.includes(`D33B2_START_${code}`));
  const state={DB_URL:'postgresql://synthetic:synthetic@127.0.0.1:58422/postgres',API_URL:'http://127.0.0.1:58421',ANON_KEY:marker,SERVICE_ROLE_KEY:marker};
  const file=join(dir,'d32b2-status.json');
  const check=(content)=>{writeFileSync(file,content,{mode:0o600}); return spawnSync(process.execPath,['scripts/qa/d33b2Pg17State.mjs','validate'],{encoding:'utf8',env:{...process.env,RUNNER_TEMP:dir,NET09_STACK_DIR:resolve(dir,'net09-f3d-stack')}})};
  let r=check(JSON.stringify(state)); assert.equal(r.status,0); assert.ok(!r.stdout.includes(marker));
  r=check(JSON.stringify({...state,DB_URL:`postgresql://${marker}@example.invalid:58422/postgres`})); assert.notEqual(r.status,0); assert.match(r.stderr,/DB_HOST/); assert.ok(!r.stderr.includes(marker));
  r=check('{invalid'); assert.notEqual(r.status,0); assert.match(r.stderr,/STATUS_FORMAT/);
  r=check(JSON.stringify({...state,API_URL:'https://127.0.0.1:58421'})); assert.notEqual(r.status,0); assert.match(r.stderr,/API_PROTOCOL/);
  console.log('D33B2_SYNTHETIC_DIAGNOSTICS_PASS');
} finally {for (const name of ['start.log','d32b2-status.json']) rmSync(join(dir,name),{force:true}); rmdirSync(dir);}
