// AVZ-INT-04: certifies the DES candidates on the managed topology: `postgres` without superuser, private helpers
// restricted and T2 inventory under FORCE RLS. Synthetic data only; drops and recreates the target database.
// Use a disposable local cluster whose superuser is NOT named postgres, e.g. `initdb -U supabase_admin -A trust`.
// PGHOST=127.0.0.1 PGPORT=... PGUSER=supabase_admin PGDATABASE=f56_synthetic PES_ALLOW_DESTRUCTIVE_SYNTHETIC_TEST=1
// PES_PSQL=<psql> node tests/f56a1/f2_des_hosted_topology.mjs
// Also runs against a disposable supabase/postgres:17.6 container, which already has the platform roles.
// --destination: only what tomorrow's installation adds over the certified chain (236000 already there, delivery chain).
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {DES_ORDER,RUT_ORDER,desCandidate,installDes,installRut} from '../../scripts/ops/f2DesInstall.mjs';

const {PGHOST,PGDATABASE:db='',PGUSER:admin,PES_PSQL:psql='psql',PES_ALLOW_DESTRUCTIVE_SYNTHETIC_TEST:allow}=process.env;
if(PGHOST!=='127.0.0.1'||!/^[a-z0-9_]*synthetic[a-z0-9_]*$/.test(db)||allow!=='1'||!admin||admin==='postgres')throw new Error('Refused: needs a disposable local synthetic cluster (see header).');
const root=resolve(import.meta.dirname,'../..').replaceAll('\\','/'),tests=root+'/tests/f56a1/';
const work=mkdtempSync(join(tmpdir(),'des-hosted-'));
const read=file=>readFileSync(file,'utf8').replaceAll('\r\n','\n');
function run(args,{user=admin,database=db,expect=true}={}){
 const r=spawnSync(psql,['-X','-q','-v','ON_ERROR_STOP=1','-U',user,'-d',database,...args],{encoding:'utf8',timeout:100_000});
 const out=(r.stdout??'')+(r.stderr??'');
 if(expect&&r.status!==0)throw new Error(args.join(' ').slice(0,200)+'\n'+(out.split('\n').filter(l=>/ERROR|FATAL|DETAIL|CONTEXT|error:/.test(l)).join('\n')||out.slice(-600)+' status='+r.status));
 return out;
}
const sql=(text,options)=>run(['-c',text],options);
function file(text,options){const path=join(work,'step.sql');writeFileSync(path,text);return run(['-f',path],options);}

const order=DES_ORDER,candidate=desCandidate;
const install=()=>order.forEach(v=>run(['-f',candidate(v)],{user:'postgres'}));

function fresh({installed=true}={}){
 const platform=['anon','authenticated','authenticator','service_role','aveliza_net09_reader'];
 sql(`drop database if exists ${db} with (force)`,{database:'postgres'});
 sql(`do $$begin if not exists(select 1 from pg_roles where rolname='postgres') then create role postgres login nosuperuser createrole createdb bypassrls replication; end if;
  if (select rolsuper from pg_roles where rolname='postgres') then raise exception 'postgres must not be superuser'; end if; end$$`,{database:'postgres'});
 for(const role of ['f2_des_install_window','f2_eval_executor'])sql(`drop role if exists ${role}`,{database:'postgres'});
 for(const role of platform)sql(`do $$begin if not exists(select 1 from pg_roles where rolname='${role}') then create role ${role} nologin; end if;
  if not pg_has_role('postgres','${role}','MEMBER') then grant ${role} to postgres with admin true, set true, inherit false; end if; end$$`,{database:'postgres'});
 sql(`create database ${db} owner postgres`,{database:'postgres'});
 // Base fixture: platform objects and candidates as hosted `postgres`, seed rows as the cluster admin.
 let base=read(tests+'f2_truck_confirmation.sql').replaceAll('\\ir ../../',`\\ir ${root}/`);
 // supabase/postgres 17.6.1.147 (supautils) segfaults on a literal `GRANT ... TO current_user` from `postgres`.
 // Some already-installed base candidates contain it, so the harness applies a copy naming the same role.
 base=base.replace(/^\\ir (.+)$/gm,(line,path)=>{const original=read(path),safe=original.replace(/^(grant \w+ )to current_user\b/gim,'$1to postgres');
  if(safe===original)return line;const copy=join(work,path.split('/').at(-1));writeFileSync(copy,safe);return '\\ir '+copy.replaceAll('\\','/');});
 const owner='alter function net09_t1_private.route_supply(uuid,integer) owner to aveliza_net09_reader;';
 if(!base.includes(owner))throw new Error('Base fixture changed.');
 base=base.replace(owner,`\\c - ${admin}\n${owner}\n\\c - postgres\n`);
 const seed=base.indexOf('\n',base.lastIndexOf('\\ir '))+1;
 file(`\\c - postgres\n${base.slice(0,seed)}\\c - ${admin}\n${base.slice(seed)}`);
 const fixture=spawnSync(process.execPath,[tests+'f2_des_availability_fixture.mjs'],{encoding:'utf8',env:{...process.env,PGUSER:'postgres'},timeout:100_000});
 if(fixture.status!==0)throw new Error(fixture.stderr);
 // Observed destination: T2 inventory with FORCE RLS, no policies and only the owner ACL.
 sql(`do $$declare t text;begin for t in select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='t2' and c.relkind='r' loop
  execute format('alter table t2.%I enable row level security',t); execute format('alter table t2.%I force row level security',t);
  execute format('revoke all on t2.%I from public,anon,authenticated,service_role',t); end loop; end$$`);
 sql(`grant usage on schema auth to authenticated;
  create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$select auth.uid()='70000000-0000-4000-8000-000000000001'::uuid$$`);
 // Site tables as read on the destination: RLS on, policies only for authenticated.
 sql(`alter table public.sites add column if not exists created_at timestamptz not null default now();
  grant select,insert,update on public.sites,public.site_users to authenticated;
  alter table public.sites enable row level security; alter table public.site_users enable row level security;
  create policy site_users_read on public.site_users for select to authenticated using(public.is_admin() or profile_id=auth.uid());
  create policy site_users_write on public.site_users for all to authenticated using(public.is_admin()) with check(public.is_admin());
  create policy sites_read on public.sites for select to authenticated using(public.is_admin() or id=(select u.site_id from public.site_users u where u.profile_id=auth.uid()));
  create policy sites_write on public.sites for all to authenticated using(public.is_admin()) with check(public.is_admin())`);
 // The destination already has the session_save conflict fix.
 run(['-f',candidate('20261222236000')],{user:'postgres'});
 if(installed){install();
  assert.equal(run(['-A','-t','-c',"select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','f2_eval_private') and p.prosrc like '%40001%'"]).trim(),'0','a conflict would still be retried by PostgREST');}
}
// Existing tests without their own \ir lines: the chain is already installed.
function test(name,{user}={}){
 let text=read(tests+name+'.sql').split('\n').filter(l=>!l.startsWith('\\ir ')&&!l.startsWith('create function public.is_admin()')).join('\n');
 if(name==='f2_des_load_close')text=text.replace('\\set ON_ERROR_STOP on','\\set ON_ERROR_STOP on\ndelete from public.f2_driver_vehicle_assignments;');
 const out=file(text,{user});
 console.log('  ok',name,(out.match(/[A-Z0-9_]+_PASS/g)??[]).join(' '));
}
const chain=()=>{fresh();['f2_confirmed_capture','f2_independent_masters','f2_des_load_close','f2_des_differences'].forEach(n=>test(n));};
const helpers=()=>file(read(tests+'f2_des_ordinary_binding.sql').split('\n').filter(l=>/^create or replace function public\.des_test_(bind|module)\(/.test(l)).join('\n')
 +'\ngrant execute on function public.des_test_bind(int,text,uuid),public.des_test_module(int) to authenticated;');

// Everything that grants: memberships that can do something, roles, and schema, relation and function ACLs.
const snapshot=()=>run(['-A','-t','-c',`select 'member '||r.rolname||'>'||u.rolname||' '||m.admin_option||m.inherit_option||m.set_option from pg_auth_members m join pg_roles r on r.oid=m.roleid join pg_roles u on u.oid=m.member where m.admin_option or m.inherit_option or m.set_option
 union all select 'role '||rolname||' '||rolsuper||rolcreaterole||rolbypassrls||rolcanlogin from pg_roles
 union all select 'schema '||nspname||' '||coalesce(nspacl::text,'') from pg_namespace where nspname not like 'pg%'
 union all select 'relation '||n.nspname||'.'||c.relname||' '||pg_get_userbyid(c.relowner)||' '||coalesce(c.relacl::text,'') from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','t2','f2_eval_private','auth')
 union all select 'function '||p.oid::regprocedure||' '||pg_get_userbyid(p.proowner)||' '||coalesce(p.proacl::text,'')||' '||md5(p.prosrc) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','f2_eval_private')
 union all select 'policy '||schemaname||'.'||tablename||' '||policyname from pg_policies
 union all select 'trigger '||tgrelid::regclass||' '||tgname from pg_trigger where not tgisinternal order by 1`]);
const residue=()=>run(['-A','-t','-c',`select concat_ws(' ',to_regrole('f2_des_install_window')::text,pg_has_role('postgres','f2_eval_executor','USAGE'),pg_has_role('postgres','f2_eval_executor','SET'),has_schema_privilege('f2_eval_executor','public','CREATE'))`]).trim();
const apply=failAt=>path=>{
 if(failAt&&path===candidate(failAt)){const copy=join(work,'fail.sql'),text=read(path),at=text.lastIndexOf('commit;');assert.ok(at>0);writeFileSync(copy,text.slice(0,at)+'select 1/0;\n'+text.slice(at));path=copy;}
 run(['-f',path],{user:'postgres'});};
function destination(){
 const saveMd5=()=>run(['-A','-t','-c',"select md5(pg_get_functiondef('public.f2_eval_session_save(date,bigint,uuid,jsonb)'::regprocedure))"]).trim();
 // Functions the currently published application calls: they must survive with the same signature and grant.
 const published=()=>run(['-A','-t','-c',`select p.oid::regprocedure||' '||has_function_privilege('authenticated',p.oid,'execute') from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in
  ('f2_eval_days','f2_eval_day_shared','f2_eval_session_load','f2_eval_session_receipt','f2_eval_session_save','f2_eval_truck_status','f2_inventory_balance','f2_inventory_post') order by 1`]).trim().split(/\r?\n/);
 fresh({installed:false});
 const start=snapshot(),before=published();
 for(const version of DES_ORDER){
  assert.throws(()=>installDes(apply(version)),new RegExp(`DES_INSTALL_FAILED at ${version}\\. Everything applied`));
  assert.equal(snapshot(),start,'residue after failing at '+version);assert.equal(residue(),'f f f');
 }
 console.log('  ok failure at each of the',DES_ORDER.length,'DES candidates restores the 236000-only state and permissions');
 installDes(apply());assert.equal(residue(),'f f f');const des=snapshot();assert.notEqual(des,start);
 // 20261222140000 patches session_save on purpose (accredited excess); the 236000 conflict status has to survive it.
 const save=run(['-A','-t','-c',"select prosrc from pg_proc where oid='public.f2_eval_session_save(date,bigint,uuid,jsonb)'::regprocedure"]);
 assert.ok(!save.includes("errcode='40001'")&&save.includes("errcode='PT409'")&&save.includes('des_capture_excess_valid'),'save function lost the conflict fix');
 const saved=saveMd5();console.log('  ok DES chain over 236000: conflict fix preserved in session_save, window closed');
 for(const version of RUT_ORDER){
  assert.throws(()=>installRut(apply(version)),new RegExp(`RUT_INSTALL_FAILED at ${version}\\. Everything applied`));
  const now=snapshot();
  if(now!==des){const a=new Set(des.split(/\r?\n/)),b=new Set(now.split(/\r?\n/));
   assert.fail('residue after failing at '+version+'\nmissing: '+[...a].filter(x=>!b.has(x)).join(' | ')+'\nextra: '+[...b].filter(x=>!a.has(x)).join(' | '));}
  assert.equal(residue(),'f f f');
 }
 console.log('  ok failure at each of the',RUT_ORDER.length,'delivery candidates restores the DES-only state and permissions');
 installRut(apply());assert.equal(residue(),'f f f');assert.equal(saveMd5(),saved);
 const after=published();for(const line of before)assert.ok(after.includes(line),'published function changed: '+line);
 assert.equal(run(['-A','-t','-c',"select to_regprocedure('public.f2_rut_mark_unattended(date,text,text,uuid,text,timestamptz)') is not null"]).trim(),'t');
 console.log('  ok delivery chain with the unattended stop installed;',before.length,'functions of the published application keep signature and grant; no transient permission left');
 const full=snapshot();
 for(const v of [...RUT_ORDER].reverse())run(['-f',candidate(v,true)],{user:'postgres'});
 assert.equal(snapshot(),des);installRut(apply());assert.equal(snapshot(),full);
 console.log('  ok empty delivery chain reverts to the DES-only state and installs again');
 console.log('DES_DESTINATION_PASS server '+sql('show server_version').match(/\d+\.\d+/)?.[0]);
}

try{
 if(!process.argv.includes('--destination')){
 console.log('access matrix, availability, ordinary coverage, bindings read');chain();
 for(const n of ['f2_des_hosted_access','f2_des_synthetic_availability','f2_des_ordinary_binding','f2_des_ordinary_split','f2_des_synthetic_bindings_read'])test(n);
 console.log('ticket guard and consumption at departure');chain();test('f2_des_synthetic_availability');helpers();test('f2_des_ticket_source_guard');test('f2_des_coverage_consumed');
 console.log('commitments per source');chain();test('f2_des_synthetic_commitments');
 console.log('races on reservations, commitments and departure');
 const race=name=>{const r=spawnSync(process.execPath,[tests+name+'.mjs'],{cwd:root,encoding:'utf8',env:{...process.env,PGUSER:admin},timeout:120_000});
  if(r.status!==0)throw new Error(name+'\n'+(r.stderr??'').split('\n').filter(l=>!/^\s+at /.test(l)).join('\n').slice(0,1500));console.log('  ok',name,(r.stdout.match(/[A-Z0-9_]+_PASS/g)??[]).join(' '));};
 const before=(...names)=>{chain();names.forEach(n=>test(n));};
 fresh();['f2_confirmed_capture','f2_independent_masters','f2_des_load_close'].forEach(n=>test(n));race('f2_des_close_race');
 before('f2_des_synthetic_availability');race('f2_des_availability_race');
 before('f2_des_synthetic_availability');race('f2_des_ordinary_binding_race');
 before('f2_des_synthetic_availability');race('f2_des_synthetic_consumption_race');
 before();race('f2_des_ticket_action_race');
 before();race('f2_des_exit_race');
 before();race('f2_des_commitment_race');
 console.log('QA source provisioning as hosted postgres inside a reopened window');chain();
 run(['-f',candidate('20261219000000')],{user:'postgres'});test('f2_des_qa_provision',{user:'postgres'});run(['-f',candidate('20261219000000',true)],{user:'postgres'});
 console.log('ticket and departure, excess to departure, consumption');
 chain();test('f2_des_ticket_exit');
 chain();test('f2_des_synthetic_availability');test('f2_des_excess_departure');
 chain();test('f2_des_synthetic_availability');test('f2_des_synthetic_consumption');
 console.log('ordinary ticket and departure (predates the closed-list and ticket-source guards)');chain();test('f2_des_synthetic_availability');helpers();
 sql(`grant execute on all functions in schema public to authenticated; insert into f2_eval_private.des_ticket_modules values('5a000000-0000-4000-8000-000000000001','A','M1',true) on conflict(site_id,module_code) do update set active=true`);
 test('f2_des_ordinary_ticket_departure');
 console.log('install window: nothing left behind on success or on any failure');fresh({installed:false});
 const baseline=snapshot();assert.equal(residue(),'f f f');
 for(const version of order){
  assert.throws(()=>installDes(apply(version)),new RegExp(`DES_INSTALL_FAILED at ${version}\\. Everything applied`));
  assert.equal(snapshot(),baseline,'residue after failing at '+version);
 }
 console.log('  ok failure at each of the',order.length,'candidates leaves the starting permissions');
 // A rollback that cannot run either: the window and the schema permission are still closed.
 assert.throws(()=>installDes(path=>{if(path===candidate('20261222150000',true))throw new Error('rollback unavailable');apply('20261222160000')(path);}),/Rollback incomplete at: 20261222150000\./);
 assert.equal(residue(),'f f f');console.log('  ok an incomplete rollback still closes the window');
 fresh({installed:false});installDes(apply());assert.equal(residue(),'f f f');console.log('  ok successful installation closes the window');
 console.log('rollback and reinstall as hosted postgres');
 // 20261219000000 is closed last: 20261222240000's rollback reopens the window for the earlier ones.
 for(const v of [...order].reverse())run(['-f',candidate(v,true)],{user:'postgres'});
 install();
 console.log('DES_HOSTED_TOPOLOGY_PASS server '+sql('show server_version').match(/\d+\.\d+/)?.[0]);
 }
 destination();
}finally{rmSync(work,{recursive:true,force:true});}
