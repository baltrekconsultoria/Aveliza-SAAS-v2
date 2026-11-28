// Gate positivo y drift intencional, únicamente stack desechable local.
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
const db=new URL(process.env.DB_URL??'');if(db.hostname!=='127.0.0.1'||db.pathname!=='/postgres'||process.env.NET09_LOCAL_STACK!=='yes')throw Error('LOCAL_ONLY');
const run=(s,url=db.toString())=>execFileSync('psql',[url,'-X','-v','ON_ERROR_STOP=1','-Atq'],{input:s,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();let restore=null;
try{
 if(run("select rolsuper from pg_roles where rolname='postgres'")==='t'){const pass=randomBytes(24).toString('hex');run(`create role net09_gate_bootstrap login superuser password '${pass}'; alter role postgres nosuperuser createrole createdb replication bypassrls`);const u=new URL(db);u.username='net09_gate_bootstrap';u.password=pass;restore=u.toString()}
 const source=readFileSync('docs/f2/net09-ro/preflight_gate_solo_lectura.sql','utf8');
 const snapshot=()=>run("select (select count(*) from supabase_migrations.schema_migrations)||':'||(select count(*) from public.profiles)||':'||(select count(*) from pg_class)||':'||(select count(*) from pg_proc)||':'||(select count(*) from pg_policy)");
 const before=snapshot();if(!run(source).includes('NET09_PREFLIGHT_GATE_PASS'))throw Error('GATE_POSITIVE');
 let rejected=false;try{run(source.replace('d806d459b187bafd1a9caf68d00aecac','00000000000000000000000000000000'))}catch(e){rejected=String(e.stderr??'').includes('NET09_GATE_FUNCTION_DRIFT')}
 if(!rejected)throw Error('GATE_MISMATCH_NOT_STOPPED');if(before!==snapshot())throw Error('GATE_MODIFIED_STATE');
 console.log('NET09_PG17_PREFLIGHT_GATE_STOP_PASS');
}catch(e){console.error('NET09 gate failed:',/^[A-Z0-9_]+$/.test(e?.message??'')?e.message:'SQL_ERROR');process.exitCode=1}
finally{if(restore)run('alter role postgres superuser;',restore)}
