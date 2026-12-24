// Real SQL of the continuity candidates on a throwaway local PostgreSQL, over the installed day opening (FUN-03) and
// synthetic stubs of what it reads. Needs the PostgreSQL binaries (PGBIN). It touches no existing database.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const bin=process.env.PGBIN??'C:/Program Files/PostgreSQL/18/bin';
const dir=mkdtempSync(join(tmpdir(),'f2-continuity-')),data=join(dir,'data'),port=String(20000+Math.floor(Math.random()*20000));
const run=(exe,args,input,stdio)=>spawnSync(join(bin,exe),args,{encoding:'utf8',input,timeout:90_000,stdio});
const raw=sql=>run('psql.exe',['-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',port,'-U','postgres','-d','postgres'],sql);
const sql=text=>{const r=raw(text);assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
const candidate=name=>readFileSync(new URL('../../supabase/candidates/'+name,import.meta.url),'utf8');
const u=n=>`10000000-0000-4000-8000-00000000000${n}`;
const site='30000000-0000-4000-8000-000000000001',other='30000000-0000-4000-8000-000000000002';
const today=`(statement_timestamp() at time zone 'America/Lima')::date`;
const open=(n,day)=>raw(`set session authorization authenticator;set role authenticated;
 select set_config('request.jwt.claims','{"sub":"${u(n)}"}',false) \\g NUL
 select public.f2_eval_ensure_day(${day})->>'open';`);
const opened=(n,day)=>{const r=open(n,day);assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
/** Days left on a scope or membership: 'none' when the row is missing, 0 when it already expired. */
const left=(table,n,day)=>sql(`select coalesce((select greatest(0,ceil(extract(epoch from expires_at-now())/86400))::text from f2_eval_private.${table} where actor='${u(n)}' and day=${day}),'none');`);
const past=`date '2026-11-02'`;
const seed=(n,{day=past,owner=1,level='operador',revokedScope=false,revokedMember=false,member=true}={})=>sql(`
 delete from f2_eval_private.actor_scope where actor='${u(n)}' and day=${day};delete from f2_eval_private.day_members where actor='${u(n)}' and day=${day};
 insert into f2_eval_private.actor_scope values('${u(n)}',${day},now()-interval '1 day',${revokedScope?'now()':'null'});
 ${member?`insert into f2_eval_private.day_members values(${day},'${u(n)}','${u(owner)}','${level}',now()-interval '1 day',${revokedMember?'now()':'null'});`:''}`);

let started=false;
try{
 assert.equal(run('initdb.exe',['-D',data,'-U','postgres','--auth=trust','-E','UTF8'],undefined,'ignore').status,0,'initdb');
 assert.equal(run('pg_ctl.exe',['-D',data,'-o',`-p ${port} -h 127.0.0.1 -c lc_messages=C`,'-l',join(dir,'server.log'),'-w','start'],undefined,'ignore').status,0,'pg_ctl start');
 started=true;
 sql(`create role authenticated nologin;create role anon nologin;create role service_role nologin;create role f2_eval_executor nologin;
 create role authenticator login noinherit;grant authenticated,anon to authenticator;
 grant usage on schema public to authenticated,anon,f2_eval_executor;
 create schema t2;create table public.profiles(id uuid primary key,is_active boolean);
 create table t2.operational_duties(profile_id uuid,duty_code text,valid_until timestamptz,revoked_at timestamptz);
 create schema f2_eval_private;grant usage on schema f2_eval_private to f2_eval_executor;
 create table f2_eval_private.actor_scope(actor uuid,day date,expires_at timestamptz not null,revoked_at timestamptz,primary key(actor,day));
 create table f2_eval_private.day_members(day date,actor uuid,owner uuid,level text,expires_at timestamptz not null,revoked_at timestamptz,primary key(day,actor));
 create table f2_eval_private.session_current(actor uuid,day date);
 create table f2_eval_private.des_exit_scope(actor uuid,day date,expires_at timestamptz not null,revoked_at timestamptz,primary key(actor,day));
 create table f2_eval_private.des_qa_receipt_scopes(day date,expires_at timestamptz);
 create table f2_eval_private.des_qa_relation_approvals(day date,expires_at timestamptz,state text);
 create table public.sites_of(actor uuid primary key,site_id uuid);
 create function f2_eval_private.capture_site_current(p uuid) returns uuid language sql stable security definer as $$select site_id from public.sites_of where actor=p$$;
 create schema persist07_sales_api;grant usage on schema persist07_sales_api to f2_eval_executor;
 create function persist07_sales_api.can_read_verified_orders() returns boolean language sql stable security definer as $$
  select exists(select 1 from public.profiles where id=(current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid and is_active)$$;
 create function public.f2_commercial_site_scope(date) returns jsonb language sql as $$select '{}'::jsonb$$;
 grant select,insert,update,delete on all tables in schema f2_eval_private to f2_eval_executor;
 insert into public.profiles select ('10000000-0000-4000-8000-00000000000'||n)::uuid,true from generate_series(1,4) n;
 insert into public.sites_of values('${u(1)}','${site}'),('${u(2)}','${site}'),('${u(3)}','${other}'),('${u(4)}','${site}');
 insert into t2.operational_duties values('${u(1)}','T2_PESADOR','2027-01-01 00:00-05',null),('${u(2)}','T2_SUPERVISOR','2027-01-01 00:00-05',null),
  ('${u(4)}','CHOFER','2026-11-25 00:00-05',null);`);
 sql(candidate('20261223160000_f2_commercial_day_open.sql'));
 // Antes: una jornada vencida no vuelve a abrirse.
 seed(1);assert.equal(opened(1,past),'false');
 sql(candidate('20261224170000_f2_eval_day_continuity.sql'));
 assert.equal(sql(`select count(*) from t2.operational_duties where valid_until is null and duty_code like 'T2_%';`),'2','las dos funciones T2 quedan sin vencimiento');
 assert.equal(sql(`select count(*) from t2.operational_duties where duty_code='CHOFER' and valid_until is not null;`),'1','otras funciones no se tocan');
 // Renovación de lo propio: jornada pasada vencida, compartida con su titular.
 seed(1,{owner:2});assert.equal(opened(1,past),'true');assert.equal(left('actor_scope',1,past),'2');assert.equal(left('day_members',1,past),'2');
 assert.equal(sql(`select owner from f2_eval_private.day_members where actor='${u(1)}' and day=${past};`),u(2),'sigue en la misma jornada compartida');
 assert.equal(opened(1,`date '2026-11-03'`),'false');assert.equal(left('actor_scope',1,`date '2026-11-03'`),'none','una jornada pasada ajena no se crea');
 // Jornada nueva: se abre sola; una lejana no.
 assert.equal(opened(1,`${today}+3`),'true');assert.equal(left('actor_scope',1,`${today}+3`),'5');
 assert.equal(opened(1,`${today}+30`),'false');
 // Revocaciones: fila de jornada, pertenencia, sede del titular.
 seed(1,{revokedScope:true});assert.equal(opened(1,past),'false');assert.equal(left('day_members',1,past),'0');
 seed(1,{revokedMember:true});assert.equal(opened(1,past),'false');assert.equal(left('actor_scope',1,past),'0');
 seed(1,{owner:3});assert.equal(opened(1,past),'false','titular de otra sede');assert.equal(left('day_members',1,past),'0');
 // Niveles: baja de inmediato, nunca sube.
 seed(1,{level:'supervisor'});assert.equal(opened(1,past),'true');
 assert.equal(sql(`select level from f2_eval_private.day_members where actor='${u(1)}' and day=${past};`),'operador');
 seed(2,{owner:2});assert.equal(opened(2,past),'true');
 assert.equal(sql(`select level from f2_eval_private.day_members where actor='${u(2)}' and day=${past};`),'operador');
 // Usuario inactivo, función revocada, sin función y sin sesión autenticada.
 seed(1);sql(`update public.profiles set is_active=false where id='${u(1)}';`);assert.match(open(1,past).stderr,/FUN03_OPEN_DENIED/);
 sql(`update public.profiles set is_active=true where id='${u(1)}';update t2.operational_duties set revoked_at=now() where profile_id='${u(1)}';`);
 assert.match(open(1,past).stderr,/FUN03_OPEN_DENIED/);assert.equal(left('actor_scope',1,past),'0');
 sql(`update t2.operational_duties set revoked_at=null where profile_id='${u(1)}';`);
 assert.match(open(4,past).stderr,/FUN03_OPEN_DENIED/);
 assert.match(raw(`set role anon;select public.f2_eval_ensure_day(current_date);`).stderr,/permission denied/);
 assert.match(raw(`set role authenticated;update f2_eval_private.actor_scope set expires_at=now();`).stderr,/permission denied/);
 // El instalador no deja privilegios abiertos.
 assert.equal(sql(`select has_schema_privilege('f2_eval_executor','public','create');`),'f');
 // Opcionales: salida (supervisor todas las jornadas, pesador solo la que tenía) y QA del 03/12.
 sql(`insert into f2_eval_private.des_exit_scope values('${u(1)}','2026-12-03',now()+interval '1 day',null),('${u(2)}','2026-12-02',now()+interval '1 day',null),('${u(2)}','2026-12-23',now()-interval '1 day',null);
  insert into f2_eval_private.des_qa_receipt_scopes values('2026-12-03',now()+interval '1 day'),('2026-12-23','infinity'),('2026-12-03',now()-interval '1 day');
  insert into f2_eval_private.des_qa_relation_approvals values('2026-12-03',now()+interval '1 day','active'),('2026-12-03',now()+interval '1 day','revoked');`);
 sql(candidate('20261224171000_f2_eval_exit_90d.sql'));sql(candidate('20261224172000_f2_eval_qa_0312_90d.sql'));
 const extended=`expires_at=timestamptz '2027-03-25 00:00 America/Lima'`;
 assert.equal(sql(`select count(*) from f2_eval_private.des_exit_scope where actor='${u(1)}';`),'1','el pesador no gana jornadas');
 assert.equal(sql(`select count(*) from f2_eval_private.des_exit_scope where actor='${u(2)}' and ${extended};`),'92','02/12 y del 24/12 al 24/03');
 assert.equal(sql(`select count(*) from f2_eval_private.des_exit_scope where day='2026-12-23' and ${extended};`),'0','una vencida no se revive');
 assert.equal(sql(`select (select count(*) from f2_eval_private.des_qa_receipt_scopes where ${extended})||','||(select count(*) from f2_eval_private.des_qa_relation_approvals where ${extended});`),'1,1');
 // Reversión de la continuidad.
 sql(candidate('20261224170000_f2_eval_day_continuity.rollback.sql'));
 seed(1);assert.equal(opened(1,past),'false');assert.equal(sql(`select count(*) from t2.operational_duties where valid_until is null;`),'0');
 console.log('F2_EVAL_DAY_CONTINUITY_PASS');
}finally{
 if(started)run('pg_ctl.exe',['-D',data,'-m','fast','-w','stop'],undefined,'ignore');
 rmSync(dir,{recursive:true,force:true});
}
