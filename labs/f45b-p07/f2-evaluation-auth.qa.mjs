// Candidate 769af6839d66daa86bb719715ad2afb6f76aab86, disposable stack only.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

export async function testEvaluationBoundary({sql,request,anon,a,b}) {
  const path='labs/f45b-p07/f2-evaluation-769af68.sql';
  assert.equal(execFileSync('git',['hash-object',path],{encoding:'utf8'}).trim(),'bb895bd9061e751447d7798fa8105b84a6d98dec','CANDIDATE_DRIFT');
  sql(readFileSync(path,'utf8'));
  sql(`insert into f2_eval_private.actor_scope(actor,day,expires_at) values ('${a.id}','2026-12-01',clock_timestamp()+interval '1 hour'); notify pgrst,'reload schema';`);
  await new Promise(resolve=>setTimeout(resolve,1200));
  const call=(name,body,token=a.token)=>request(`/rest/v1/rpc/f2_eval_session_${name}`,body,anon,token);
  const day={p_day:'2026-12-01'},requestId='72000000-0000-4000-8000-000000000001';
  const payload={plans:[{id:'a',orderId:'101',lineId:'l',crates:5}],captures:[],history:[],trailers:[]};
  const save={...day,p_expected:0,p_request:requestId,p_payload:payload};
  let r=await call('load',day);assert.equal(r.status,200);assert.equal(r.value.revision,0);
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
  sql(`update p07_verified_scope.order_grants set expires_at=clock_timestamp()+interval '1 hour' where profile_id='${a.id}' and header_id='101' and delivery_date='2026-12-01'; update f2_eval_private.actor_scope set revoked_at=clock_timestamp() where actor='${a.id}'`);
  assert.ok((await call('load',day)).status>=400);
  sql(`update f2_eval_private.actor_scope set revoked_at=null where actor='${a.id}'; update public.profiles set is_active=false where id='${a.id}'`);
  assert.ok((await call('load',day)).status>=400);
  sql(`update public.profiles set is_active=true where id='${a.id}'`);
  console.log('F2_EVALUATION_LOCAL_AUTH_POSTGREST_PASS');
}
