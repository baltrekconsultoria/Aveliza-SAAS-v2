// Disposable Supabase CLI stack only; never connect to an external project.
import {execFileSync,spawnSync} from 'node:child_process';
import {readFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const api=new URL(process.env.API_URL??''),db=new URL(process.env.DB_URL??'');
const service=process.env.SERVICE_ROLE_KEY,anon=process.env.ANON_KEY;
if(process.env.F48B_LOCAL_STACK!=='yes'||api.protocol!=='http:'||api.hostname!=='127.0.0.1'||db.hostname!=='127.0.0.1'||db.pathname!=='/postgres'||!service||!anon)throw Error('LOCAL_STACK_REQUIRED');
const sql=query=>execFileSync('psql',[db.toString(),'-X','-v','ON_ERROR_STOP=1','-Atq'],{input:query,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
const request=async(path,body,key,token=key)=>{const r=await fetch(new URL(path,api),{method:'POST',headers:{apikey:key,Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body)});let value;try{value=await r.json()}catch{}return {status:r.status,value}};
try{
 sql(readFileSync('labs/f45b-p07/p07-individual-synthetic.sql','utf8'));
 const candidate=readFileSync('labs/f45b-p07/p07_scope_candidate.sql','utf8');
 const migration=readFileSync('labs/f48b-migration/supabase/migrations/20261207215914_f48b_p07_scoped_read.sql','utf8');
 assert.equal(migration,candidate,'MIGRATION_CONTENT_DRIFT');sql(migration);
 const postflight=sql(readFileSync('labs/f50b/P07-Postflight-Readonly.sql','utf8'));
 assert.match(postflight,/^t\|t\|t\|t/m);assert.match(postflight,/p07_verified_order_scope_v1\|t\|[^|]+\|t\|t\|t/);assert.match(postflight,/p07_verified_order_granted_ids_v1\|t\|[^|]+\|t\|t\|t/);
 const password=`synthetic-${randomBytes(16).toString('hex')}`;
 async function user(label){const email=`${label}@f48b.example.invalid`;const created=await request('/auth/v1/admin/users',{email,password,email_confirm:true},service);assert.ok([200,201].includes(created.status));const id=created.value?.id;assert.match(id,/^[0-9a-f-]{36}$/i);sql(`update public.profiles set role='net09_viewer',is_active=true where id='${id}'::uuid`);const login=await request('/auth/v1/token?grant_type=password',{email,password},anon);assert.equal(login.status,200);return {id,token:login.value.access_token}}
 const a=await user('a'),b=await user('b');
 sql(`insert into p07_verified_scope.order_grants(profile_id,header_id,delivery_date,expires_at) values ('${a.id}','101','2026-12-01',now()+interval '1 hour')`);
 const existing=execFileSync('psql',[db.toString(),'-X','-v','ON_ERROR_STOP=1','-v',`actor_id=${a.id}`,'-Atq'],{input:readFileSync('labs/f50b/P07-Existing-Grants-Readonly.sql','utf8'),encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
 assert.equal(JSON.parse(existing)[0].id,'101');
 const check=(token,id,day='2026-12-01')=>request('/rest/v1/rpc/p07_verified_order_scope_v1',{p_delivery_date:day,p_header_id:id},anon,token);
 const list=(token,cursor=null)=>request('/rest/v1/rpc/p07_verified_order_granted_ids_v1',{p_delivery_date:'2026-12-01',p_after_header_id:cursor},anon,token);
 let r=await check(a.token,'101');assert.equal(r.status,200);assert.equal(r.value,false);
 sql(`insert into persist07_sales_api.individual_read_grants(profile_id) values ('${a.id}')`);
 r=await check(a.token,'101');assert.equal(r.status,200);assert.equal(r.value,true);
 for(const x of [await check(b.token,'101'),await check(a.token,'102'),await check(a.token,'101','2026-12-02')]){assert.equal(x.status,200);assert.equal(x.value,false)}
 r=await list(a.token);assert.equal(r.status,200);assert.deepEqual(r.value,{ids:['101'],has_more:false,next_cursor:null});
 r=await list(b.token);assert.ok(r.status>=400);
 sql(`insert into p07_verified_scope.order_grants(profile_id,header_id,delivery_date,expires_at) select '${a.id}',n::text,'2026-12-01',now()+interval '1 hour' from generate_series(1000,1100) n`);
 r=await list(a.token);assert.equal(r.status,200);assert.equal(r.value.ids.length,100);assert.equal(r.value.has_more,true);const first=r.value.ids,cursor=r.value.next_cursor;
 r=await list(a.token,cursor);assert.equal(r.status,200);assert.equal(r.value.ids.length,2);assert.equal(r.value.has_more,false);assert.equal(r.value.next_cursor,null);assert.equal(new Set([...first,...r.value.ids]).size,102);
 sql(`update p07_verified_scope.order_grants set revoked_at=now() where profile_id='${a.id}'::uuid`);
 r=await check(a.token,'101');assert.equal(r.value,false);r=await list(a.token);assert.deepEqual(r.value.ids,[]);
 sql(`update p07_verified_scope.order_grants set revoked_at=null,expires_at=now()-interval '1 second' where profile_id='${a.id}'::uuid`);
 r=await check(a.token,'101');assert.equal(r.value,false);
 sql(`update p07_verified_scope.order_grants set expires_at=now()+interval '1 hour' where profile_id='${a.id}'::uuid; update persist07_sales_api.individual_read_grants set revoked_at=now() where profile_id='${a.id}'::uuid`);
 r=await check(a.token,'101');assert.equal(r.value,false);
 r=await request('/rest/v1/rpc/p07_verified_order_scope_v1',{p_delivery_date:'2026-12-01',p_header_id:'101'},anon,anon);assert.ok(r.status>=400);
 // Batch admission against synthetic identities only, with a private approved manifest.
 sql(`update public.profiles set role='net09_viewer' where id='${a.id}'::uuid`);
 sql(`insert into p07_verified_scope.order_grants(profile_id,header_id,delivery_date,expires_at) values ('${a.id}','2000','2026-12-01','2026-11-20T00:00:00Z')`);
 const manifest=[{header_id:'2000',delivery_date:'2026-12-01',action:'renew',expected_expires_at:'2026-11-20T00:00:00Z'},{header_id:'2001',delivery_date:'2026-12-01',action:'create'},{header_id:'2002',delivery_date:'2026-12-01',action:'create'}];
 const fingerprint=createHash('md5').update('2026-12-01:2000,2026-12-01:2001,2026-12-01:2002').digest('hex');
 const template=readFileSync('labs/f45b-p07/P07_LOTE_AUTORIZADO_BORRADOR.sql','utf8').replace('ROLLBACK;',"SELECT 'F48B_BATCH='||count(*) FROM f48b_before; ROLLBACK;");
 const vars={actor_id:a.id,expiry:new Date(Date.now()+3600000).toISOString(),approved_md5:fingerprint,manifest_json:JSON.stringify(manifest)};
 const args=[db.toString(),'-X','-v','ON_ERROR_STOP=1','-Atq',...Object.entries(vars).flatMap(([k,v])=>['-v',`${k}=${v}`])];
 const result=execFileSync('psql',args,{input:template,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();assert.equal(result,'F48B_BATCH=3');
 assert.equal(sql("select count(*) from p07_verified_scope.order_grants where header_id in ('2001','2002')"),'0');
 const before=manifest.map(m=>({actor:a.id,header_id:m.header_id,delivery_date:m.delivery_date,action:m.action,prior_expiry:m.expected_expires_at??null,new_expiry:vars.expiry}));
 const admission=readFileSync('labs/f45b-p07/P07_LOTE_AUTORIZADO_BORRADOR.sql','utf8').replace('ROLLBACK;','');
 const reversal=readFileSync('labs/f45b-p07/P07_REVERSION_LOTE_BORRADOR.sql','utf8').replace('BEGIN;','').replace('ROLLBACK;',"SELECT 'F49B_REVERSED='||count(*) FROM f49b_reverse; ROLLBACK;");
 const reverseArgs=[...args,'-v',`before_json=${JSON.stringify(before)}`];
 assert.equal(execFileSync('psql',reverseArgs,{input:admission+'\n'+reversal,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim(),'F49B_REVERSED=3');
 const stale=before.map((x,i)=>i?x:{...x,new_expiry:'2026-01-01T00:00:00Z'});
 assert.notEqual(spawnSync('psql',[...args,'-v',`before_json=${JSON.stringify(stale)}`],{input:admission+'\n'+reversal,encoding:'utf8',timeout:10000}).status,0);
 // Exercise the actual commit candidates, including failure to save the before-image.
 const temp=mkdtempSync(join(tmpdir(),'f51b-p07-'));
 const committed=readFileSync('labs/f51b/p07-grant.sql','utf8');
 assert.notEqual(spawnSync('psql',[...args,'-v',`before_path=${join(temp,'missing','before.json')}`],{input:committed,encoding:'utf8'}).status,0);
 if (process.platform !== "win32") assert.notEqual(spawnSync("psql",[...args,"-v","before_path=/dev/full"],{input:committed,encoding:"utf8"}).status,0);
 assert.equal(sql("select count(*) from p07_verified_scope.order_grants where header_id in ('2001','2002')"),'0');
 const imagePath=join(temp,'before.json');
 execFileSync('psql',[...args,'-v',`before_path=${imagePath}`],{input:committed,encoding:'utf8',stdio:['pipe','pipe','pipe']});
 const actualBefore=JSON.parse(readFileSync(imagePath,'utf8'));assert.equal(actualBefore.length,3);
 assert.equal(sql("select count(*) from p07_verified_scope.order_grants where header_id in ('2001','2002') and revoked_at is null"),'2');
 execFileSync('psql',[...args,'-v',`before_json=${JSON.stringify(actualBefore)}`],{input:readFileSync('labs/f51b/p07-reverse.sql','utf8'),encoding:'utf8',stdio:['pipe','pipe','pipe']});
 assert.equal(sql("select count(*) from p07_verified_scope.order_grants where header_id in ('2001','2002') and revoked_at is not null"),'2');
 console.log('F48B_LOCAL_AUTH_POSTGREST_SCOPE_PASS');
}catch{console.error('F48B_LOCAL_AUTH_POSTGREST_SCOPE_FAIL');process.exitCode=1}
