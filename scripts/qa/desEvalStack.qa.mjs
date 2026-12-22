// AVZ-INT-04B: connected DES walkthrough on a throwaway local stack: supabase/postgres (destination version),
// real Supabase Auth and PostgREST, synthetic data only. No hosted project, SharePoint, T1 or hardware.
// Needs Docker with the images below. Everything it creates is removed at the end.
// node scripts/qa/desEvalStack.qa.mjs
// --installed: only what the hosted project runs today plus the conflict-status candidate.
// --serve: keeps the stack up with the application screens (see desStack/serve.mjs); DES_DEMO_MINUTES limits it.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHmac,randomBytes,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {parseReport,provisionScript} from '../ops/f2DesQaProvision.mjs';
import {desCandidate,installDes} from '../ops/f2DesInstall.mjs';

const images={db:'public.ecr.aws/supabase/postgres:17.6.1.147',auth:'public.ecr.aws/supabase/gotrue:v2.193.1',rest:'public.ecr.aws/supabase/postgrest:v14.5'};
const run=`des-eval-${randomBytes(4).toString('hex')}`,net=`${run}-net`,db=`${run}-db`,auth=`${run}-auth`,rest=`${run}-rest`;
const root=resolve(import.meta.dirname,'../..'),read=path=>readFileSync(resolve(root,path),'utf8').replaceAll('\r\n','\n');
// Random per run and never written to disk or printed.
const password=randomBytes(24).toString('hex'),secret=randomBytes(32).toString('hex'),userPassword=randomBytes(24).toString('hex');

function docker(args,{input,expect=true,timeout=120_000}={}){
 const r=spawnSync('docker',args,{encoding:'utf8',input,timeout});
 if(expect&&r.status!==0)throw new Error(`docker ${args[0]} failed: ${(r.stderr||String(r.error)).slice(-900)}`);
 return (r.stdout??'').trim();
}
const psql=(text,user='supabase_admin')=>docker(['exec','-i','-e',`PGPASSWORD=${password}`,db,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-U',user,'-d','postgres'],{input:text});
const until=async(what,check)=>{for(let i=0;i<90;i++){try{if(await check())return;}catch{}await sleep(1000);}throw new Error(`Timed out waiting for ${what}.`);};
const port=(name,inner)=>docker(['port',name,String(inner)]).split('\n')[0].split(':').at(-1);

function sign(claims){
 const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url'),body=`${enc({alg:'HS256',typ:'JWT'})}.${enc(claims)}`;
 return `${body}.${createHmac('sha256',secret).update(body).digest('base64url')}`;
}
let authUrl,restUrl;
const http=async(url,{method='POST',body,token}={})=>{
 const r=await fetch(url,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(15_000)}).catch(cause=>{throw new Error(`${method} ${new URL(url).pathname}: ${cause.name}`,{cause});});
 const text=await r.text();let data=null;try{data=JSON.parse(text);}catch{}
 return {status:r.status,data};
};
const rpc=(name,args,token)=>http(`${restUrl}/rpc/${name}`,{body:args,token});
const ok=async promise=>{const r=await promise;assert.equal(r.status,200,JSON.stringify(r.data));return r.data;};
const refused=async(promise,code)=>{const r=await promise;assert.ok(r.status>=400&&r.status<500,`expected a refusal, got ${r.status} ${JSON.stringify(r.data)}`);if(code)assert.equal(r.data?.message,code,JSON.stringify(r.data));};
const installedOnly=process.argv.includes('--installed');
// md5 of pg_get_functiondef(f2_eval_session_save) on the hosted project before and after 20261222236000.
const HOSTED={before:'912633aa410e443784e88b541bcbd67c',after:'c2f3361016a32afd6165c499f6eeb750'};
const saveMd5=()=>psql(`select md5(pg_get_functiondef('public.f2_eval_session_save(date,bigint,uuid,jsonb)'::regprocedure));`);
const step=text=>console.log('  ok',text);

const uid=n=>`70000000-0000-4000-8000-00000000000${n}`,email=n=>`qa${n}@des-eval.test`,day='2026-12-01';
const SITE='5a000000-0000-4000-8000-000000000001',TRUCK='90000000-0000-4000-8000-000000000001',DRIVER='91000000-0000-4000-8000-000000000001';
const BUCKET='b7000000-0000-4000-8000-000000000001';
const login=async n=>(await ok(http(`${authUrl}/token?grant_type=password`,{body:{email:email(n),password:userPassword}}))).access_token;

async function platform(){
 docker(['network','create',net]);
 docker(['run','-d','--rm','--name',db,'--network',net,'-e',`POSTGRES_PASSWORD=${password}`,images.db]);
 // The image restarts once while initialising: ask over TCP and require two consecutive answers.
 let answers=0;
 await until('database',()=>{answers=psql('select 1;')==='1'?answers+1:0;return answers>=3;});
 psql(`alter role supabase_auth_admin with login password '${password}';alter role authenticator with login password '${password}';`);
 docker(['run','-d','--rm','--name',auth,'--network',net,'-p','127.0.0.1::9999',
  '-e','GOTRUE_DB_DRIVER=postgres','-e',`GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin:${password}@${db}:5432/postgres`,
  '-e','GOTRUE_API_HOST=0.0.0.0','-e','GOTRUE_API_PORT=9999','-e','API_EXTERNAL_URL=http://127.0.0.1','-e','GOTRUE_SITE_URL=http://127.0.0.1',
  '-e',`GOTRUE_JWT_SECRET=${secret}`,'-e','GOTRUE_JWT_AUD=authenticated','-e','GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated','-e','GOTRUE_JWT_ADMIN_ROLES=service_role',
  '-e','GOTRUE_DISABLE_SIGNUP=true','-e','GOTRUE_EXTERNAL_EMAIL_ENABLED=true','-e','GOTRUE_MAILER_AUTOCONFIRM=true',images.auth]);
 authUrl=`http://127.0.0.1:${port(auth,9999)}`;
 await until('auth',async()=>(await http(`${authUrl}/health`,{method:'GET'})).status===200);
}

function schema(){
 // Base fixture of the existing tests, applied by `postgres` as on the destination, over the real auth schema.
 let base=read('tests/f56a1/f2_truck_confirmation.sql')
  .replace(/^create schema auth;$|^create table auth\..*$|^create function auth\..*$|^insert into auth\.sessions.*$/gm,'');
 base=base.replace(/^\\ir \.\.\/\.\.\/(.+)$/gm,(_,path)=>read(path).replace(/^(grant \w+ )to current_user\b/gim,'$1to postgres'));
 const owner='alter function net09_t1_private.route_supply(uuid,integer) owner to aveliza_net09_reader;';
 assert.ok(base.includes(owner),'Base fixture changed.');
 base=base.replace(owner,`\\c - supabase_admin\n${owner}\n\\c - postgres\n`);
 const seed=base.indexOf('-- Personas sinteticas');assert.ok(seed>0);
 psql(`do $$declare r text;begin foreach r in array array['aveliza_net09_reader'] loop
   if not exists(select 1 from pg_roles where rolname=r) then execute format('create role %I nologin noinherit',r);end if;
   execute format('grant %I to postgres with admin true, set true, inherit false',r);end loop;end$$;`);
 // Only the seed rows: the rest of that file is its own test.
 const limits=base.indexOf('select public.f2_eval_record_order_limits(',seed),end=base.indexOf('from generate_series(1,7) n;',limits)+'from generate_series(1,7) n;'.length;assert.ok(limits>seed&&end>limits);
 psql(`\\c - postgres\n${base.slice(0,seed)}\\c - supabase_admin\n${base.slice(seed,end)}`);
 // Same three T2 tables the existing availability fixture reuses, with FORCE RLS and only the owner ACL.
 const migration=read('supabase/migrations/20261124181241_t2_int04_a1_schema_only.sql');
 const table=name=>{const start=migration.indexOf(`CREATE TABLE t2.${name} (`),end=migration.indexOf('\n);',start);assert.ok(start>=0&&end>start,name);return migration.slice(start,end+3);};
 const tables=['inventory_buckets','inventory_arrivals','inventory_receipts'];
 psql(`create schema t2;\n${tables.map(table).join('\n')}\n${tables.map(t=>`alter table t2.${t} enable row level security;alter table t2.${t} force row level security;revoke all on t2.${t} from public,anon,authenticated,service_role;`).join('\n')}`,'postgres');
 psql(`create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$select auth.uid()='${uid(1)}'::uuid$$;
  alter table public.sites add column created_at timestamptz not null default now();
  revoke all on public.sites,public.site_users from anon,authenticated; grant select,insert,update on public.sites,public.site_users to authenticated;
  alter table public.sites enable row level security; alter table public.site_users enable row level security;
  create policy site_users_read on public.site_users for select to authenticated using(public.is_admin() or profile_id=auth.uid());
  create policy sites_read on public.sites for select to authenticated using(public.is_admin() or id=(select u.site_id from public.site_users u where u.profile_id=auth.uid()));`,'postgres');
 const apply=file=>psql(`\\c - postgres\n${readFileSync(file,'utf8')}`);
 if(installedOnly){
  // The hosted copy was installed without its comment lines; drop them so the definition is byte-identical.
  psql(`do $$begin execute regexp_replace(pg_get_functiondef('public.f2_eval_session_save(date,bigint,uuid,jsonb)'::regprocedure),E'\\n[ \\t]*--[^\\n]*','','g');end$$;`);
  assert.equal(saveMd5(),HOSTED.before,'the local save function is not the hosted one');
  apply(desCandidate('20261222236000'));assert.equal(saveMd5(),HOSTED.after);step('the candidate applies alone and yields the hosted definition');
  psql("notify pgrst,'reload schema';");return;
 }
 // The hosted project already has the conflict-status fix: the chain has to install on top of it.
 apply(desCandidate('20261222236000'));
 installDes(apply);
 psql(`insert into public.f2_vehicles(id,plate,capacity_crates,status) values('${TRUCK}','QA-T2',100,'active');
  insert into public.f2_drivers(id,full_name,status) values('${DRIVER}','Chofer QA','active');
  insert into public.f2_vehicle_sites values('${TRUCK}','${SITE}',true);
  insert into public.f2_driver_sites values('${DRIVER}','${SITE}',true);
  insert into f2_eval_private.des_ticket_modules values('${SITE}','A','M1',true);
  insert into t2.inventory_buckets(id,scope_id,location_id,zone,lot_ref,product_ref,unit,physical_qty,reserved_qty) values('${BUCKET}','SYNTHETIC_QA','QA','STOCK','eval-lot','PRODUCT-QA','JABAS',10,0);
  insert into t2.inventory_arrivals(arrival_ref,bucket_id,lot_ref,created_by) values('eval-arrival','${BUCKET}','eval-lot','${uid(2)}');
  insert into t2.inventory_receipts(business_key,arrival_ref,bucket_id,quantity,received_by,request_key) values('eval-receipt','eval-arrival','${BUCKET}',10,'${uid(2)}','d7000000-0000-4000-8000-000000000001');
  notify pgrst,'reload schema';`);
}

async function services(){
 const admin=sign({role:'service_role',aud:'authenticated',exp:Math.floor(Date.now()/1000)+600});
 for(const n of [2,3,5]){const r=await http(`${authUrl}/admin/users`,{token:admin,body:{id:uid(n),email:email(n),password:userPassword,email_confirm:true}});assert.equal(r.status,200,JSON.stringify(r.data));}
 docker(['run','-d','--rm','--name',rest,'--network',net,'-p','127.0.0.1::3000','-e',`PGRST_DB_URI=postgres://authenticator:${password}@${db}:5432/postgres`,
  '-e','PGRST_DB_SCHEMAS=public','-e','PGRST_DB_ANON_ROLE=anon','-e',`PGRST_JWT_SECRET=${secret}`,'-e','PGRST_JWT_AUD=authenticated',images.rest]);
 restUrl=`http://127.0.0.1:${port(rest,3000)}`;
 await until('rest',async()=>(await rpc('f2_eval_session_load',{p_day:day})).status<500);
}

async function conflict(){
 const token=await login(2);
 const document={plans:[{id:'a',orderId:'o',lineId:'j',trailer:'T2-A',crates:3,male:2,female:1}],captures:[],origins:[],trailers:['T2-A'],history:[]};
 const save=(expected,request=randomUUID())=>rpc('f2_eval_session_save',{p_day:day,p_expected:expected,p_request:request,p_payload:document},token);
 const load=()=>ok(rpc('f2_eval_session_load',{p_day:day},token));
 const start=(await load()).revision,request=randomUUID();
 await ok(save(start,request));
 assert.equal((await ok(save(start,request))).replayed,true);step('saving and retrying the same request still work');
 const counts=()=>psql('select (select count(*) from f2_eval_private.session_history)||\':\'||(select count(*) from f2_eval_private.receipts);');
 const before=counts(),t0=Date.now(),stale=await save(start);
 assert.equal(stale.status,409,JSON.stringify(stale.data));assert.equal(stale.data.message,'EVAL_REVISION_CONFLICT');assert.equal(stale.data.code,'PT409');
 assert.equal(counts(),before);assert.equal((await load()).revision,start+1);step(`a stale revision is refused with 409 in ${Date.now()-t0} ms and writes nothing`);
 await sleep(3000);
 assert.equal(psql("select count(*) from pg_stat_activity where usename='authenticator' and state='active' and query ilike '%f2_eval_session_save%';"),'0');step('no retry keeps running');
 psql(`\\c - postgres\n${read('supabase/candidates/20261222236000_f2_eval_conflict_status.rollback.sql')}`);assert.equal(saveMd5(),HOSTED.before);step('its rollback alone restores the previous definition');
}

// The administrative command, run as `postgres` (what the hosted project offers: no superuser, no inherited role).
function provisioning(){
 const run=(options,user='postgres')=>parseReport(psql(provisionScript({day,receipt:'eval-receipt',product:'PRODUCT-QA',...options}),user));
 const state=()=>psql(`select (select count(*) from f2_eval_private.des_excess_sources)||'|'||(select md5(string_agg(b::text,',' order by b.id)) from t2.inventory_buckets b)
  ||'|'||(select md5(string_agg(r::text,',' order by r.business_key)) from t2.inventory_receipts r)||'|'||(select md5(string_agg(m::text,',' order by m.roleid,m.member,m.grantor)) from pg_auth_members m);`);
 const refuses=(options,code)=>{const before=state();assert.throws(()=>run(options),new RegExp(code));assert.equal(state(),before,code+' left something behind');};
 psql(`insert into t2.inventory_buckets(id,scope_id,location_id,zone,lot_ref,product_ref,unit,physical_qty,reserved_qty) values('b7000000-0000-4000-8000-000000000002','SYNTHETIC_QA','QA','STOCK','small-lot','PRODUCT-QA','JABAS',1,0);
  insert into t2.inventory_arrivals(arrival_ref,bucket_id,lot_ref,created_by) values('small-arrival','b7000000-0000-4000-8000-000000000002','small-lot','${uid(2)}');
  insert into t2.inventory_receipts(business_key,arrival_ref,bucket_id,quantity,received_by,request_key) values('small-receipt','small-arrival','b7000000-0000-4000-8000-000000000002',1,'${uid(2)}','d7000000-0000-4000-8000-000000000002');`);
 refuses({},'DES_QA_PROVISION_NEEDS_TRANSIENT_ROLE');
 const as={transientRole:true};
 refuses({...as,day:'2026-12-02'},'DES_QA_PROVISION_NO_SESSION');
 refuses({...as,product:'OTHER'},'DES_QA_PROVISION_PRODUCT_MISMATCH');
 refuses({...as,receipt:'missing'},'DES_QA_PROVISION_RECEIPT_NOT_SYNTHETIC');
 refuses({...as,receipt:'small-receipt'},'DES_QA_PROVISION_BALANCE');
 refuses({...as,lines:['missing']},'DES_QA_PROVISION_NO_ASSIGNMENTS');
 refuses({...as,originRef:'REAL:1'},'DES_QA_PROVISION_ARGUMENTS');
 step('the command refuses elevation by default, another product, a missing or short receipt and unknown lines, leaving nothing');
 const start=state();assert.equal(run({...as,apply:false}).sources.length,1);assert.equal(state(),start);step('a dry run keeps nothing');
 const first=run(as);assert.equal(first.transientRole,true);assert.equal(first.required,3);assert.deepEqual(first.sources.map(x=>x.replayed),[false]);
 const [,buckets,receipts,members]=start.split('|'),after=state().split('|');assert.deepEqual(after.slice(1),[buckets,receipts,members],'inventory or memberships changed');
 const again=run(as);assert.deepEqual(again.sources.map(x=>[x.sourceId,x.replayed]),[[first.sources[0].sourceId,true]]);assert.equal(state(),after.join('|'));
 const local=run({},'supabase_admin');assert.equal(local.transientRole,false);assert.equal(local.sources[0].replayed,true);
 step('one command accredits the confirmed assignment once, replays it, and leaves inventory and memberships as found');
 return first.sources[0].sourceId;
}

async function walkthrough(){
 let token=await login(2);
 const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url'));
 assert.equal(claims.sub,uid(2));assert.ok(claims.session_id);step('real sign-in issues a session the RPCs recognise');
 const load=(as=token)=>ok(rpc('f2_eval_session_load',{p_day:day},as));
 const revision=async()=>(await load()).revision;
 const save=async payload=>ok(rpc('f2_eval_session_save',{p_day:day,p_expected:await revision(),p_request:randomUUID(),p_payload:payload},token));
 const document={plans:[{id:'a',orderId:'o',lineId:'j',trailer:'T2-A',crates:3,male:2,female:1}],captures:[],origins:[],trailers:['T2-A'],history:[],trailerVehicles:{'T2-A':`t2:${TRUCK}`}};
 await save(document);
 document.history=[{sequence:1,action:'Confirmación de camión',reason:'T2-A',before:null,after:null,at:'2026-12-18T10:00:00Z'}];
 await save(document);step('plan and truck confirmation persist through the session RPC');
 const stale=await rpc('f2_eval_session_save',{p_day:day,p_expected:0,p_request:randomUUID(),p_payload:document},token);
 assert.equal(stale.status,409,JSON.stringify(stale.data));assert.equal(stale.data.message,'EVAL_REVISION_CONFLICT');step('a stale revision is answered with 409 at once');

 const SOURCE=provisioning();
 document.captures=[{id:'c1',assignmentId:'a',trailer:'T2-A',orderId:'o',lineId:'j',crates:3,source:'simulator'}];
 await save(document);
 const status=async()=>(await ok(rpc('f2_eval_synthetic_bindings',{p_day:day},token))).coverage[0].status;
 assert.equal(await status(),'pending');
 document.lists=[{code:'L-1',customer:'QA',captureIds:['c1'],closedAt:'2026-12-01T12:00:00Z'}];
 await save(document);
 const emit={p_day:day,p_expected:await revision(),p_request:randomUUID(),p_list:'L-1',p_module:'M1'};
 await refused(rpc('f2_eval_emit_ticket',emit,token));step('no ticket while the capture has no accredited source');
 await ok(rpc('f2_eval_bind_synthetic_source',{p_day:day,p_capture:'c1',p_source:SOURCE},token));
 assert.equal(await status(),'covered');token=await login(2);assert.equal(await status(),'covered');step('coverage is read back from the server by a new sign-in');
 emit.p_expected=await revision();
 const ticket=await ok(rpc('f2_eval_emit_ticket',emit,token));assert.equal(ticket.ticket.identifier,'A-M1-1');
 assert.equal((await ok(rpc('f2_eval_emit_ticket',emit,token))).replayed,true);step('ticket A-M1-1 issued once; the retry replays it');

 await ok(rpc('f2_eval_close_load',{p_day:day,p_expected:await revision(),p_request:randomUUID(),p_truck:'T2-A',p_driver:DRIVER,p_reasons:{}},token));step('load closed with its driver');
 const exit={p_day:day,p_expected:await revision(),p_request:randomUUID(),p_truck:'T2-A'};
 await refused(rpc('f2_eval_authorize_departure',exit,token),'DES_EXIT_DENIED');
 psql(`insert into f2_eval_private.des_exit_scope(actor,day,expires_at) values('${uid(2)}','${day}',now()+interval '10 minutes');`);
 assert.equal((await ok(rpc('f2_eval_authorize_departure',exit,token))).authorization.trailer,'T2-A');
 assert.equal((await ok(rpc('f2_eval_authorize_departure',exit,token))).replayed,true);step('departure needs its own permission and is recorded once');

 assert.equal(psql(`select physical_qty||':'||reserved_qty from t2.inventory_buckets where id='${BUCKET}';`),'7:0');step('synthetic stock goes from 10 to 7 with nothing left reserved');

 await refused(rpc('f2_eval_session_load',{p_day:day}));
 const outsider=await login(5);
 await refused(rpc('f2_eval_bind_synthetic_source',{p_day:day,p_capture:'c1',p_source:SOURCE},outsider));
 const guest=await login(3);
 await refused(rpc('f2_eval_emit_ticket',{...emit,p_request:randomUUID()},guest));
 for(const table of ['des_excess_sources','inventory_buckets'])assert.equal((await http(`${restUrl}/${table}`,{method:'GET',token})).status,404,table);
 step('anonymous, other-site and non-member users are refused; private tables are not exposed');

 docker(['restart',rest]);restUrl=`http://127.0.0.1:${port(rest,3000)}`;
 await until('rest restart',async()=>(await rpc('f2_eval_session_load',{p_day:day})).status<500);
 const saved=(await load(await login(2))).payload;
 assert.equal(saved.issuedTickets.length,1);assert.equal(saved.loadClosures.length,1);assert.equal(saved.exitAuthorizations.length,1);
 step('ticket, closure and departure survive a service restart');
}

try{
 console.log('local evaluation stack:',Object.values(images).map(i=>i.split('/').at(-1)).join(' · '));
 await platform();schema();await services();if(process.argv.includes('--serve'))await(await import('./desStack/serve.mjs')).serve({psql,sign,authUrl,restUrl,password:userPassword,email,uid,day,SITE,BUCKET});
 else{await(installedOnly?conflict():walkthrough());console.log('DES_EVAL_STACK_PASS');}
}finally{
 for(const name of [rest,auth,db])docker(['rm','-f',name],{expect:false});
 docker(['network','rm',net],{expect:false});
}
