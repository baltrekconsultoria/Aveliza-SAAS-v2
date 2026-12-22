// AVZ-INT-04: certifies the DES candidates on the managed topology: `postgres` without superuser, private helpers
// restricted and T2 inventory under FORCE RLS. Synthetic data only; drops and recreates the target database.
// Use a disposable local cluster whose superuser is NOT named postgres, e.g. `initdb -U supabase_admin -A trust`.
// PGHOST=127.0.0.1 PGPORT=... PGUSER=supabase_admin PGDATABASE=f56_synthetic PES_ALLOW_DESTRUCTIVE_SYNTHETIC_TEST=1
// PES_PSQL=<psql> node tests/f56a1/f2_des_hosted_topology.mjs      (SITE_RLS=1 adds RLS on sites and site_users)
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const {PGHOST,PGDATABASE:db='',PGUSER:admin,PES_PSQL:psql='psql',PES_ALLOW_DESTRUCTIVE_SYNTHETIC_TEST:allow,SITE_RLS}=process.env;
if(PGHOST!=='127.0.0.1'||!/^[a-z0-9_]*synthetic[a-z0-9_]*$/.test(db)||allow!=='1'||!admin||admin==='postgres')throw new Error('Refused: needs a disposable local synthetic cluster (see header).');
const root=resolve(import.meta.dirname,'../..').replaceAll('\\','/'),tests=root+'/tests/f56a1/',candidates=root+'/supabase/candidates/';
const work=mkdtempSync(join(tmpdir(),'des-hosted-'));
const read=file=>readFileSync(file,'utf8').replaceAll('\r\n','\n');
function run(args,{user=admin,database=db,expect=true}={}){
 const r=spawnSync(psql,['-X','-q','-v','ON_ERROR_STOP=1','-U',user,'-d',database,...args],{encoding:'utf8',timeout:100_000});
 const out=(r.stdout??'')+(r.stderr??'');
 if(expect&&r.status!==0)throw new Error(args.join(' ').slice(0,200)+'\n'+out.split('\n').filter(l=>/ERROR|DETAIL|CONTEXT/.test(l)).join('\n'));
 return out;
}
const sql=(text,options)=>run(['-c',text],options);
function file(text,options){const path=join(work,'step.sql');writeFileSync(path,text);return run(['-f',path],options);}

const order=['20261219000000','20261219100000','20261221100000','20261221110000','20261222130000','20261222140000','20261222120000','20261222150000','20261222160000',
 '20261222170000','20261222180000','20261222190000','20261222200000','20261222210000','20261222220000','20261222230000','20261222235000','20261222240000'];
const names=readdirSync(candidates);
const candidate=(version,rollback=false)=>candidates+names.find(n=>n.startsWith(version+'_')&&!n.includes('.verify')&&n.endsWith('.rollback.sql')===rollback);
const install=()=>order.forEach(v=>run(['-f',candidate(v)],{user:'postgres'}));

function fresh(){
 const platform=['anon','authenticated','authenticator','service_role','aveliza_net09_reader'];
 sql(`drop database if exists ${db} with (force)`,{database:'postgres'});
 sql(`do $$begin if not exists(select 1 from pg_roles where rolname='postgres') then create role postgres login nosuperuser createrole createdb bypassrls replication; end if;
  if (select rolsuper from pg_roles where rolname='postgres') then raise exception 'postgres must not be superuser'; end if; end$$`,{database:'postgres'});
 for(const role of ['f2_des_install_window','f2_eval_executor',...platform])sql(`drop role if exists ${role}`,{database:'postgres'});
 for(const role of platform)sql(`create role ${role} nologin; grant ${role} to postgres with admin true, set true, inherit false`,{database:'postgres'});
 sql(`create database ${db} owner postgres`,{database:'postgres'});
 // Base fixture: platform objects and candidates as hosted `postgres`, seed rows as the cluster admin.
 let base=read(tests+'f2_truck_confirmation.sql').replaceAll('\\ir ../../',`\\ir ${root}/`);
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
 sql(`grant select,update on public.sites to authenticated; grant usage on schema auth to authenticated;
  create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$select auth.uid()='70000000-0000-4000-8000-000000000001'::uuid$$`);
 if(SITE_RLS)for(const t of ['sites','site_users'])sql(`alter table public.${t} enable row level security; create policy test_api on public.${t} to authenticated using(true) with check(true)`);
 install();
}
// Existing tests without their own \ir lines: the chain is already installed.
function test(name,{user,off=[]}={}){
 let text=read(tests+name+'.sql').split('\n').filter(l=>!l.startsWith('\\ir ')&&!l.startsWith('create function public.is_admin()')).join('\n');
 if(name==='f2_des_load_close')text=text.replace('\\set ON_ERROR_STOP on','\\set ON_ERROR_STOP on\ndelete from public.f2_driver_vehicle_assignments;');
 const trigger=(state,list)=>list.forEach(t=>sql(`alter table f2_eval_private.session_current ${state} trigger ${t}`));
 trigger('disable',off);
 const out=file(text,{user});
 trigger('enable',off);
 console.log('  ok',name,(out.match(/[A-Z0-9_]+_PASS/g)??[]).join(' '));
}
const chain=()=>{fresh();['f2_confirmed_capture','f2_independent_masters','f2_des_load_close','f2_des_differences'].forEach(n=>test(n));};
const helpers=()=>file(read(tests+'f2_des_ordinary_binding.sql').split('\n').filter(l=>/^create or replace function public\.des_test_(bind|module)\(/.test(l)).join('\n')
 +'\ngrant execute on function public.des_test_bind(int,text,uuid),public.des_test_module(int) to authenticated;');

try{
 console.log('access matrix, availability, ordinary coverage, bindings read');chain();
 for(const n of ['f2_des_hosted_access','f2_des_synthetic_availability','f2_des_ordinary_binding','f2_des_ordinary_split','f2_des_synthetic_bindings_read'])test(n);
 console.log('ticket guard and consumption at departure');chain();test('f2_des_synthetic_availability');helpers();test('f2_des_ticket_source_guard');test('f2_des_coverage_consumed');
 console.log('commitments per source');chain();test('f2_des_synthetic_commitments');
 console.log('QA source provisioning as hosted postgres inside a reopened window');chain();
 run(['-f',candidate('20261219000000')],{user:'postgres'});test('f2_des_qa_provision',{user:'postgres'});run(['-f',candidate('20261219000000',true)],{user:'postgres'});
 console.log('ordinary ticket and departure (predates the closed-list and ticket-source guards)');chain();test('f2_des_synthetic_availability');helpers();
 sql(`grant execute on all functions in schema public to authenticated; insert into f2_eval_private.des_ticket_modules values('5a000000-0000-4000-8000-000000000001','A','M1',true) on conflict(site_id,module_code) do update set active=true`);
 test('f2_des_ordinary_ticket_departure',{off:['f2_eval_c_des_list_closed','f2_eval_d_des_ticket_source']});
 console.log('rollback and reinstall as hosted postgres');fresh();
 // 20261219000000 is closed last: 20261222240000's rollback reopens the window for the earlier ones.
 for(const v of [...order].reverse())run(['-f',candidate(v,true)],{user:'postgres'});
 install();
 console.log('DES_HOSTED_TOPOLOGY_PASS'+(SITE_RLS?' (site RLS)':''));
}finally{rmSync(work,{recursive:true,force:true});}
