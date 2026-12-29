// Exclusivamente stack Supabase local efímero. No registra credenciales ni respuestas.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
const api=new URL(process.env.API_URL??'');
const db=new URL(process.env.DB_URL??'');
const service=process.env.SERVICE_ROLE_KEY,anon=process.env.ANON_KEY;
if(api.protocol!=='http:'||api.hostname!=='127.0.0.1'||db.hostname!=='127.0.0.1'||db.pathname!=='/postgres'||!service||!anon||process.env.NET09_LOCAL_STACK!=='yes')throw Error('LOCAL_STACK_REQUIRED');
const sql=(query,url=db.toString())=>execFileSync('psql',[url,'-X','-v','ON_ERROR_STOP=1','-Atq'],{input:query,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
const request=async(path,method,body,key=anon,token=key)=>{
 const res=await fetch(new URL(path,api),{method,headers:{apikey:key,Authorization:`Bearer ${token}`,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 let data=null;try{data=await res.json()}catch{}return {status:res.status,data};
};
const must=(value,stage)=>{if(!value)throw Error(stage)};
const password=`synthetic-${randomBytes(12).toString('hex')}`;
let restoreUrl=null;
try{
 const isSuper=sql("select rolsuper from pg_roles where rolname='postgres'");
 if(isSuper==='t'){
  const pass=randomBytes(24).toString('hex');
  sql(`create role net09_stack_bootstrap login superuser password '${pass}'; alter role postgres nosuperuser createrole createdb replication bypassrls;`);
  const bootstrap=new URL(db);bootstrap.username='net09_stack_bootstrap';bootstrap.password=pass;restoreUrl=bootstrap.toString();
 }else must(isSuper==='f','POSTGRES_ROLE_UNKNOWN');
 const candidate=readFileSync('docs/f2/net09-ro/migracion_revision/20261128011605_net09_ro_integrated_candidate.sql','utf8');
 sql(candidate);
 const users=[];
 for(const name of ['admin','route-a','route-b']){
  const email=`${name}@net09.example.invalid`;
  const u=await request('/auth/v1/admin/users','POST',{email,password,email_confirm:true},service,service);
  must(u.status===200||u.status===201,'AUTH_CREATE_'+u.status);
  const id=u.data?.id;must(typeof id==='string'&&/^[0-9a-f-]{36}$/i.test(id),'AUTH_ID');
  const profile=sql(`select coalesce(role::text,'NULL')||':'||is_active::text from public.profiles where id='${id}'::uuid`);
  must(profile==='NULL:false','PROFILE_TRIGGER');users.push({email,id});
 }
 sql(`update public.profiles set role='administrator',is_active=true where id='${users[0].id}'::uuid`);
 async function login(user){const r=await request('/auth/v1/token?grant_type=password','POST',{email:user.email,password});must(r.status===200&&r.data?.access_token,'LOGIN_'+r.status);return r.data.access_token}
 const admin=await login(users[0]);
 for(const u of users.slice(1)){
  let r=await request('/rest/v1/rpc/admin_set_user_role','POST',{target_user_id:u.id,new_role:'net09_viewer',correlation_id:null},anon,admin);must(r.status>=200&&r.status<300,'ASSIGN_ROLE_'+r.status);
  r=await request('/rest/v1/rpc/admin_set_user_active','POST',{target_user_id:u.id,active:true,correlation_id:null},anon,admin);must(r.status>=200&&r.status<300,'ACTIVATE_'+r.status);
 }
 const [a,b]=await Promise.all(users.slice(1).map(login));
 const fixture=readFileSync('docs/f2/net09-ro/f3c2_rutas_positivas.sql','utf8');
 const start=fixture.indexOf('insert into public.suppliers');const end=fixture.indexOf('set local session authorization authenticator');must(start>=0&&end>start,'FIXTURE_LAYOUT');
 let seed=fixture.slice(start,end).replaceAll('00000000-0000-4000-8000-000000000008',users[1].id).replaceAll('00000000-0000-4000-8000-000000000009',users[2].id);
 sql('begin;\n'+seed+'\ncommit;');
 const list=(token,offset)=>request('/rest/v1/rpc/t1_ro_routes_by_date_v1','POST',{p_route_date:'2031-02-03',p_limit:20,p_offset:offset},anon,token);
 const detail=(token,id)=>request('/rest/v1/rpc/t1_ro_route_detail_v1','POST',{p_route_id:id,p_line_limit:50},anon,token);
 let x=await list(a,0);must(x.status===200&&x.data?.items?.length===20&&x.data.hasMore,'LIST_FIRST');
 x=await list(a,20);must(x.status===200&&x.data?.items?.length===1&&!x.data.hasMore,'LIST_SECOND');
 x=await list(b,0);must(x.status===200&&x.data?.items?.length===1,'LIST_SECOND_ACTOR');
 x=await detail(a,'15000000-0000-4000-8000-000000000001');must(x.status===200&&x.data?.lines?.length===1&&x.data.lines[0].assigned===5,'DETAIL_ALLOWED');
 x=await detail(b,'15000000-0000-4000-8000-000000000001');must(x.status>=400,'DETAIL_CROSS_SCOPE');
 x=await request('/rest/v1/rpc/warehouse_t2_qa_list_contexts','POST',{},anon,a);must(x.status>=400,'LEGACY_QA_ACCESS');
 // Asociacion historica de conductor y objeto privado inventado, usando Storage real local.
 sql(`insert into public.drivers(id,profile_id,full_name,document_number,license_number,license_category,status) values('16000000-0000-4000-8000-000000000001','${users[1].id}'::uuid,'Conductor sintetico','DOC-QA','LIC-QA','QA','active'); update public.routes set driver_id='16000000-0000-4000-8000-000000000001' where id='15000000-0000-4000-8000-000000000001';`);
 const objectPath='/storage/v1/object/farm-reference-media/farms/11000000-0000-4000-8000-000000000001/references/synthetic.png';
 const payload=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 const storage=async(method,token,path=objectPath)=>fetch(new URL(path,api),{method,headers:{apikey:token===service?service:anon,Authorization:`Bearer ${token}`,'Content-Type':'image/png'},...(method==='POST'?{body:payload}:{})});
 let storageResult=await storage('POST',service);must(storageResult.ok,'STORAGE_SEED');
 storageResult=await storage('GET',admin,objectPath.replace('/object/','/object/authenticated/'));must(storageResult.ok,'STORAGE_ADMIN');
 storageResult=await storage('GET',a,objectPath.replace('/object/','/object/authenticated/'));must(!storageResult.ok,'STORAGE_HISTORICAL_DRIVER_READ');
 storageResult=await storage('POST',a,objectPath.replace('synthetic.png','unauthorized.png'));must(!storageResult.ok,'STORAGE_HISTORICAL_DRIVER_WRITE');
 sql(readFileSync('docs/f2/net09-ro/desactivacion_candidata.sql','utf8'));
 x=await list(a,0);must(x.status>=400,'DISABLED_ACCESS');
 must(sql(`select count(*) from net09_t1_private.route_grants where profile_id='${users[1].id}'::uuid and revoked_at is null`)==='21','GRANTS_PRESERVED');
 sql(readFileSync('docs/f2/net09-ro/recuperacion_candidata.sql','utf8'));
 x=await list(a,0);must(x.status===200&&x.data?.items?.length===20,'RECOVERED_ACCESS');
 sql(`update net09_t1_private.route_grants set revoked_at=now() where profile_id='${users[1].id}'::uuid and route_id='15000000-0000-4000-8000-000000000001'::uuid`);
 x=await detail(a,'15000000-0000-4000-8000-000000000001');must(x.status>=400,'REVOKED_ACCESS');
 x=await request('/rest/v1/rpc/admin_set_user_active','POST',{target_user_id:users[1].id,active:false,correlation_id:null},anon,admin);must(x.status>=200&&x.status<300,'DEACTIVATE');
 x=await list(a,0);must(x.status>=400,'INACTIVE_ACCESS');
 x=await request('/auth/v1/logout','POST',undefined,anon,b);must(x.status>=200&&x.status<300,'LOGOUT');
 x=await list(b,0);must(x.status>=400,'REVOKED_SESSION');
 console.log('F3C2 local Supabase Auth and PostgREST scoped access PASS');
}catch(error){
 const message=typeof error?.message==='string'&&/^[A-Z0-9_]+$/.test(error.message)?error.message:'SQL_OR_NETWORK_ERROR';
 console.error('F3C2 local stack stage failed:',message);process.exitCode=1;
}finally{
 if(restoreUrl)sql('alter role postgres superuser;',restoreUrl);
}
