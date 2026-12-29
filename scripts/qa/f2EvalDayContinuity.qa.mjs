// Real SQL of the continuity candidates on a throwaway local PostgreSQL, over the installed day opening (FUN-03) and
// synthetic stubs of what it reads. Needs the PostgreSQL binaries (PGBIN). It touches no existing database.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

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
const writeTables=['session_current','des_action_requests','des_close_requests','des_operational_adjustments','des_excess_sources','des_synthetic_ordinary_sources','fun06_captures'];
/** '' when the write is accepted, otherwise the rejection code. */
const write=(n,day,table='session_current')=>{const r=raw(`set session authorization authenticator;set role authenticated;
 select set_config('request.jwt.claims','{"sub":"${u(n)}"}',false) \\g NUL
 select public.stub_write('${table}',${day});`);return r.status===0?'':(r.stderr.match(/EVAL_[A-Z_]+/)?.[0]??r.stderr);};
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
 ${writeTables.slice(1).map(n=>`create table f2_eval_private.${n}(actor uuid,day date);`).join('')}
 create table f2_eval_private.des_exit_scope(actor uuid,day date,expires_at timestamptz not null,revoked_at timestamptz,primary key(actor,day));
 create table f2_eval_private.des_qa_receipt_scopes(day date,expires_at timestamptz);
 alter schema f2_eval_private owner to f2_eval_executor;
 create table f2_eval_private.des_qa_relation_approvals(day date,expires_at timestamptz,state text);
 create table public.sites_of(actor uuid primary key,site_id uuid);
 create function f2_eval_private.capture_site_current(p uuid) returns uuid language sql stable security definer as $$select site_id from public.sites_of where actor=p$$;
 create schema persist07_sales_api;grant usage on schema persist07_sales_api to f2_eval_executor;
 create function persist07_sales_api.can_read_verified_orders() returns boolean language sql stable security definer as $$
  select exists(select 1 from public.profiles where id=(current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid and is_active)$$;
 create function public.f2_commercial_site_scope(date) returns jsonb language sql as $$select '{}'::jsonb$$;
 do $$declare t record;begin for t in select tablename from pg_tables where schemaname='f2_eval_private' loop execute format('alter table f2_eval_private.%I owner to f2_eval_executor',t.tablename);end loop;end$$;
 -- Stands for the operation functions: they write as their owner on behalf of the signed-in person.
 create function public.stub_write(p_table text,p_day date) returns void language plpgsql security definer set search_path='' as $$begin
  execute format('insert into f2_eval_private.%I(actor,day) values($1,$2)',p_table) using (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid,p_day;end$$;
 alter function public.stub_write(text,date) owner to f2_eval_executor;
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
 const level=(n,day)=>sql(`select level from f2_eval_private.day_members where actor='${u(n)}' and day=${day};`);
 seed(1,{level:'supervisor',day:today});assert.equal(opened(1,today),'true');assert.equal(write(1,today),'');assert.equal(level(1,today),'operador','una función rebajada vale desde la siguiente escritura');
 seed(2,{owner:2});assert.equal(opened(2,past),'true');
 assert.equal(level(2,past),'operador','abrir no sube niveles');assert.equal(write(2,`${today}-1`),'');
 // Función revocada o vencida con la jornada abierta: ninguna operación entra, en ninguna de las siete tablas.
 assert.equal(opened(1,today),'true');
 for(const table of writeTables)assert.equal(write(1,today,table),'',table);
 for(const change of [`revoked_at=now()`,`valid_until=now()-interval '1 minute'`]){
  sql(`update t2.operational_duties set ${change} where profile_id='${u(1)}';`);
  for(const table of writeTables)assert.equal(write(1,today,table),'EVAL_DUTY_REVOKED',table);
  assert.equal(left('actor_scope',1,today),'2','la consulta sigue: no se borra nada');
  sql(`update t2.operational_duties set revoked_at=null,valid_until=null where profile_id='${u(1)}';`);
 }
 // Jornada pasada renovada: se consulta, no se modifica; la renovación solo mueve vencimientos.
 const records=()=>sql(writeTables.map(t=>`select '${t}',count(*) from f2_eval_private.${t}`).join(' union all ')+';');
 seed(1);const before=records();assert.equal(opened(1,past),'true');assert.equal(records(),before);
 for(const table of writeTables)assert.equal(write(1,past,table),'EVAL_DAY_READ_ONLY',table);
 assert.equal(write(1,`${today}-1`),'','la de ayer sigue en plazo');assert.equal(write(1,`${today}-2`),'EVAL_DAY_READ_ONLY');assert.equal(write(1,`${today}+3`),'');
 assert.match(raw(`update f2_eval_private.session_current set actor=actor where day=${today};`).stderr,/^$/,'el mantenimiento sin sesión no se bloquea');
 // Autorizaciones explícitas: la salida propia y la evaluación sintética del día mantienen la escritura.
 sql(`insert into f2_eval_private.des_exit_scope values('${u(2)}',${past},now()+interval '1 day',null);`);
 assert.equal(write(2,past),'');assert.equal(write(1,past),'EVAL_DAY_READ_ONLY','la salida de otra persona no abre la jornada');
 sql(`insert into f2_eval_private.des_qa_receipt_scopes values(${past},now()+interval '1 day');`);assert.equal(write(1,past),'');
 sql(`delete from f2_eval_private.des_qa_receipt_scopes;delete from f2_eval_private.des_exit_scope;`);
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
 // Salida y QA: solo las filas autorizadas, sin jornadas nuevas; con filas distintas se detiene sin cambiar nada.
 const at=`timestamptz '2026-12-25 16:00 America/Lima'`,extended=`expires_at=timestamptz '2027-03-25 00:00 America/Lima'`;
 sql(`insert into f2_eval_private.des_exit_scope values('${u(2)}','2026-12-02',${at},null),('${u(2)}','2026-12-24',now()-interval '1 minute',null),('${u(2)}','2026-12-23',now()-interval '1 day',null),('${u(1)}','2026-12-03',${at},null);
  insert into f2_eval_private.des_qa_receipt_scopes values('2026-12-03',${at}),('2026-12-03',${at}),('2026-12-23','infinity');
  insert into f2_eval_private.des_qa_relation_approvals select '2026-12-03',${at},case when n>12 then 'revoked' else 'active' end from generate_series(1,13) n;`);
 assert.match(raw(candidate('20261224172000_f2_eval_qa_0312_90d.sql')).stderr,/CIERRE06_QA_UNEXPECTED 2 12/);
 assert.equal(sql(`select count(*) from f2_eval_private.des_qa_relation_approvals where ${extended};`),'0');
 sql(`insert into f2_eval_private.des_qa_receipt_scopes values('2026-12-03',${at});`);
 sql(candidate('20261224171000_f2_eval_exit_90d.sql'));sql(candidate('20261224172000_f2_eval_qa_0312_90d.sql'));
 assert.equal(sql(`select count(*) from f2_eval_private.des_exit_scope;`),'4','no se crean autorizaciones');
 assert.equal(sql(`select string_agg(day::text,',' order by day) from f2_eval_private.des_exit_scope where ${extended};`),'2026-12-02,2026-12-03,2026-12-24');
 assert.equal(sql(`select (select count(*) from f2_eval_private.des_qa_receipt_scopes where ${extended})||','||(select count(*) from f2_eval_private.des_qa_relation_approvals where ${extended});`),'3,12');
 // Reversión de la continuidad.
 sql(candidate('20261224170000_f2_eval_day_continuity.rollback.sql'));
 seed(1);assert.equal(opened(1,past),'false');assert.equal(sql(`select count(*) from t2.operational_duties where valid_until is null and duty_code like 'T2_%';`),'0');
 assert.equal(sql(`select count(*) from pg_trigger where tgname='f2_eval_0_write_authority';`),'0');assert.equal(write(1,past),'');
 // La intervención única, tal como se ejecutará: un solo archivo, desde el estado anterior.
 sql(`update f2_eval_private.des_qa_receipt_scopes set expires_at=${at} where ${extended};
  update f2_eval_private.des_qa_relation_approvals set expires_at=${at} where ${extended};`);
 const installed=run('psql.exe',['-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',port,'-U','postgres','-d','postgres','-f',fileURLToPath(new URL('../../supabase/candidates/cierre06.install.psql',import.meta.url))]);
 assert.equal(installed.status,0,installed.stderr);
 assert.match(installed.stdout,/funciones sin vencimiento\|2/);assert.match(installed.stdout,/guardas de escritura\|7/);
 console.log('F2_EVAL_DAY_CONTINUITY_PASS');
}finally{
 if(started)run('pg_ctl.exe',['-D',data,'-m','fast','-w','stop'],undefined,'ignore');
 rmSync(dir,{recursive:true,force:true});
}
