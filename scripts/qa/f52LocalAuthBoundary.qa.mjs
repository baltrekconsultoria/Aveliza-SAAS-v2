// Only the validated disposable Supabase stack. No hosted requests or output of secrets.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
const db=new URL(process.env.DB_URL??''),api=new URL(process.env.API_URL??'');
const anon=process.env.ANON_KEY,service=process.env.SERVICE_ROLE_KEY;
if(process.env.NET09_LOCAL_STACK!=='yes'||db.hostname!=='127.0.0.1'||db.port!=='58422'||db.pathname!=='/postgres'||api.hostname!=='127.0.0.1'||api.port!=='58421'||!anon||!service)throw Error('LOCAL_STACK_REQUIRED');
const sql=q=>{try{return execFileSync('psql',[db.toString(),'-X','-v','ON_ERROR_STOP=1','-Atq'],{input:q,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim()}catch(e){const m=String(e.stderr??'').match(/ERROR:\s+([A-Za-z0-9_ ]+)/);throw Error(m?'SQL_'+m[1].trim().toUpperCase().replaceAll(' ','_'):'SQL_FAILURE')}};
const request=async(path,body,key=anon,token=key)=>{const r=await fetch(new URL(path,api),{method:'POST',headers:{apikey:key,Authorization:`Bearer ${token}`,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});let data=null;try{data=await r.json()}catch{}return {status:r.status,data}};
const must=(x,m)=>{if(!x)throw Error(m)};
try{
 const files=['labs/f2-live31-ledger/01-schema.sql','labs/f2-live32-planning/01-extension.sql','labs/f2-live51-dispatch/01-extension.sql','labs/f2-live51-dispatch/03-boundary-fixture.sql','labs/f2-live51-dispatch/08-atomic-batch-fixture.sql'];
 for(const file of files){let source=readFileSync(file,'utf8');const guard=/current_database\(\) !~ '\^f2_ledger_f31_qa\(\[0-9\]\+\)\?\$' OR current_setting\('port'\)\s*<>\s*'58491'/;must(guard.test(source),'FIXTURE_GUARD');source=source.replace(guard,"current_database() <> 'postgres' OR current_setting('port') <> '5432'");if(file.endsWith('03-boundary-fixture.sql')){const marker='REVOKE ALL ON SCHEMA f31_ledger,f32_lab,f51_lab FROM PUBLIC;';must(source.includes(marker),'ROLE_FIXTURE_LAYOUT');source=source.replace(marker,'GRANT f51_boundary_owner TO postgres WITH SET TRUE;\n'+marker)}sql(source)}
 sql(readFileSync('labs/f2-live51-dispatch/07-supabase-auth-fixture.sql','utf8'));
 const password=`qa-${randomBytes(12).toString('hex')}`,users=[];
 for(const name of ['a','b']){const email=`f52-${name}-${randomBytes(5).toString('hex')}@example.invalid`;const r=await request('/auth/v1/admin/users',{email,password,email_confirm:true},service,service);must((r.status===200||r.status===201)&&/^[0-9a-f-]{36}$/i.test(r.data?.id??''),'AUTH_CREATE');const login=await request('/auth/v1/token?grant_type=password',{email,password});must(login.status===200&&login.data?.access_token,'AUTH_LOGIN');users.push({id:r.data.id,token:login.data.access_token})}
 sql(`update public.profiles set is_active=true,role='net09_viewer' where id in ('${users[0].id}', '${users[1].id}')`);
 const actor=users[0].id;
 sql(`INSERT INTO f31_ledger.day_lock VALUES ('2031-02-03'); INSERT INTO f31_ledger.demand VALUES ('d1','v1','male','JABAS',30); INSERT INTO f31_ledger.resource VALUES ('r1','source','male','JABAS',25); INSERT INTO f31_ledger.resource_ledger VALUES ('r1',0); INSERT INTO f32_lab.resource_state(resource_id) VALUES ('r1'); INSERT INTO f32_lab.order_ref VALUES ('2031-02-03','d1','o1'); INSERT INTO f32_lab.truck_ref VALUES ('2031-02-03','t1'); INSERT INTO f51_private.actor_scope VALUES ('${actor}','2031-02-03','${actor}','00000000-0000-4000-8000-000000000021',clock_timestamp()+interval '1 hour',NULL); INSERT INTO f51_private.resource_destination VALUES ('r1','00000000-0000-4000-8000-000000000021'); INSERT INTO f51_private.operation_scope(actor,day,operation,kind,reference,expires_at) SELECT '${actor}'::uuid,'2031-02-03',o.operation,r.kind,r.reference,clock_timestamp()+interval '1 hour' FROM (VALUES ('read'),('save'),('capture')) o(operation) CROSS JOIN (VALUES ('program','p1'),('program','p2'),('demand','d1'),('resource','r1'),('order','o1'),('truck','t1')) r(kind,reference); NOTIFY pgrst,'reload schema';`);
 await new Promise(r=>setTimeout(r,1200));
 const save={p_request:'00000000-0000-4000-8000-000000000101',p_id:'p1',p_day:'2031-02-03',p_demand:'d1',p_resource:'r1',p_source:'v1',p_expected:0,p_quantity:10,p_assignments:[{order:'o1',truck:'t1',quantity:10}]};
 let r=await request('/rest/v1/rpc/f52_fixture_save',save,anon,users[1].token);must(r.status>=400,'CROSS_ACTOR_DENIED');
 r=await request('/rest/v1/rpc/f52_fixture_save',save,anon,users[0].token);must(r.status===200&&r.data?.revision===1&&!r.data?.replayed,'AUTHORIZED_SAVE');
 r=await request('/rest/v1/rpc/f52_fixture_save',save,anon,users[0].token);must(r.status===200&&r.data?.replayed,'REPLAY');
 const capture={p_request:'00000000-0000-4000-8000-000000000102',p_day:'2031-02-03',p_program:'p1',p_order:'o1',p_truck:'t1',p_quantity:4};
 r=await request('/rest/v1/rpc/f52_fixture_capture',capture,anon,users[0].token);must(r.status===200,'CAPTURE');
 r=await request('/rest/v1/rpc/f52_fixture_receipt',{p_day:'2031-02-03',p_request:save.p_request},anon,users[0].token);must(r.status===200&&r.data?.revision===1,'RECEIPT_RECOVERY');
 r=await request('/rest/v1/rpc/f52_fixture_receipt',{p_day:'2031-02-03',p_request:save.p_request},anon,users[1].token);must(r.status>=400,'RECEIPT_OTHER_ACTOR_DENIED');
 r=await request('/rest/v1/rpc/f52_fixture_save',{...save,p_request:'00000000-0000-4000-8000-000000000103',p_expected:1,p_quantity:5,p_assignments:[]},anon,users[0].token);must(r.status>=400,'WEIGHED_PROTECTED');
 const batch={p_request:'00000000-0000-4000-8000-000000000110',p_day:'2031-02-03',p_items:[{id:'p2',demand:'d1',resource:'r1',source:'v1',expected:0,quantity:5,assignments:[]}]};
 r=await request('/rest/v1/rpc/f54_fixture_save_batch',batch,anon,users[0].token);must(r.status===200&&r.data?.items?.[0]?.revision===1&&!r.data?.replayed,'BATCH_SAVE');
 r=await request('/rest/v1/rpc/f54_fixture_save_batch',batch,anon,users[0].token);must(r.status===200&&r.data?.replayed,'BATCH_REPLAY');
 r=await request('/rest/v1/rpc/f54_fixture_read_batch',{p_day:batch.p_day,p_request:batch.p_request},anon,users[0].token);must(r.status===200&&r.data?.items?.[0]?.revision===1,'BATCH_RECEIPT');
 sql(`UPDATE f51_private.operation_scope SET revoked_at=clock_timestamp() WHERE actor='${actor}' AND operation='capture' AND kind='truck' AND reference='t1'`);
 r=await request('/rest/v1/rpc/f52_fixture_capture',capture,anon,users[0].token);must(r.status>=400,'REVOKED_SCOPE_REPLAY_DENIED');
 sql(`update public.profiles set is_active=false where id='${actor}'`);
 r=await request('/rest/v1/rpc/f52_fixture_receipt',{p_day:'2031-02-03',p_request:save.p_request},anon,users[0].token);must(r.status>=400,'INACTIVE_PROFILE_DENIED');
 sql(`update public.profiles set is_active=true where id='${actor}'`);
 r=await request('/auth/v1/logout',undefined,anon,users[0].token);must(r.status>=200&&r.status<300,'AUTH_LOGOUT');
 r=await request('/rest/v1/rpc/f52_fixture_save',save,anon,users[0].token);must(r.status>=400,'LOGOUT_REPLAY_DENIED');
 r=await request('/rest/v1/rpc/f52_fixture_receipt',{p_day:'2031-02-03',p_request:save.p_request},anon,users[0].token);must(r.status>=400,'LOGOUT_RECEIPT_DENIED');
 must(sql("SELECT count(*) FROM f51_lab.weighings")==='1','CAPTURE_COUNT');
 console.log('F52_LOCAL_AUTH_POSTGREST_BOUNDARY_PASS');
}catch(error){console.error('F52_LOCAL_STAGE_FAILED',typeof error?.message==='string'&&/^[A-Z0-9_]+$/.test(error.message)?error.message:'SQL_OR_NETWORK');process.exitCode=1}