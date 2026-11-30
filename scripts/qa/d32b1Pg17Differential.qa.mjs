// F3D differential certification; refuses non-local databases and stack directories.
import {execFileSync} from 'node:child_process';
import {copyFileSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
const db=new URL(process.env.DB_URL??''); const workdir=process.env.NET09_STACK_DIR??'';
if(db.protocol!=='postgresql:'||db.hostname!=='127.0.0.1'||db.port!=='58422'||db.pathname!=='/postgres'||process.env.NET09_LOCAL_STACK!=='yes'||resolve(workdir)!==resolve(process.env.RUNNER_TEMP??'', 'net09-f3d-stack'))throw Error('LOCAL_STACK_REQUIRED');
const candidate='20261128194132_net09_ro_f3d_candidate.sql',base='docs/f2/net09-ro/';
const bytes=readFileSync('supabase/migrations/'+candidate);
if(createHash('sha256').update(bytes).digest('hex')!=='f8d9da2f2e171430440aa1324edeec77ed2e5c15766a36d73d88b03a10750383')throw Error('CANDIDATE_HASH');
const run=(s,url=db.toString())=>execFileSync('psql',[url,'-X','-v','ON_ERROR_STOP=1','-Atq'],{input:s,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
const must=(v,m)=>{if(!v)throw Error(m)};const rejects=(s,reason)=>{try{run(s)}catch(e){if(String(e.stderr??'').includes(reason))return;throw Error('WRONG_REJECTION_'+reason)}throw Error('MISSING_REJECTION_'+reason)};
let restore=null,stage='INIT';
try{
 must(run("select current_setting('server_version_num')::int between 170000 and 179999")==='t','PG17');
 must(run("select count(*)||':'||md5(string_agg(version,',' order by version)) from supabase_migrations.schema_migrations")==='89:89b720a5218e6a3374cece9edd474168','HISTORY_89');
 if(run("select rolsuper from pg_roles where rolname='postgres'")==='t'){const pass=randomBytes(24).toString('hex');run(`create role net09_f3d_bootstrap login superuser password '${pass}'; alter role postgres nosuperuser createrole createdb replication bypassrls`);let u=new URL(db);u.username='net09_f3d_bootstrap';u.password=pass;restore=u.toString()}
 stage='OLD_DRIFT';const previous=execFileSync('git',['show','HEAD:docs/f2/net09-ro/migracion_revision/20261128011605_net09_ro_integrated_candidate.sql']);must(createHash('sha256').update(previous).digest('hex')==='1b468a923ee7811876cefb8097b13646cc40eb19b27c3c6741ff0d7bdca1382a','PREVIOUS_BLOB');rejects(previous.toString('utf8'),'NET09_HISTORY_DRIFT');
 stage='PREFLIGHT';let gate=readFileSync(base+'preflight_f3d_gate_solo_lectura.sql','utf8');let snapshot=()=>run("select (select count(*) from supabase_migrations.schema_migrations)||':'||(select count(*) from public.profiles)||':'||(select count(*) from pg_class)||':'||(select count(*) from pg_proc)||':'||(select count(*) from pg_policy)");let before=snapshot();must(run(gate).includes('NET09_PREFLIGHT_GATE_PASS'),'PREFLIGHT');
 let preBlock=gate.match(/DO \$gate\$[\s\S]*?END \$gate\$;/)?.[0];must(preBlock,'PRE_BLOCK');rejects('begin; update persist07_sales.worker_control set enabled=true where singleton; '+preBlock,'NET09_GATE_WORKER_NOT_CLOSED');must(snapshot()===before,'PRE_WORKER_DRIFT_WRITE');
 rejects(gate.replace('d806d459b187bafd1a9caf68d00aecac','00000000000000000000000000000000'),'NET09_GATE_FUNCTION_DRIFT');must(snapshot()===before,'PREFLIGHT_WRITE');
 // Run the unchanged preflight block after altering the ledger in a transaction; disconnect rolls it back.
 let block=bytes.toString('utf8').match(/DO \$preflight\$[\s\S]*?\$preflight\$;/)?.[0];must(block,'BLOCK');
 rejects("begin; delete from supabase_migrations.schema_migrations where version='20261128190329'; "+block,'NET09_HISTORY_DRIFT');must(snapshot()===before,'HISTORY_DRIFT_WRITE');
 stage='WORKER_PRE';const worker=()=>run("select (select not enabled from persist07_sales.worker_control where singleton) and not has_function_privilege('service_role','public.p07_sales_worker_step(text,text,uuid,text,jsonb)','execute') and not has_function_privilege('authenticated','public.p07_sales_worker_step(text,text,uuid,text,jsonb)','execute') and not has_table_privilege('authenticated','persist07_sales.sales_order_headers','select') and not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='persist07_sales' and c.relkind='r' and not (c.relrowsecurity and c.relforcerowsecurity))");must(worker()==='t','WORKER_GATE');
 stage='MIGRATOR';copyFileSync('supabase/migrations/'+candidate,join(workdir,'supabase/migrations',candidate));must(createHash('sha256').update(readFileSync(join(workdir,'supabase/migrations',candidate))).digest('hex')==='f8d9da2f2e171430440aa1324edeec77ed2e5c15766a36d73d88b03a10750383','COPIED_CANDIDATE_HASH');
 execFileSync(process.platform==='win32'?'supabase.exe':'supabase',['migration','up','--local','--workdir',workdir],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
 must(run("select count(*) from supabase_migrations.schema_migrations")==='90','HISTORY_90');must(run("select count(*) from supabase_migrations.schema_migrations where version='20261128194132'")==='1','VERSION_90');must(worker()==='t','WORKER_CHANGED');
 stage='POSTFLIGHT_GATE';let postGate=readFileSync(base+'postflight_f3d_gate_solo_lectura.sql','utf8');must(run(postGate).includes('NET09_F3D_POSTFLIGHT_GATE_PASS'),'POST_GATE');let postBlock=postGate.match(/DO \$gate\$[\s\S]*?END \$gate\$;/)?.[0];must(postBlock,'POST_BLOCK');rejects("begin; delete from supabase_migrations.schema_migrations where version='20261128194132'; "+postBlock,'NET09_POST_HISTORY_DRIFT');rejects('begin; update persist07_sales.worker_control set enabled=true where singleton; '+postBlock,'NET09_POST_WORKER_NOT_CLOSED');
 stage='POSTFLIGHT';must(run("select to_regprocedure('public.t1_ro_routes_by_date_v1(date,integer,integer)') is not null and not has_function_privilege('anon','public.t1_ro_routes_by_date_v1(date,integer,integer)','execute') and not has_table_privilege('authenticated','net09_t1_private.route_grants','select')")==='t','DEFAULT_DENY');
 let grants=run('select count(*) from net09_t1_private.route_grants');run(readFileSync(base+'desactivacion_candidata.sql','utf8'));must(worker()==='t','DISABLE_WORKER_CHANGED');must(run("select not has_function_privilege('authenticated','public.t1_ro_routes_by_date_v1(date,integer,integer)','execute')")==='t','DISABLE');run(readFileSync(base+'recuperacion_candidata.sql','utf8'));must(worker()==='t'&&run('select count(*) from net09_t1_private.route_grants')===grants,'RECOVERY');
 console.log('NET09_F3D_PG17_89_TO_90_DIFFERENTIAL_PASS');
}catch(e){let err=String(e.stderr??'').match(/ERROR:\s*([^\r\n]+)/)?.[1]??'';console.error('NET09_F3D_FAIL',stage,e.message,err);process.exitCode=1}
finally{if(restore)run('alter role postgres superuser;',restore)}
