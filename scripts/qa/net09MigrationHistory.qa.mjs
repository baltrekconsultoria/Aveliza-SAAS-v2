// Ejecución exclusiva en Supabase local efímero; nunca aceptar conexión alojada.
import {execFileSync} from 'node:child_process';
import {copyFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
const db=new URL(process.env.DB_URL??''),workdir=process.env.NET09_STACK_DIR??'';
if(db.hostname!=='127.0.0.1'||db.pathname!=='/postgres'||process.env.NET09_LOCAL_STACK!=='yes'||!process.env.RUNNER_TEMP||resolve(workdir)!==resolve(process.env.RUNNER_TEMP,'net09-stack'))throw Error('LOCAL_STACK_REQUIRED');
const sql=(s,url=db.toString())=>execFileSync('psql',[url,'-X','-v','ON_ERROR_STOP=1','-Atq'],{input:s,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
const must=(x,s)=>{if(!x)throw Error(s)};let restore=null;
try{
 must(sql('select count(*) from supabase_migrations.schema_migrations')==='87','INITIAL_HISTORY');
 if(sql("select rolsuper from pg_roles where rolname='postgres'")==='t'){
  const pass=randomBytes(24).toString('hex');sql(`create role net09_migration_bootstrap login superuser password '${pass}'; alter role postgres nosuperuser createrole createdb replication bypassrls;`);const u=new URL(db);u.username='net09_migration_bootstrap';u.password=pass;restore=u.toString();
 }
 const name='20261128011605_net09_ro_integrated_candidate.sql';
 copyFileSync(join('docs/f2/net09-ro/migracion_revision',name),join(workdir,'supabase/migrations',name));
 const run=()=>execFileSync('npx',['--yes','supabase@2.117.0','migration','up','--local','--workdir',workdir],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
 run();
 must(sql("select count(*) from supabase_migrations.schema_migrations where version='20261128011605'")==='1','HISTORY_ENTRY');
 must(sql("select count(*) from supabase_migrations.schema_migrations")==='88','HISTORY_COUNT');
 must(sql("select to_regprocedure('public.t1_ro_routes_by_date_v1(date,integer,integer)') is not null")==='t','RPC_MISSING');
 run();
 must(sql("select count(*) from supabase_migrations.schema_migrations where version='20261128011605'")==='1','REAPPLY_HISTORY');
 console.log('F3C3 local Supabase migration history PASS');
}catch(e){console.error('F3C3 migration history failed:',/^[A-Z0-9_]+$/.test(e?.message??'')?e.message:'MIGRATION_OR_SQL_ERROR');process.exitCode=1}
finally{if(restore)sql('alter role postgres superuser;',restore)}
