// Candidate 8ec0b826dbe3bbb39cb9acfcaf8f241490426636, disposable stack only.
import {readFileSync} from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';

export async function testEvaluationBoundary({sql,request,anon,a,b}) {
  const path='labs/f45b-p07/f2-evaluation-8ec0b82.sql';
  assert.equal(execFileSync('git',['hash-object',path],{encoding:'utf8'}).trim(),'893fe815a95ba160d7df910c1d78a267c43f4a44','CANDIDATE_DRIFT');
  // Synthetic installer approximates known role attributes; its grant options
  // are explicit test prerequisites, not evidence of hosted privileges.
  sql(`create role f2_fixture_installer login password 'f2-synthetic-only' nosuperuser createrole bypassrls; grant create on database postgres to f2_fixture_installer; grant usage,create on schema public to f2_fixture_installer with grant option; grant usage on schema persist07_sales_api to f2_fixture_installer with grant option; grant execute on function public.p07_verified_order_scope_v1(date,text),persist07_sales_api.can_read_orders() to f2_fixture_installer with grant option`);
  console.log('EVAL_STAGE_BEFORE_INSTALL');
  const installerDb=new URL(process.env.DB_URL);installerDb.username='f2_fixture_installer';installerDb.password='f2-synthetic-only';
  // Probe PG17 membership semantics in rolled-back, synthetic transactions.
  for (const [label,adminClause] of [['DEFAULT',''],['CREATE_ADMIN',' ADMIN f2_fixture_installer']]) {
    const membership=`select 'probe_'||m.admin_option||','||m.inherit_option||','||m.set_option||','||g.rolname from pg_auth_members m join pg_roles r on r.oid=m.roleid join pg_roles u on u.oid=m.member join pg_roles g on g.oid=m.grantor where r.rolname='f2_probe_owner' and u.rolname='f2_fixture_installer' order by g.rolname`;
    const probe=`begin; create role f2_probe_owner nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls${adminClause}; ${membership}; grant f2_probe_owner to f2_fixture_installer with set true; ${membership}; grant f2_probe_owner to f2_fixture_installer with inherit false,set false; ${membership}; rollback;`;
    try { console.log('EVAL_PROBE_'+label,execFileSync('psql',[installerDb.toString(),'-X','-v','ON_ERROR_STOP=1','-Atq'],{input:probe,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim()); }
    catch(e) { console.log('EVAL_PROBE_'+label+'_ERROR',String(e.stderr??'').match(/ERROR:\s+([^\r\n]+)/)?.[1]??'SQL_FAILURE'); }
  }
  const candidate=readFileSync(path,'utf8');
  const forcedGuard=candidate.replace("if not coalesce((select rolsuper", "if true or not coalesce((select rolsuper");
  assert.notEqual(forcedGuard,candidate,'ROLLBACK_PROBE_GUARD');
  const failed=spawnSync('psql',[installerDb.toString(),'-X','-1','-v','ON_ERROR_STOP=1','-Atq'],{input:forcedGuard,encoding:'utf8',stdio:['pipe','pipe','pipe']});
  assert.notEqual(failed.status,0,'ROLLBACK_PROBE_MUST_FAIL');
  assert.equal(sql(`select (not exists(select 1 from pg_roles where rolname='f2_eval_executor') and to_regnamespace('f2_eval_private') is null and to_regprocedure('public.f2_eval_session_load(date)') is null)`),'t','ROLLBACK_PROBE_RESIDUE');
  console.log('EVAL_FORCED_GUARD_ROLLBACK_PASS');
  try { execFileSync('psql',[installerDb.toString(),'-X','-1','-v','ON_ERROR_STOP=1','-Atq'],{input:candidate,encoding:'utf8',stdio:['pipe','pipe','pipe']}); } catch (e) {
    const message=String(e.stderr??'');
    const kind=message.match(/ERROR:\s+([^\r\n]+)/)?.[1]??'SQL_FAILURE';
    console.error('EVAL_SYNTHETIC_INSTALL_ERROR',kind.slice(0,180)); throw e;
  }
  console.log('EVAL_STAGE_AFTER_INSTALL');
  assert.equal(sql(`select (not r.rolcanlogin and not r.rolsuper and not r.rolbypassrls and not r.rolinherit and not r.rolcreaterole) from pg_roles r where r.rolname='f2_eval_executor'`),'t');
  console.log('EVAL_ROLE_ATTRIBUTES_PASS');
  const installerMembership=execFileSync('psql',[installerDb.toString(),'-X','-v','ON_ERROR_STOP=1','-Atq'],{input:`select coalesce(bool_or(m.admin_option),false) and not coalesce(bool_or(m.inherit_option),false) and not coalesce(bool_or(m.set_option),false) from pg_auth_members m join pg_roles r on r.oid=m.roleid join pg_roles u on u.oid=m.member where r.rolname='f2_eval_executor' and u.rolname=current_user`,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
  assert.equal(installerMembership,'t');
  console.log('EVAL_INSTALLER_MEMBERSHIP_PASS');
  assert.equal(sql(`select (pg_get_userbyid(p.proowner)='f2_eval_executor') from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='f2_eval_session_save'`),'t');
  console.log('EVAL_FUNCTION_OWNER_PASS');
  assert.equal(sql(`select (not has_schema_privilege('authenticated','f2_eval_private','USAGE') and not has_table_privilege('f2_eval_executor','p07_verified_scope.order_grants','SELECT') and not has_table_privilege('f2_eval_executor','auth.sessions','SELECT'))`),'t');
  console.log('EVAL_STAGE_OWNER_CHECKS_PASS');
  const scopeAdmin=q=>execFileSync('psql',[installerDb.toString(),'-X','-1','-v','ON_ERROR_STOP=1','-Atq'],{input:`grant f2_eval_executor to f2_fixture_installer with set true; set role f2_eval_executor; ${q}; reset role; grant f2_eval_executor to f2_fixture_installer with set false;`,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
  scopeAdmin(`insert into f2_eval_private.actor_scope(actor,day,expires_at) values ('${a.id}','2026-12-01',clock_timestamp()+interval '1 hour')`);
  sql(`notify pgrst,'reload schema'`);
  await new Promise(resolve=>setTimeout(resolve,1200));
  const call=(name,body,token=a.token)=>request(`/rest/v1/rpc/f2_eval_session_${name}`,body,anon,token);
  const day={p_day:'2026-12-01'},requestId='72000000-0000-4000-8000-000000000001';
  const payload={plans:[{id:'a',orderId:'101',lineId:'l',crates:5}],captures:[],history:[],trailers:[]};
  const save={...day,p_expected:0,p_request:requestId,p_payload:payload};
  let r=await call('load',day);if(r.status!==200)console.error('EVAL_SYNTHETIC_LOAD_STATUS',r.status,r.value?.code??'unknown');assert.equal(r.status,200);assert.equal(r.value.revision,0);
  r=await call('save',save);assert.equal(r.status,200);assert.equal(r.value.revision,1);assert.equal(r.value.replayed,false);
  r=await call('save',save);assert.equal(r.status,200);assert.equal(r.value.replayed,true);
  r=await call('save',{...save,p_payload:{...payload,trailers:[{id:'changed'}]}});assert.ok(r.status>=400);
  r=await call('load',day);assert.equal(r.status,200);assert.equal(r.value.revision,1);
  r=await call('receipt',{...day,p_request:requestId});assert.equal(r.status,200);assert.equal(r.value.found,true);
  sql(`update persist07_sales_api.individual_read_grants set revoked_at=clock_timestamp() where profile_id='${a.id}'`);
  for(const result of [await call('load',day),await call('save',save),await call('receipt',{...day,p_request:requestId})]) assert.ok(result.status>=400);
  sql(`update persist07_sales_api.individual_read_grants set revoked_at=null where profile_id='${a.id}'`);
  for(const result of [await call('load',day,b.token),await call('load',{p_day:'2026-12-02'}),await call('load',day,anon),await call('receipt',{...day,p_request:requestId},b.token)]) assert.ok(result.status>=400);
  sql(`update p07_verified_scope.order_grants set revoked_at=clock_timestamp() where profile_id='${a.id}' and header_id='101' and delivery_date='2026-12-01'`);
  for(const result of [await call('load',day),await call('save',save),await call('receipt',{...day,p_request:requestId})]) assert.ok(result.status>=400);
  sql(`update p07_verified_scope.order_grants set revoked_at=null,expires_at=clock_timestamp()-interval '1 second' where profile_id='${a.id}' and header_id='101' and delivery_date='2026-12-01'`);
  assert.ok((await call('load',day)).status>=400);
  sql(`update p07_verified_scope.order_grants set expires_at=clock_timestamp()+interval '1 hour' where profile_id='${a.id}' and header_id='101' and delivery_date='2026-12-01'`);
  scopeAdmin(`update f2_eval_private.actor_scope set revoked_at=clock_timestamp() where actor='${a.id}'`);
  assert.ok((await call('load',day)).status>=400);
  scopeAdmin(`update f2_eval_private.actor_scope set revoked_at=null where actor='${a.id}'`);
  sql(`update public.profiles set is_active=false where id='${a.id}'`);
  assert.ok((await call('load',day)).status>=400);
  sql(`update public.profiles set is_active=true where id='${a.id}'`);
  // Destructive only inside a rolled-back disposable fixture. Real data needs
  // custody and a separately reviewed reversal before any DROP is considered.
  const reverse=`begin;
    grant f2_eval_executor to f2_fixture_installer with set true;
    set role f2_eval_executor;
    drop function public.f2_eval_session_load(date),public.f2_eval_session_save(date,bigint,uuid,jsonb),public.f2_eval_session_receipt(date,uuid);
    drop schema f2_eval_private cascade;
    reset role;
    revoke execute on function public.p07_verified_order_scope_v1(date,text),persist07_sales_api.can_read_orders() from f2_eval_executor;
    revoke usage on schema public,persist07_sales_api from f2_eval_executor;
    drop role f2_eval_executor;
    do $$begin if exists(select 1 from pg_roles where rolname='f2_eval_executor') or to_regnamespace('f2_eval_private') is not null or to_regprocedure('public.f2_eval_session_load(date)') is not null then raise exception 'EVAL_REVERSE_RESIDUE'; end if; end$$;
    rollback;`;
  try { execFileSync('psql',[installerDb.toString(),'-X','-v','ON_ERROR_STOP=1','-Atq'],{input:reverse,encoding:'utf8',stdio:['pipe','pipe','pipe']}); }
  catch(e) { console.error('EVAL_SYNTHETIC_REVERSE_ERROR',String(e.stderr??'').match(/ERROR:\s+([^\r\n]+)/)?.[1]??'SQL_FAILURE'); throw e; }
  assert.equal(scopeAdmin(`select count(*) from f2_eval_private.session_current`),'1','REVERSE_ROLLBACK_MUST_RESTORE_FIXTURE');
  r=await call('load',day);assert.equal(r.status,200);assert.equal(r.value.revision,1);
  console.log('EVAL_DISPOSABLE_FULL_REVERSE_ROLLBACK_PASS');
  console.log('F2_EVALUATION_LOCAL_AUTH_POSTGREST_PASS');
}
