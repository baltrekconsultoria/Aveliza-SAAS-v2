// Private status parser and fail-closed local PostgreSQL test runner.
import {readFileSync, statSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';

const [stage] = process.argv.slice(2);
const dir = process.env.RUNNER_TEMP;
function fail(code) { console.error(`D33B2_${code}`); process.exit(1); }
if (!dir || resolve(process.env.NET09_STACK_DIR ?? '') !== resolve(dir, 'net09-f3d-stack')) fail('STACK_PATH');
const stateFile = resolve(dir, 'd32b2-status.json');
let state;
try {
  if (process.platform !== 'win32' && (statSync(stateFile).mode & 0o077) !== 0) fail('STATUS_PERMISSIONS');
  state = JSON.parse(readFileSync(stateFile, 'utf8'));
  if (!state || Array.isArray(state) || typeof state !== 'object') fail('STATUS_FORMAT');
  for (const key of ['DB_URL','API_URL','ANON_KEY','SERVICE_ROLE_KEY']) {
    if (typeof state[key] !== 'string' || !state[key] || /[\r\n\0]/.test(state[key])) fail(`STATUS_${key}`);
  }
} catch { fail('STATUS_FORMAT'); }
let db,api;
try { db = new URL(state.DB_URL); api = new URL(state.API_URL); } catch { fail('ENDPOINT_FORMAT'); }
if (db.protocol !== 'postgresql:') fail('DB_PROTOCOL');
if (db.hostname !== '127.0.0.1') fail('DB_HOST');
if (db.port !== '58422') fail('DB_PORT');
if (db.pathname !== '/postgres' || db.search || db.hash) fail('DB_NAME');
if (api.protocol !== 'http:') fail('API_PROTOCOL');
if (api.hostname !== '127.0.0.1') fail('API_HOST');
if (api.port !== '58421' || api.pathname !== '/' || api.search || api.hash || api.username || api.password) fail('API_PORT_OR_PATH');
const env = {...process.env, DB_URL:state.DB_URL, API_URL:state.API_URL, ANON_KEY:state.ANON_KEY, SERVICE_ROLE_KEY:state.SERVICE_ROLE_KEY, NET09_LOCAL_STACK:'yes'};
function command(program,args,code,opts={}) {
  const r=spawnSync(program,args,{encoding:'utf8',env,maxBuffer:16*1024*1024,...opts});
  if (r.error || r.status !== 0) fail(`${code}_EXIT_${Number.isInteger(r.status)?r.status:'START'}`);
  return r.stdout ?? '';
}
if (stage === 'validate') { console.log('D33B2_STATUS_AND_ENDPOINTS_PASS'); process.exit(0); }
if (stage === 'binding' || stage === 'preflight') {
  const ports=command('docker',['port','supabase_db_aveliza-d32b1-local','5432/tcp'],'DOCKER_PORT').trim();
  if (ports !== '127.0.0.1:58422') fail('DB_BINDING_NOT_LOOPBACK_ONLY');
  const network=process.env.D33B2_NETWORK;
  if (!/^aveliza-d32b1-[0-9]+-[0-9]+$/.test(network ?? '')) fail('NETWORK_NAME');
  const ip=command('docker',['inspect','supabase_db_aveliza-d32b1-local','--format',`{{with index .NetworkSettings.Networks "${network}"}}{{.IPAddress}}{{end}}`],'NETWORK_MEMBER').trim();
  if (!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(ip) || ip.split('.').some(x=>Number(x)>255)) fail('NETWORK_IP');
  if (stage === 'binding') {console.log('D33B2_BINDING_AND_NETWORK_PASS'); process.exit(0);}
  const sql="select current_setting('server_version_num')::int between 170000 and 179999, inet_server_addr() = '"+ip+"'::inet, (select count(*) from supabase_migrations.schema_migrations), (select count(distinct version) from supabase_migrations.schema_migrations)";
  if (command('psql',[state.DB_URL,'-X','-v','ON_ERROR_STOP=1','-Atq','-c',sql],'PG_PREFLIGHT').trim() !== 't|t|89|89') fail('PG17_IDENTITY_OR_HISTORY_89');
  console.log('D33B2_BINDING_NETWORK_PG17_HISTORY89_PASS'); process.exit(0);
}
const scripts={differential:'scripts/qa/d32b1Pg17Differential.qa.mjs',services:'scripts/qa/d32b1Pg17Services.qa.mjs',authorization:'scripts/qa/d32b1Pg17Authorization.qa.mjs',f52:'scripts/qa/f52LocalAuthBoundary.qa.mjs'};
if (!(stage in scripts)) fail('UNKNOWN_STAGE');
if (stage === 'services') command('psql',[state.DB_URL,'-X','-v','ON_ERROR_STOP=1','-q','-c',"NOTIFY pgrst, 'reload schema'"],'PGRST_RELOAD');
const result=spawnSync(process.execPath,[scripts[stage]],{encoding:'utf8',env,maxBuffer:16*1024*1024});
const allowed=(result.stdout ?? '').split(/\r?\n/).filter(s=>/^(NET09_F3D_PG17_89_TO_90_DIFFERENTIAL_PASS|NET09_F3D_AUTH_POSTGREST_SCOPE_AND_P07_PASS|D32B1_LOCAL_PG17_ACL_RLS_P06_P07_PASS|D32B1_LOCAL_AUTH_EXPIRY_LIMIT_ZERO_NULL_NO_MUTATION_PASS|F52_LOCAL_AUTH_POSTGREST_BOUNDARY_PASS)$/.test(s));
for (const line of allowed) console.log(line);
if (stage === 'f52') { const m=(result.stderr ?? '').match(/^F52_LOCAL_STAGE_FAILED ([A-Z0-9_]+)$/m); if(m) console.error('F52_FAILURE_' + m[1]); }
if (result.error || result.status !== 0) fail(`${stage.toUpperCase()}_EXIT_${Number.isInteger(result.status)?result.status:'START'}`);
const required=stage==='authorization'?2:1;
if (allowed.length !== required) fail(`${stage.toUpperCase()}_MARKER`);
if (stage === 'differential') {
  const history=command('psql',[state.DB_URL,'-X','-v','ON_ERROR_STOP=1','-Atq','-c','select count(*), count(distinct version) from supabase_migrations.schema_migrations'],'HISTORY_90');
  if (history.trim() !== '90|90') fail('HISTORY_NOT_90_UNIQUE');
  console.log('D33B2_HISTORY_90_UNIQUE_PASS');
}
console.log(`D33B2_${stage.toUpperCase()}_PASS`);
