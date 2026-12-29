// Real SQL of the candidate on a throwaway local PostgreSQL (own data directory and port), with synthetic stubs of what it reads.
// Needs the PostgreSQL binaries; set PGBIN if they are elsewhere. It touches no existing database.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const bin=process.env.PGBIN??'C:/Program Files/PostgreSQL/18/bin';
const dir=mkdtempSync(join(tmpdir(),'f2-t1-reads-')),data=join(dir,'data'),port=String(20000+Math.floor(Math.random()*20000));
const run=(exe,args,input,stdio)=>spawnSync(join(bin,exe),args,{encoding:'utf8',input,timeout:90_000,stdio});
const raw=sql=>run('psql.exe',['-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',port,'-U','postgres','-d','postgres'],sql);
const sql=text=>{const r=raw(text);assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
const u=n=>`10000000-0000-4000-8000-00000000000${n}`,route=n=>`20000000-0000-4000-8000-00000000000${n}`;
const site='30000000-0000-4000-8000-000000000001',here='40000000-0000-4000-8000-000000000001',there='40000000-0000-4000-8000-000000000002';
const as=(n,day)=>`set session authorization authenticator;set role authenticated;
 select set_config('request.jwt.claims','{"sub":"${u(n)}","session_id":"${u(n)}"}',false) \\g NUL
 select public.f2_eval_sync_t1_reads(date '${day}');`;
const grants=n=>sql(`select coalesce(string_agg(right(route_id::text,1),',' order by route_id),'') from net09_t1_private.route_grants where profile_id='${u(n)}' and revoked_at is null and expires_at>now();`);

let started=false;
try{
 assert.equal(run('initdb.exe',['-D',data,'-U','postgres','--auth=trust','-E','UTF8'],undefined,'ignore').status,0,'initdb');
 assert.equal(run('pg_ctl.exe',['-D',data,'-o',`-p ${port} -h 127.0.0.1 -c lc_messages=C`,'-l',join(dir,'server.log'),'-w','start'],undefined,'ignore').status,0,'pg_ctl start');
 started=true;
 sql(`create role authenticated nologin;create role anon nologin;create role service_role nologin;
 create role authenticator login noinherit;grant authenticated,anon to authenticator;
 create schema auth;create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
 create function auth.jwt() returns jsonb language sql stable as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
 create table public.profiles(id uuid primary key,is_active boolean,role text);
 create table public.site_destinations(destination_id uuid primary key,site_id uuid);
 create table public.routes(id uuid primary key,purchase_order_id uuid,destination_id uuid,route_date date);
 create schema f2_eval_private;create table f2_eval_private.actor_scope(actor uuid,day date,expires_at timestamptz,revoked_at timestamptz,primary key(actor,day));
 create function f2_eval_private.capture_site_current(uuid) returns uuid language sql stable as $$select '${site}'::uuid$$;
 create table public.duties(actor uuid primary key);
 create function public.f2_t2_duty_holders() returns table(actor uuid,level text) language sql stable as $$select actor,'operador' from public.duties$$;
 create schema net09_t1_private;create table net09_t1_private.route_grants(profile_id uuid,route_id uuid,purchase_order_id uuid not null,expires_at timestamptz,revoked_at timestamptz,primary key(profile_id,route_id));
 grant usage on schema public to authenticated,anon;
 insert into public.profiles values('${u(1)}',true,'administrator'),('${u(2)}',true,'net09_viewer'),('${u(3)}',true,'buyer'),('${u(4)}',true,'administrator');
 insert into auth.sessions select id,id,null from public.profiles;
 insert into public.duties values('${u(1)}'),('${u(2)}'),('${u(3)}');
 insert into public.site_destinations values('${here}','${site}');
 insert into public.routes values('${route(1)}','${route(1)}','${here}','2026-12-03'),('${route(2)}','${route(2)}','${here}','2026-12-03'),
  ('${route(3)}','${route(3)}','${there}','2026-12-03'),('${route(4)}','${route(4)}','${here}','2026-12-04'),('${route(5)}','${route(5)}','${here}','2026-12-03');
 insert into f2_eval_private.actor_scope values('${u(1)}','2026-12-03',now()+interval '1 day',null),('${u(3)}','2026-12-03',now()+interval '1 day',null),('${u(4)}','2026-12-03',now()+interval '1 day',null);
 insert into net09_t1_private.route_grants values('${u(1)}','${route(1)}','${route(1)}',now()-interval '1 day',null),('${u(1)}','${route(5)}','${route(5)}',now()+interval '1 day',now());`);
 const candidate=readFileSync(new URL('../../supabase/candidates/20261224100000_f2_eval_t1_site_day_reads.sql',import.meta.url),'utf8');
 sql(candidate);
 // Instalar concede lo ya autorizado: renueva la vencida, respeta la revocada y deja fuera otra sede, otra fecha, otro rol y quien no tiene función.
 assert.equal(grants(1),'1,2');assert.equal(grants(2),'');assert.equal(grants(3),'');assert.equal(grants(4),'');
 assert.equal(sql(`select count(*) from net09_t1_private.route_grants g join f2_eval_private.actor_scope a on a.actor=g.profile_id and a.expires_at=g.expires_at where g.profile_id='${u(1)}' and g.revoked_at is null;`),'2','vence con la autorización de la jornada');
 assert.equal(sql(as(1,'2026-12-03')),'0','repetir no cambia nada');
 assert.equal(sql(as(1,'2026-12-04')),'0','sin jornada autorizada no concede');
 assert.equal(sql(as(2,'2026-12-03')),'0');
 sql(`insert into f2_eval_private.actor_scope values('${u(2)}','2026-12-03',now()+interval '2 hours',null);`);
 assert.equal(sql(as(2,'2026-12-03')),'3','las tres rutas de la sede');assert.equal(grants(2),'1,2,5');
 sql(`update f2_eval_private.actor_scope set revoked_at=now() where actor='${u(2)}';insert into public.routes values('${route(6)}','${route(6)}','${here}','2026-12-03');`);
 assert.equal(sql(as(2,'2026-12-03')),'0','jornada revocada no agrega rutas nuevas');
 assert.equal(sql(as(1,'2026-12-03')),'1','una ruta nueva del día entra al volver a consultar');
 assert.equal(sql(as(3,'2026-12-03')),'0','rol sin lectura T1');assert.equal(sql(as(4,'2026-12-03')),'0','sin función T2');
 // Fronteras: sin sesión vigente, sin ser authenticated, y la función interna no se puede llamar.
 sql(`update auth.sessions set not_after=now()-interval '1 minute' where id='${u(1)}';`);
 assert.match(raw(as(1,'2026-12-03')).stderr,/T1_READ_DENIED/);
 assert.match(raw(`set role anon;select public.f2_eval_sync_t1_reads('2026-12-03');`).stderr,/permission denied/);
 assert.match(raw(`set role authenticated;select net09_t1_private.grant_site_day_reads('${u(1)}','2026-12-03');`).stderr,/permission denied/);
 // La pantalla abre la jornada antes de pedir la lectura, y un fallo de apertura no impide consultar.
{const {syncT1Reads}=await import('../../src/f2Live/syncT1Reads.ts');const calls=[];
 await syncT1Reads({rpc:async name=>{calls.push(name);if(name==='f2_eval_ensure_day')throw Error('denied');}},'2026-12-24',true);
 assert.deepEqual(calls,['f2_eval_ensure_day','f2_eval_sync_t1_reads']);calls.length=0;
 await syncT1Reads({rpc:async name=>{calls.push(name);}},'2026-12-24');assert.deepEqual(calls,['f2_eval_sync_t1_reads']);}
console.log('F2_T1_SITE_DAY_READS_PASS');
}finally{
 if(started)run('pg_ctl.exe',['-D',data,'-m','fast','-w','stop'],undefined,'ignore');
 rmSync(dir,{recursive:true,force:true});
}
