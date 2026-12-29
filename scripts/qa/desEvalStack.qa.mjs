// AVZ-INT-04B: connected DES walkthrough on a throwaway local stack: supabase/postgres (destination version),
// real Supabase Auth and PostgREST, synthetic data only. No hosted project, SharePoint, T1 or hardware.
// Needs Docker with the images below. Everything it creates is removed at the end.
// node scripts/qa/desEvalStack.qa.mjs
// --des06: the departure authorised by the weigher's operating duty, on today's working day (desStack/des06.mjs).
// --installed: only what the hosted project runs today plus the conflict-status candidate.
// --rut: dispatch fixture up to the authorised departure, then the driver's client through delivery and route close.
// --setup: the delivery flow configured only by f2DesQaSetup; --serve --demo: screens on a day configured by it.
// --rut-unattended: unattended stop, finish requested offline and sent after a reload.
// --serve --rut: the same fixture with the driver screen (desStack/rut.html).
// --serve: keeps the stack up with the application screens (see desStack/serve.mjs); DES_DEMO_MINUTES limits it.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {createHmac,randomBytes,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {parseReport,provisionScript} from '../ops/f2DesQaProvision.mjs';
import {desCandidate,installDes,installRut} from '../ops/f2DesInstall.mjs';
import {setupScript,statusScript} from '../ops/f2DesQaSetup.mjs';
import {des06Before,des06Exit} from './desStack/des06.mjs';
import {rutFixture,rutInsufficient,rutUnattended,rutWalkthrough} from './desStack/rut.mjs';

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

const des06=process.argv.includes('--des06');
const uid=n=>`70000000-0000-4000-8000-00000000000${n}`,email=n=>`qa${n}@des-eval.test`,day=des06?new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima'}).format(new Date()):'2026-12-01';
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
 psql(`\\c - postgres\n${base.slice(0,seed)}\\c - supabase_admin\n${des06?base.slice(seed,end).replaceAll("'2026-12-01'",`'${day}'`):base.slice(seed,end)}`);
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
 for(const n of (process.argv.includes('--rut-identity')?[1,2,3,5]:[2,3,5])){const r=await http(`${authUrl}/admin/users`,{token:admin,body:{id:uid(n),email:email(n),password:userPassword,email_confirm:true}});assert.equal(r.status,200,JSON.stringify(r.data));}
 docker(['run','-d','--rm','--name',rest,'--network',net,'-p','127.0.0.1::3000','-e',`PGRST_DB_URI=postgres://authenticator:${password}@${db}:5432/postgres`,
  '-e','PGRST_DB_SCHEMAS=public','-e','PGRST_DB_ANON_ROLE=anon','-e',`PGRST_JWT_SECRET=${secret}`,'-e','PGRST_JWT_AUD=authenticated',images.rest]);
 restUrl=`http://127.0.0.1:${port(rest,3000)}`;
 await until('rest',async()=>(await rpc('f2_eval_session_load',{p_day:day})).status<500);
}

async function rutIdentity(){
 psql(`${read('supabase/candidates/20261223000000_f2_rut_driver_links.sql')}\nnotify pgrst,'reload schema';`, 'postgres');
 await sleep(1000);
 const admin=await login(1),driver=await login(2),outsider=await login(3);
 const endpoint=`${restUrl}/f2_rut_driver_links`;
 const create=token=>http(endpoint,{body:{profile_id:uid(2),driver_id:DRIVER},token});
 let r=await create(outsider);assert.ok(r.status>=400,JSON.stringify(r));
 r=await create(admin);assert.equal(r.status,201,JSON.stringify(r));
 r=await create(admin);assert.equal(r.status,409,JSON.stringify(r));
 r=await http(endpoint,{method:'GET',token:driver});assert.equal(r.status,200);assert.deepEqual(r.data,[]);
 r=await http(endpoint,{method:'GET',token:admin});assert.equal(r.data.length,1);assert.equal(r.data[0].created_by,uid(1));
 r=await http(`${endpoint}?profile_id=eq.${uid(2)}`,{method:'PATCH',body:{revoked_at:new Date().toISOString(),revoked_by:uid(1)},token:admin});assert.equal(r.status,204,JSON.stringify(r));
 const concurrent=await Promise.all([create(admin),create(admin)]);
 assert.deepEqual(concurrent.map(x=>x.status).sort(),[201,409]);
 r=await http(endpoint,{method:'GET',token:admin});assert.equal(r.data.length,2);assert.ok(r.data.some(x=>x.revoked_at));
 step('T2 driver link: administrator only, one active link, revocation preserves history');
 psql(`${read('supabase/candidates/20261223010000_f2_rut_route.preliminary.sql')}\nnotify pgrst,'reload schema';`,'postgres');
 psql(read('supabase/candidates/20261223020000_f2_rut_order_stops.sql')+"\nnotify pgrst,'reload schema';",'postgres');
 psql(read('supabase/candidates/20261223030000_f2_rut_photos.sql')+"\nnotify pgrst,'reload schema';",'postgres');
 psql(read('supabase/candidates/20261223040000_f2_rut_delivery.partial.sql')+"\nnotify pgrst,'reload schema';",'postgres');
 psql(read('supabase/candidates/20261223050000_f2_rut_closure.partial.sql')+"\nnotify pgrst,'reload schema';",'postgres');
 psql(read('supabase/candidates/20261223060000_f2_rut_cancellation.closed.sql'),'postgres');
 assert.equal(psql(`select (case when has_table_privilege('authenticated','f2_eval_private.rut_cancellation_links','INSERT') then '1' else '0' end)||':'||(case when has_table_privilege('service_role','f2_eval_private.rut_cancellation_links','INSERT') then '1' else '0' end);`),'0:0');
 const c=(code,id)=>({code,trailer:code,association:{driverId:id,vehicleId:'t2:'+TRUCK,siteId:SITE,plate:'QA-T2'},captureIds:[code],lines:[{orderId:'o',lineId:code,assigned:3,loaded:3}]});
 const payload={loadClosures:[c('A',DRIVER),c('B','91000000-0000-4000-8000-000000000002'),c('C',DRIVER)],exitAuthorizations:[{closureCode:'A',trailer:'A',siteId:SITE},{closureCode:'B',trailer:'B',siteId:SITE}],captures:[{id:'A',orderId:'o',lineId:'A',crates:3,net:30,units:12,unitsSource:'registered',customer:'QA',productCode:'PRODUCT-QA',originId:'origin-qa',priceCategory:'QA-CAT'},{id:'B',orderId:'o',lineId:'B',crates:2}],issuedTickets:[{trailer:'A',captureIds:['A'],identifier:'allowed'},{trailer:'A',captureIds:['A','B'],identifier:'mixed'}],plans:[]};
 const concurrentRoute=c('E',DRIVER);concurrentRoute.lines=[{orderId:'e',lineId:'E',assigned:1,loaded:1}];payload.loadClosures.push(concurrentRoute);payload.exitAuthorizations.push({closureCode:'E',trailer:'E',siteId:SITE});
 payload.captures.push({id:'E',orderId:'e',lineId:'E',crates:1,net:9,customer:'QA'});
 payload.exitAuthorizations.push({closureCode:'C',trailer:'C',siteId:'5a000000-0000-4000-8000-000000000002'});
 const legacy=c('D',DRIVER);legacy.association.vehicleId='t1:legacy';payload.loadClosures.push(legacy);payload.exitAuthorizations.push({closureCode:'D',trailer:'D',siteId:SITE});
 payload.loadClosures[0].captureIds.push('A2','A3','A4','A5','A6');
 payload.loadClosures[0].lines.push({orderId:'p',lineId:'R',assigned:3,loaded:3},{orderId:'z',lineId:'Z',assigned:1,loaded:1},{orderId:'y',lineId:'Y',assigned:1,loaded:1},{orderId:'x',lineId:'X',assigned:1,loaded:1});
 payload.captures.push({id:'A2',orderId:'p',lineId:'R',crates:2,net:20,customer:'QA',productCode:'PRODUCT-QA',originId:'origin-qa',priceCategory:'QA-CAT'});
 payload.captures.push({id:'A3',orderId:'p',lineId:'R',crates:1,net:10,units:4,unitsSource:'registered',customer:'QA',productCode:'PRODUCT-QA',originId:'origin-qa',priceCategory:'QA-CAT'});
 payload.captures.push({id:'A4',orderId:'z',lineId:'Z',crates:1,net:8,customer:'QA'});
 payload.captures.push({id:'A5',orderId:'y',lineId:'Y',crates:1,net:8,customer:'QA'});
 payload.captures.push({id:'A6',orderId:'x',lineId:'X',crates:1,net:8,customer:'QA'});
 psql(`set session_replication_role=replica;insert into f2_eval_private.session_current(actor,day,revision,payload) values('${uid(2)}','${day}',1,$qa$${JSON.stringify(payload)}$qa$::jsonb);reset session_replication_role;`);
 psql(`insert into f2_eval_private.des_excess_sources(id,owner,day,site_id,assignment_id,origin_ref,bucket_id,receipt_key,product_ref) values('${SOURCE}','${uid(2)}','${day}','${SITE}','qa','QA:source','${BUCKET}','eval-receipt','PRODUCT-QA');
 insert into f2_eval_private.des_synthetic_consumptions(owner,day,capture_id,source_id,bucket_id,receipt_key,quantity,kind,closure_code) values
 ('${uid(2)}','${day}','A','${SOURCE}','${BUCKET}','eval-receipt',3,'ordinary','A'),
 ('${uid(2)}','${day}','A2','${SOURCE}','${BUCKET}','eval-receipt',2,'ordinary','A'),
 ('${uid(2)}','${day}','A3','${SOURCE}','${BUCKET}','eval-receipt',1,'ordinary','A'),
 ('${uid(2)}','${day}','A4','${SOURCE}','${BUCKET}','eval-receipt',1,'ordinary','A'),
 ('${uid(2)}','${day}','A5','${SOURCE}','${BUCKET}','eval-receipt',1,'ordinary','A'),
 ('${uid(2)}','${day}','A6','${SOURCE}','${BUCKET}','eval-receipt',1,'ordinary','A'),
 ('${uid(2)}','${day}','E','${SOURCE}','${BUCKET}','eval-receipt',1,'ordinary','E');`);
 await sleep(1000);
 const route=await ok(rpc('f2_rut_route',{p_day:day},driver));
 assert.equal(route.integrationReady,false);assert.equal(route.routes.length,2);assert.equal(route.routes[0].routeId,'A');assert.deepEqual(route.routes[0].captures.map(x=>x.id),['A','A2','A3','A4','A5','A6']);assert.deepEqual(route.routes[0].tickets.map(x=>x.identifier),['allowed']);assert.equal(route.routes[0].stops[0].stopId,'order:o');assert.deepEqual(route.routes[0].stops[0].products[0].loaded,{crates:3,kg:30,birds:12});
 const photoArgs={p_day:day,p_route:'A',p_operation:randomUUID(),p_photo:{id:'foto-1',mime:'image/jpeg',size:4,takenAt:'2026-12-22T10:00:00Z'},p_base64:'/9j/AQ=='};
 await refused(rpc('f2_rut_photo',{...photoArgs,p_operation:randomUUID(),p_base64:'AQIDBA=='},driver),'RUT_PHOTO_INVALID');
 assert.equal((await rpc('f2_rut_photo',{...photoArgs,p_operation:randomUUID(),p_photo:{...photoArgs.p_photo,mime:'image/unknown'}},driver)).status,503);
 assert.equal((await ok(rpc('f2_rut_photo',photoArgs,driver))).status,'stored');
 assert.equal((await ok(rpc('f2_rut_photo',photoArgs,driver))).status,'duplicate');
 const concurrentPhoto={...photoArgs,p_operation:randomUUID()};
 const photoReplies=await Promise.all([ok(rpc('f2_rut_photo',concurrentPhoto,driver)),ok(rpc('f2_rut_photo',concurrentPhoto,driver))]);
 assert.deepEqual(photoReplies.map(x=>x.status).sort(),['duplicate','stored']);
 await refused(rpc('f2_rut_photo',{...photoArgs,p_base64:'/9j/Ag=='},driver),'RUT_PHOTO_CONFLICT');
 await refused(rpc('f2_rut_photo',{...photoArgs,p_operation:randomUUID(),p_photo:{...photoArgs.p_photo,size:5}},driver),'RUT_PHOTO_INVALID');
 await refused(rpc('f2_rut_photo',photoArgs,outsider),'RUT_ROUTE_DENIED');
 step('private photo staging checks route, bytes, idempotency and conflicts');
 const qty=n=>({quantity:n,unit:'jabas',kg:null,birds:null,crates:n});
 const delivery={protocol:2,operationId:photoArgs.p_operation,seq:1,deviceTime:'2026-12-22T10:00:00Z',kind:'DELIVERY',routeId:'A',stopId:'order:o',photos:[],lines:[{orderId:'o',originLineId:'A',productCode:'PRODUCT-QA',presented:qty(3),accepted:qty(2),rejection:{returnOperationId:randomUUID(),quantity:qty(1),reasons:[{text:'Rechazo QA',quantity:1}],photos:[photoArgs.p_photo]}}]};
 const submit=e=>rpc('f2_rut_submit',{p_day:day,p_envelope:e},driver);
 const missingProtocol=structuredClone(delivery);delete missingProtocol.protocol;assert.equal((await ok(submit(missingProtocol))).code,'RUT_INVALID');
 const missingTime=structuredClone(delivery);delete missingTime.deviceTime;assert.equal((await ok(submit(missingTime))).code,'RUT_INVALID');
 const malformedTime=structuredClone(delivery);malformedTime.deviceTime='tomorrow';assert.equal((await ok(submit(malformedTime))).code,'RUT_INVALID');
 const excessive=structuredClone(delivery);excessive.lines[0].presented=qty(4);excessive.lines[0].accepted=qty(3);
 assert.equal((await ok(submit(excessive))).code,'RUT_QUANTITY_EXCEEDED');
 const noPhoto=structuredClone(delivery);noPhoto.lines[0].rejection.photos=[];assert.equal((await ok(submit(noPhoto))).code,'RUT_REJECTION_INVALID');
 const badReasons=structuredClone(delivery);badReasons.lines[0].rejection.reasons[0].quantity=0;assert.equal((await ok(submit(badReasons))).code,'RUT_REASON_INVALID');
 const badPresented=structuredClone(delivery);badPresented.lines[0].presented=qty(2);assert.equal((await ok(submit(badPresented))).code,'RUT_PRESENTED_INVALID');
 const kgExcess=structuredClone(delivery);kgExcess.lines[0].accepted.kg=50;kgExcess.lines[0].rejection.quantity.kg=0;kgExcess.lines[0].presented.kg=50;assert.equal((await ok(submit(kgExcess))).code,'RUT_QUANTITY_EXCEEDED');
 const short=structuredClone(delivery);short.lines[0].presented=qty(2);short.lines[0].accepted=qty(1);assert.equal((await ok(submit(short))).code,'RUT_DIFFERENCE_REASON_REQUIRED');
 const missing=structuredClone(delivery);missing.lines[0].rejection.photos[0].id='unuploaded';assert.equal((await submit(missing)).status,503);
 const pair=await Promise.all([ok(submit(delivery)),ok(submit(delivery))]);
 assert.deepEqual(pair.map(x=>x.status).sort(),['accepted','duplicate']);assert.equal(pair[0].receiptId,pair[1].receiptId);
 const first=pair.find(x=>x.status==='accepted');
 const duplicate=await ok(submit(delivery));assert.equal(duplicate.status,'duplicate');assert.equal(duplicate.receiptId,first.receiptId);
 await refused(rpc('f2_rut_photo',{...photoArgs,p_photo:{...photoArgs.p_photo,id:'late'}},driver),'RUT_OPERATION_IMMUTABLE');
 const changed=structuredClone(delivery);changed.seq=2;assert.equal((await ok(submit(changed))).code,'RUT_OPERATION_CONFLICT');
 assert.equal(psql('select count(*) from f2_eval_private.rut_rejections;'),'1');assert.equal(psql(`select accepted||':'||rejected||':'||presented from f2_eval_private.rut_delivery_lines;`),'2:1:3');
 step('one delivery with linked rejection is atomic and idempotent');
 const relocation={protocol:2,operationId:randomUUID(),seq:2,deviceTime:'2026-12-22T10:01:00Z',kind:'RELOCATION',routeId:'A',stopId:'order:o',orderId:'o',originLineId:'A',productCode:'PRODUCT-QA',quantity:qty(1),reason:'Reubicacion QA',source:{type:'RETURN',returnOperationId:delivery.lines[0].rejection.returnOperationId},receiverCustomerId:'order:p',receiverOrderId:'p',receiverOrderReference:'p',quickOrder:false,photos:[]};
 assert.equal((await submit(relocation)).status,503);
 psql(`insert into f2_eval_private.rut_synthetic_source_categories(source_id,category) values('${SOURCE}','QA-CAT');`);
 psql(`delete from f2_eval_private.des_synthetic_consumptions where owner='${uid(2)}' and day='${day}' and capture_id in ('A2','A3');`);
 assert.equal((await submit(relocation)).status,503);
 psql(`insert into f2_eval_private.des_synthetic_consumptions(owner,day,capture_id,source_id,bucket_id,receipt_key,quantity,kind,closure_code) values('${uid(2)}','${day}','A2','${SOURCE}','${BUCKET}','eval-receipt',2,'ordinary','A'),('${uid(2)}','${day}','A3','${SOURCE}','${BUCKET}','eval-receipt',1,'ordinary','A');`);
 const tooMuch=structuredClone(relocation);tooMuch.quantity=qty(2);assert.equal((await ok(submit(tooMuch))).code,'RUT_QUANTITY_EXCEEDED');
 const moved=await ok(submit(relocation));assert.equal(moved.status,'accepted');assert.equal((await ok(submit(relocation))).status,'duplicate');
 const again=structuredClone(relocation);again.operationId=randomUUID();assert.equal((await ok(submit(again))).code,'RUT_QUANTITY_EXCEEDED');
 const pending=structuredClone(relocation);pending.operationId=randomUUID();pending.source.returnOperationId=randomUUID();assert.equal((await submit(pending)).status,503);
 const returnOp=randomUUID(),returnPhoto={id:'return-foto',mime:'image/jpeg',size:4,takenAt:'2026-12-22T10:02:00Z'};
 const returned={protocol:2,operationId:returnOp,seq:3,deviceTime:'2026-12-22T10:02:00Z',kind:'RETURN',routeId:'A',stopId:'order:o',orderId:'o',originLineId:'A',productCode:'PRODUCT-QA',quantity:qty(1),reasons:[{text:'Devolucion QA',quantity:null}],sourceOperationId:delivery.operationId,photos:[returnPhoto]};
 assert.equal((await submit(returned)).status,503);
 await ok(rpc('f2_rut_photo',{p_day:day,p_route:'A',p_operation:returnOp,p_photo:returnPhoto,p_base64:'/9j/AQ=='},driver));
 assert.equal((await ok(submit(returned))).status,'accepted');assert.equal((await ok(submit(returned))).status,'duplicate');
 const overReturn=structuredClone(returned);overReturn.operationId=randomUUID();overReturn.quantity=qty(2);assert.equal((await ok(submit(overReturn))).code,'RUT_QUANTITY_EXCEEDED');
 assert.equal(psql('select count(*) from f2_eval_private.rut_rejections;'),'2');
 step('returned product keeps its origin; relocation is bounded and idempotent');
 const multiPhoto={id:'multi-photo',mime:'image/jpeg',size:4,takenAt:'2026-12-22T10:03:00Z'};
 const multi={protocol:2,operationId:randomUUID(),seq:4,deviceTime:'2026-12-22T10:03:00Z',kind:'DELIVERY',routeId:'A',stopId:'order:p',photos:[],lines:[
  {orderId:'p',originLineId:'R',captureId:'A2',productCode:'PRODUCT-QA',presented:null,accepted:{quantity:10,unit:'kg',kg:10,birds:null,crates:1},rejection:{returnOperationId:randomUUID(),quantity:{quantity:10,unit:'kg',kg:10,birds:null,crates:1},reasons:[{text:'Motivo 1',quantity:4},{text:'Motivo 2',quantity:6}],photos:[multiPhoto]}},
  {orderId:'p',originLineId:'R',captureId:'A3',productCode:'PRODUCT-QA',presented:null,accepted:{quantity:4,unit:'aves',kg:null,birds:4,crates:1},rejection:null}]};
 const ambiguous=structuredClone(multi);delete ambiguous.lines[0].captureId;assert.equal((await submit(ambiguous)).status,503);
 await ok(rpc('f2_rut_photo',{p_day:day,p_route:'A',p_operation:multi.operationId,p_photo:multiPhoto,p_base64:'/9j/AQ=='},driver));
 const multiResult=await ok(submit(multi));assert.equal(multiResult.status,'accepted');assert.equal((await ok(submit(multi))).status,'duplicate');
 step('multiple captures retain identity with kilograms and birds; crates are explicitly reported');
 const kgQty=n=>({quantity:n,unit:'kg',kg:n,birds:null,crates:1});
 const kgReturnId=randomUUID(),kgPhoto={id:'kg-return',mime:'image/jpeg',size:4,takenAt:'2026-12-22T10:04:00Z'};
 const kgReturn={protocol:2,operationId:kgReturnId,seq:5,deviceTime:'2026-12-22T10:04:00Z',kind:'RETURN',routeId:'A',stopId:'order:p',orderId:'p',originLineId:'R',captureId:'A2',productCode:'PRODUCT-QA',quantity:kgQty(10),reasons:[{text:'Devolucion kg',quantity:null}],sourceOperationId:multi.operationId,photos:[kgPhoto]};
 await ok(rpc('f2_rut_photo',{p_day:day,p_route:'A',p_operation:kgReturnId,p_photo:kgPhoto,p_base64:'/9j/AQ=='},driver));
 assert.equal((await ok(submit(kgReturn))).status,'accepted');
 const kgMove={...relocation,operationId:randomUUID(),seq:6,stopId:'order:p',orderId:'p',originLineId:'R',quantity:kgQty(10),source:{type:'RETURN',returnOperationId:kgReturnId},receiverCustomerId:'order:o',receiverOrderId:'o'};
 assert.equal((await ok(submit(kgMove))).status,'accepted');
 const kgOver=structuredClone(kgMove);kgOver.operationId=randomUUID();assert.equal((await ok(submit(kgOver))).code,'RUT_QUANTITY_EXCEEDED');
 const birdsReturnId=randomUUID(),birdsPhoto={id:'birds-return',mime:'image/jpeg',size:4,takenAt:'2026-12-22T10:05:00Z'};
 const birdsReturn={...kgReturn,operationId:birdsReturnId,seq:7,captureId:'A3',quantity:{quantity:2,unit:'aves',kg:null,birds:2,crates:1},photos:[birdsPhoto]};
 await ok(rpc('f2_rut_photo',{p_day:day,p_route:'A',p_operation:birdsReturnId,p_photo:birdsPhoto,p_base64:'/9j/AQ=='},driver));
 assert.equal((await ok(submit(birdsReturn))).status,'accepted');
 step('returns and relocations preserve kilograms, birds and explicit crates');
 const full={protocol:2,operationId:randomUUID(),seq:8,deviceTime:'2026-12-22T10:06:00Z',kind:'DELIVERY',routeId:'A',stopId:'order:y',photos:[],lines:[{orderId:'y',originLineId:'Y',productCode:'Y',presented:null,accepted:qty(1),rejection:null}]};
 const fullConcurrent=structuredClone(full);fullConcurrent.operationId=randomUUID();
 const fullPair=await Promise.all([ok(submit(full)),ok(submit(fullConcurrent))]);assert.deepEqual(fullPair.map(x=>x.status).sort(),['accepted','rejected']);assert.equal(fullPair.find(x=>x.status==='rejected').code,'RUT_ATTENTION_EXISTS');
 const totalId=randomUUID(),totalPhoto={id:'total-reject',mime:'image/jpeg',size:4,takenAt:'2026-12-22T10:07:00Z'};
 const totalReject={protocol:2,operationId:totalId,seq:9,deviceTime:'2026-12-22T10:07:00Z',kind:'DELIVERY',routeId:'A',stopId:'order:x',photos:[],lines:[{orderId:'x',originLineId:'X',productCode:'X',presented:null,accepted:qty(0),rejection:{returnOperationId:randomUUID(),quantity:qty(1),reasons:[{text:'Rechazo total',quantity:1}],photos:[totalPhoto]}}]};
 await ok(rpc('f2_rut_photo',{p_day:day,p_route:'A',p_operation:totalId,p_photo:totalPhoto,p_base64:'/9j/AQ=='},driver));
 assert.equal((await ok(submit(totalReject))).status,'accepted');
 step('complete delivery, competing attention and total rejection preserve separate orders');
 await refused(rpc('f2_rut_route',{p_day:day},outsider),'RUT_ROUTE_DENIED');
 const otherDriver='91000000-0000-4000-8000-000000000002';
 psql(`insert into public.f2_drivers(id,full_name,status) values('${otherDriver}','Chofer ajeno QA','active');`);
 r=await http(endpoint,{body:{profile_id:uid(3),driver_id:otherDriver},token:admin});assert.equal(r.status,201,JSON.stringify(r));
 await refused(rpc('f2_rut_submit',{p_day:day,p_envelope:delivery},outsider),'RUT_ROUTE_DENIED');
 const otherRoute=await ok(rpc('f2_rut_route',{p_day:day},outsider));assert.deepEqual(otherRoute.routes.map(x=>x.routeId),['B']);assert.equal(otherRoute.routes[0].stops[0].products[0].loaded.birds,null);
 // The row lock is held for a bounded interval; only this child is stopped on error.
 const revokeChild=spawn('docker',['exec','-i','-e',`PGPASSWORD=${password}`,db,'psql','-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-U','supabase_admin','-d','postgres'],{stdio:['pipe','pipe','pipe'],timeout:12000});
 let revokeErr='';revokeChild.stderr.on('data',x=>{revokeErr+=x.toString();});
 const revokeDone=new Promise(resolve=>revokeChild.on('close',resolve));
 let readyTimer;
 const revokeReady=new Promise((resolve,reject)=>{let out='';readyTimer=setTimeout(()=>reject(new Error('revocation test lock timeout')),7000);revokeChild.stdout.on('data',x=>{out+=x.toString();if(out.includes('RUT_LOCKED')){clearTimeout(readyTimer);resolve();}});revokeChild.on('error',reject);});
 try{
  revokeChild.stdin.end(`begin;select set_config('request.jwt.claims','{"sub":"${uid(1)}"}',true);update public.f2_rut_driver_links set revoked_at=clock_timestamp(),revoked_by='${uid(1)}' where profile_id='${uid(3)}' and revoked_at is null;\nselect 'RUT_LOCKED';\nselect pg_sleep(3);\ncommit;`);
  await revokeReady;
  const race={...delivery,operationId:randomUUID(),routeId:'B',stopId:'order:o'};
  const revokeStart=Date.now();await refused(rpc('f2_rut_submit',{p_day:day,p_envelope:race},outsider),'RUT_ROUTE_DENIED');assert.ok(Date.now()-revokeStart>500,'submission did not wait for the revocation lock');
  assert.equal(await revokeDone,0,revokeErr);
 }finally{clearTimeout(readyTimer);if(revokeChild.exitCode===null)revokeChild.kill();}
 step('submission waits for concurrent driver-link revocation and is denied');
 const competingDelivery={protocol:2,operationId:randomUUID(),seq:1,deviceTime:'2026-12-22T10:08:00Z',kind:'DELIVERY',routeId:'E',stopId:'order:e',photos:[],lines:[{orderId:'e',originLineId:'E',productCode:'E',presented:null,accepted:qty(1),rejection:null}]};
 const competingClose={p_day:day,p_route:'E',p_request:randomUUID(),p_expected_receipts:[]};
 const [closeRace,deliveryRace]=await Promise.all([rpc('f2_rut_close_route',competingClose,driver),rpc('f2_rut_submit',{p_day:day,p_envelope:competingDelivery},driver)]);
 assert.equal(deliveryRace.status,200,JSON.stringify(deliveryRace.data));
 if(closeRace.status===200){assert.equal(deliveryRace.data.code,'RUT_ROUTE_CLOSED');}
 else {assert.equal(closeRace.status,409,JSON.stringify(closeRace.data));assert.equal(deliveryRace.data.status,'accepted');await ok(rpc('f2_rut_close_route',{...competingClose,p_expected_receipts:[deliveryRace.data.receiptId]},driver));}
 const routeAfterRace=(await ok(rpc('f2_rut_route',{p_day:day},driver))).routes.find(x=>x.routeId==='E');
 assert.ok(routeAfterRace.routeClosure);assert.equal(routeAfterRace.balances[0].physicalRemaining,deliveryRace.data.status==='accepted'?0:1);
 step('route closure and submission serialize without losing acknowledged movements');
 const updated=(await ok(rpc('f2_rut_route',{p_day:day},driver))).routes[0];
 const balance=updated.balances.find(x=>x.captureId==='A');
 assert.deepEqual([balance.loaded,balance.accepted,balance.rejected,balance.returned,balance.relocated,balance.physicalRemaining,balance.returnBalance],[3,2,1,1,1,1,1]);
 assert.equal(updated.stops.length,5);assert.equal(updated.balances.find(x=>x.captureId==='A6').returnBalance,1);const untouched=updated.balances.find(x=>x.captureId==='A4');assert.equal(untouched.unpresented,1);assert.equal(untouched.physicalRemaining,1);assert.equal(updated.balances.find(x=>x.captureId==='A2').physicalRemaining,1);assert.equal(updated.balances.find(x=>x.captureId==='A3').physicalRemaining,1);assert.equal(updated.balances.find(x=>x.captureId==='A3').birdsRemaining,2);assert.equal(updated.balances.find(x=>x.captureId==='A2').kgRemaining,10);
 const closeArgs={p_day:day,p_route:'A',p_request:randomUUID(),p_expected_receipts:updated.operations.map(x=>x.receiptId)};
 assert.equal((await rpc('f2_rut_close_route',{...closeArgs,p_expected_receipts:[]},driver)).status,409);
 await refused(rpc('f2_rut_close_route',closeArgs,outsider),'RUT_ROUTE_DENIED');
 const closed=await ok(rpc('f2_rut_close_route',closeArgs,driver));assert.equal(closed.pendingWarehouseReceipt,true);assert.equal(closed.inventoryApplied,false);assert.equal(closed.warehouseRequest.submitted,false);assert.equal(closed.balances.find(x=>x.captureId==='A').provenance[0].scope,'SYNTHETIC_QA');assert.equal(closed.balances.find(x=>x.captureId==='A').provenance[0].syntheticCategory,'QA-CAT');
 assert.equal((await ok(rpc('f2_rut_close_route',closeArgs,driver))).replayed,true);
 assert.equal((await ok(submit(delivery))).status,'duplicate');
 const afterClose=structuredClone(relocation);afterClose.operationId=randomUUID();assert.equal((await ok(submit(afterClose))).code,'RUT_ROUTE_CLOSED');
 step('route closure reconciles crate balances and keeps return pending warehouse receipt');
 for(const [file,code] of [
  ['20261223050000_f2_rut_closure.partial.rollback.sql','RUT_CLOSURE_HISTORY_EXISTS'],
  ['20261223040000_f2_rut_delivery.partial.rollback.sql','RUT_OPERATION_HISTORY_EXISTS'],
  ['20261223030000_f2_rut_photos.rollback.sql','RUT_PHOTO_HISTORY_EXISTS'],
  ['20261223000000_f2_rut_driver_links.rollback.sql','RUT_LINK_HISTORY_EXISTS']]){
  const rollback=spawnSync('docker',['exec','-i','-e',`PGPASSWORD=${password}`,db,'psql','-X','-q','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-U','postgres','-d','postgres'],{input:read(`supabase/candidates/${file}`),encoding:'utf8',timeout:15000});
  assert.notEqual(rollback.status,0,file);assert.ok(rollback.stderr.includes(code),rollback.stderr);
 }
 assert.equal(psql('select count(*) from f2_eval_private.rut_route_closures;'),'2');
 step('rollback guards preserve historical links, photographs, operations and closure');
 psql(read('supabase/candidates/20261223060000_f2_rut_cancellation.closed.rollback.sql'),'postgres');
 assert.equal(psql(`select to_regclass('f2_eval_private.rut_cancellation_links') is null;`),'t');
 step('cancellation stays closed to API roles and its empty candidate reverses');
 psql(`update public.f2_drivers set status='inactive' where id='${DRIVER}';`);
 await refused(rpc('f2_rut_route',{p_day:day},driver),'RUT_ROUTE_DENIED');
 step('preliminary route: only own authorized closure, revoked driver denied; unresolved customer identity');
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

 const departure={psql,read,rpc,ok,login,uid,day,step};
 if(des06)await des06Before(departure,token);
 await ok(rpc('f2_eval_close_load',{p_day:day,p_expected:await revision(),p_request:randomUUID(),p_truck:'T2-A',p_driver:DRIVER,p_reasons:{}},token));step('load closed with its driver');
 if(des06){await des06Exit(departure,token);return;}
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

 const saved236=saveMd5(),conflicts=()=>Number(psql(`select count(*) from pg_proc where prosrc like '%errcode=''40001''%';`));
 assert.equal(conflicts(),0);psql(`\\c - postgres\n${read('supabase/candidates/20261222236100_f2_des_new_conflict_status.rollback.sql')}`);
 assert.ok(conflicts()>0);assert.equal(saveMd5(),saved236);psql(`\\c - postgres\n${read('supabase/candidates/20261222236100_f2_des_new_conflict_status.sql')}`);
 assert.equal(conflicts(),0);assert.equal(saveMd5(),saved236);step('the DES conflict change reverts and installs again without touching session_save');
}

// Removes what the fixture seeds for the day and configures it only with the administrative command, as `postgres`.
async function configure(context){
 if(!process.argv.includes('--fun04-setup'))installRut(file=>psql(read(resolve(root,file)),'postgres'));
 psql(`delete from f2_eval_private.day_members where day='${day}';delete from f2_eval_private.actor_scope where day='${day}';delete from f2_eval_private.supervisor_scope where day='${day}';
  delete from f2_eval_private.des_ticket_modules;delete from public.f2_vehicle_sites;delete from public.f2_driver_sites;delete from public.f2_vehicles;delete from public.f2_drivers;
  update public.site_users set site_id='${SITE}' where profile_id='${uid(5)}';update public.profiles set role='driver',is_active=false where id='${uid(3)}';
  update public.profiles set role='net09_viewer' where id in ('${uid(2)}','${uid(5)}') and role is null;`);
 const config={...JSON.parse(read('scripts/ops/f2DesQaSetup.example.json')),expiresAt:new Date(Date.now()+12*3600_000).toISOString(),siteId:SITE,
  operator:email(2),supervisor:email(5),admin:uid(1),driverAccount:email(3)};
 if(process.argv.includes('--fun04-setup'))config.receipt.authorizedLines=[{orderId:'o',lineId:'j',category:'QA-CAT'}];
 const run=(options,user='postgres')=>parseReport(psql(setupScript({config,transientRole:true,...options}),user));
 const state=()=>psql(`select (select count(*) from f2_eval_private.actor_scope)||':'||(select count(*) from public.f2_vehicles)||':'||(select count(*) from t2.inventory_receipts)||':'||(select count(*) from public.f2_rut_driver_links)
  ||':'||(select md5(coalesce(string_agg(m::text,',' order by m.roleid,m.member,m.grantor),'')) from pg_auth_members m);`);
 const before=state();run({});assert.equal(state(),before);step('the setup dry run checks everything and keeps nothing');
 const first=run({apply:true});run({apply:true});const item=first.items.find(x=>x.item==='receipt');assert.equal(item.status,'created');
 assert.equal(state().split(':')[4],before.split(':')[4],'memberships changed');
 assert.throws(()=>run({apply:true,config:{...config,receipt:{...config.receipt,product:'OTHER'}}}),/QA_SETUP_RECEIPT_CONFLICT/);
 step('one command configures the day, repeats without duplicates and leaves memberships as found');
 return Object.assign(context,{configured:true,receipt:config.receipt.key,TRUCK:config.vehicle.id,DRIVER:config.driver.id,BUCKET:item.bucketId,config,run});
}

try{
 console.log('local evaluation stack:',Object.values(images).map(i=>i.split('/').at(-1)).join(' · '));
 await platform();schema();await services();
  const proposal=process.argv.includes('--rut-unattended'),setup=process.argv.includes('--setup'),demo=process.argv.includes('--demo'),delivery=setup||proposal||process.argv.includes('--rut'),context={psql,read,rpc,ok,login,uid,day,step,TRUCK,DRIVER,BUCKET};
  if(process.argv.includes('--fun03-scope')){await(await import('./desStack/fun03Scope.mjs')).fun03Scope({...context,SITE});}
  else if(process.argv.includes('--fun04-setup')){installRut(file=>psql(read(resolve(root,file)),'postgres'));psql(read('supabase/candidates/20261223100000_f2_fun_qa_accredit.sql'),'postgres');await configure(context);assert.equal(psql("select count(*) from f2_eval_private.des_qa_receipt_scopes where order_id='o' and line_id='j' and category='QA-CAT';"),'1');console.log('FUN04_SETUP_PASS');}
  else if(process.argv.includes('--fun04')){await(await import('./desStack/fun04.mjs')).fun04({...context,SITE,installRut,root,resolve});}
  else if(process.argv.includes('--fun06')){const m=await import('./desStack/fun06.mjs'),args={...context,SITE,installRut,root,resolve};if(process.argv.includes('--serve'))await m.fun06Demo(args);else{await m.fun06(args);console.log('FUN06_PASS');}}
  else if(process.argv.includes('--fun04d')){const m=await import('./desStack/fun04d.mjs');await(process.argv.includes('--serve')?m.fun04dDemo:m.fun04d)({...context,SITE,installRut,root,resolve});}
  else if(setup||demo)await configure(context);
  if(delivery&&!demo)Object.assign(context,await rutFixture(context));
  if(process.argv.includes('--fun03-scope')||process.argv.includes('--fun04')||process.argv.includes('--fun04-setup')||process.argv.includes('--fun06')&&!process.argv.includes('--serve')||process.argv.includes('--fun04d')&&!process.argv.includes('--serve')){} else if(process.argv.includes('--serve'))await(await import('./desStack/serve.mjs')).serve({psql,sign,authUrl,restUrl,password:userPassword,email,uid,day,SITE,BUCKET:context.BUCKET,delivery:delivery||demo,receipt:context.receipt});
  else if(setup){await rutWalkthrough(context);
   const status=parseReport(psql(statusScript(day),'supabase_admin'));assert.equal(status.routeClosures,1);assert.equal(status.deliveryOperations.DELIVERY,2);step('the read-only status reports the closed route');
   context.run({close:true,apply:true});const token=await login(2);await refused(rpc('f2_eval_session_load',{p_day:day},token));await refused(rpc('f2_rut_route',{p_day:day},await login(3)),'RUT_ROUTE_DENIED');
   step('closing revokes operator and driver access without deleting history');console.log('QA_SETUP_PASS');}
  else if(proposal){if(process.argv.includes('--insufficient'))await rutInsufficient(context);else await rutUnattended(context);
   const file='supabase/candidates/20261223090000_f2_rut_unattended';assert.throws(()=>psql(read(file+'.rollback.sql'),'postgres'),/RUT_ROLLBACK_HAS_HISTORY/);step('its rollback refuses to erase a recorded stop');
   console.log('RUT_UNATTENDED_PASS');}
  else if(delivery){await rutWalkthrough(context);
   const files=['20261223070000_f2_rut_qa_availability','20261223080000_f2_rut_close_guard','20261223090000_f2_rut_unattended'].map(f=>'supabase/candidates/'+f);for(const f of [...files].reverse())psql(read(f+'.rollback.sql'),'postgres');for(const f of files)psql(read(f+'.sql'),'postgres');step('the integration changes revert and install again as postgres');
   console.log('RUT_INTEGRATED_PASS');}
 else if(process.argv.includes('--rut-identity')){await rutIdentity();console.log('RUT_IDENTITY_PASS');} else{await(installedOnly?conflict():walkthrough());console.log(des06?'DES06_PASS':'DES_EVAL_STACK_PASS');}
}finally{
 for(const name of [rest,auth,db])docker(['rm','-f',name],{expect:false});
 docker(['network','rm',net],{expect:false});
}
