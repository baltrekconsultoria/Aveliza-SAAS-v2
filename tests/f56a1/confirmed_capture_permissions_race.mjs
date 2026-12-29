// Run only against the existing disposable PES-02 PostgreSQL fixture.
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const psql=process.env.PES_PSQL;if(!psql)throw Error('PES_PSQL required');
const run=sql=>new Promise((resolve,reject)=>{const p=spawn(psql,['-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-c',sql],{env:process.env});let out='',err='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d);p.on('error',reject);p.on('close',c=>c?reject(Error(err)):resolve(out.trim()));});
const id='70000000-0000-4000-8000-000000000007',day='2026-12-01';
const base="public.doc(array[public.plan('a','j','PES',3,2,1)],array['PES'],'[\"PES\"]')";
const payload=base+"||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('race','a','PES')))";
async function prepare(){
 await run("truncate f2_eval_private.session_current, f2_eval_private.session_history, f2_eval_private.receipts; update f2_eval_private.actor_scope set revoked_at=null,expires_at=now()+interval '1 hour'; update f2_eval_private.day_members set revoked_at=null,expires_at=now()+interval '1 hour'; update f2_eval_private.order_limits set expires_at=now()+interval '1 hour'; update public.site_users set site_id='5a000000-0000-4000-8000-000000000001' where profile_id='"+id+"'");
 assert.match(await run("set session authorization authenticator; set role authenticated; select public.t_save(2,"+base+");"),/OK/);
}
async function scenario(name,change,expected,expectWait){
 await prepare();
 let ended=false;const transaction=run('begin; '+change+'; select pg_sleep(3); commit;').then(x=>{ended=true;return x});
 await new Promise(r=>setTimeout(r,700));
 const result=await run("set session authorization authenticator; set role authenticated; select public.t_save(7,"+payload+");");
 const finishedBeforeCommit=!ended;await transaction;
 assert.match(result,expected);assert.equal(finishedBeforeCommit,!expectWait,name);
 console.log(name+': '+result+' revocador_pendiente='+finishedBeforeCommit);
}
await scenario('ACTOR_SCOPE_REVOKE', "update f2_eval_private.actor_scope set revoked_at=now() where actor='"+id+"' and day='"+day+"'",/EVAL_DENIED/,true);
await scenario('MEMBER_REVOKE', "update f2_eval_private.day_members set revoked_at=now() where actor='"+id+"' and day='"+day+"'",/EVAL_CAPTURE_DENIED/,true);
await scenario('SITE_CHANGE', "update public.site_users set site_id='5a000000-0000-4000-8000-000000000002' where profile_id='"+id+"'",/^OK$/,false);

async function captureFirst(name,table){
 await prepare();
 const capture=run("set session authorization authenticator; set role authenticated; begin; select public.t_save(7,"+payload+"); select pg_sleep(3); commit");
 await new Promise(r=>setTimeout(r,700));
 let revoked=false;
 const revoke=run("update f2_eval_private."+table+" set revoked_at=now() where actor='"+id+"' and day='"+day+"' returning 'REVOKED'").then(x=>{revoked=true;return x});
 await new Promise(r=>setTimeout(r,500));assert.equal(revoked,false,name+' waits for capture');
 assert.match(await capture,/OK/);assert.match(await revoke,/REVOKED/);console.log(name+': captura primero; revocación esperó');
}
await captureFirst('ACTOR_SCOPE_CAPTURE_FIRST','actor_scope');
await captureFirst('MEMBER_CAPTURE_FIRST','day_members');
const supervisor='70000000-0000-4000-8000-000000000001';
await run("truncate f2_eval_private.session_current, f2_eval_private.session_history, f2_eval_private.receipts; update f2_eval_private.actor_scope set revoked_at=null,expires_at=now()+interval '1 hour'; update f2_eval_private.supervisor_scope set revoked_at=null,expires_at=now()+interval '1 hour'; update f2_eval_private.order_limits set expires_at=now()+interval '1 hour'");
assert.match(await run("set session authorization authenticator; set role authenticated; select public.t_save(1,"+base+");"),/OK/);
let supervisorDone=false;
const revoking=run("begin; update f2_eval_private.supervisor_scope set revoked_at=now() where actor='"+supervisor+"' and day='"+day+"'; select pg_sleep(3); commit").then(()=>{supervisorDone=true});
await new Promise(r=>setTimeout(r,700));
const supervisorResult=await run("set session authorization authenticator; set role authenticated; select public.t_save(1,"+payload+");");
assert.match(supervisorResult,/EVAL_CAPTURE_DENIED/);assert.equal(supervisorDone,true);await revoking;
console.log('SUPERVISOR_REVOKE: '+supervisorResult+' revocador_pendiente=false');
await run("update f2_eval_private.supervisor_scope set revoked_at=null where actor='"+supervisor+"' and day='"+day+"'");
await run("update f2_eval_private.actor_scope set revoked_at=null; update f2_eval_private.day_members set revoked_at=null; update public.site_users set site_id='5a000000-0000-4000-8000-000000000001' where profile_id='"+id+"'");
