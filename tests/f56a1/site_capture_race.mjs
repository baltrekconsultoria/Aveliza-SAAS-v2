// Requires the existing T2/PES fixture plus PES-02 and PES-02C candidates.
import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const psql=process.env.PES_PSQL;if(!psql)throw Error('PES_PSQL required');
const run=sql=>new Promise((resolve,reject)=>{const p=spawn(psql,['-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-c',sql],{env:process.env});let out='',err='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d);p.on('error',reject);p.on('close',c=>c?reject(Error(err)):resolve(out.trim()));});
const a='70000000-0000-4000-8000-000000000007',sa='5a000000-0000-4000-8000-000000000001',sb='5a000000-0000-4000-8000-000000000002';
const base="public.doc(array[public.plan('a','j','PES',3,2,1)],array['PES'],'[\"PES\"]')";
const capture="set session authorization authenticator;set role authenticated;select public.t_save(7,"+base+"||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('c','a','PES'))))";
async function prepare(fallback=false){
 await run("truncate f2_eval_private.session_current, f2_eval_private.session_history, f2_eval_private.receipts; update f2_eval_private.actor_scope set revoked_at=null,expires_at=now()+interval '1 hour'; update f2_eval_private.day_members set revoked_at=null,expires_at=now()+interval '1 hour'; update f2_eval_private.order_limits set expires_at=now()+interval '1 hour'; update public.sites set is_active=true; insert into public.site_users(profile_id,site_id) values('"+a+"','"+sa+"') on conflict(profile_id) do update set site_id=excluded.site_id");
 if(fallback)await run("delete from public.site_users where profile_id='"+a+"';update public.sites set is_active=false where id='"+sb+"'");
 assert.match(await run("set session authorization authenticator;set role authenticated;select public.t_save(2,"+base+")"),/OK/);
}
async function writerFirst(name,sql,fallback=false){
 await prepare(fallback);let done=false;
 const change=run('begin;'+sql+';select pg_sleep(3);commit').then(()=>{done=true});
 await new Promise(r=>setTimeout(r,700));const result=await run(capture);assert.equal(done,true,name+' debe esperar a la modificación');await change;
 assert.match(result,/EVAL_CAPTURE_DENIED/,name);console.log(name+': '+result);
}
await writerFirst('SITE_EXPLICIT_UPDATE',"update public.site_users set site_id='"+sb+"' where profile_id='"+a+"'");
await writerFirst('SITE_EXPLICIT_DEACTIVATE',"update public.sites set is_active=false where id='"+sa+"'");
await writerFirst('SITE_FALLBACK_TO_EXPLICIT',"insert into public.site_users(profile_id,site_id) values('"+a+"','"+sb+"')",true);
await writerFirst('SITE_FALLBACK_ACTIVE_SET',"update public.sites set is_active=true where id='"+sb+"'",true);
await prepare();
let unrelatedDone=false;
const unrelated=run("begin;update public.site_users set site_id='"+sa+"' where profile_id='70000000-0000-4000-8000-000000000005';select pg_sleep(3);commit").then(()=>{unrelatedDone=true});
await new Promise(r=>setTimeout(r,700));const independent=await run(capture);assert.equal(unrelatedDone,false,'otro actor no debe bloquear la captura');assert.match(independent,/OK/);await unrelated;
console.log('SITE_UNRELATED_ACTOR: captura no esperó');
await prepare();
const first=run('begin;'+capture+';select pg_sleep(3);commit');
await new Promise(r=>setTimeout(r,700));let changed=false;
const second=run("update public.site_users set site_id='"+sb+"' where profile_id='"+a+"' returning 'UPDATED'").then(x=>{changed=true;return x},e=>{changed=true;return e.message});
await new Promise(r=>setTimeout(r,500));assert.equal(changed,true,'el cambio debe pedir reintento sin esperar');assert.match(await second,/F2_SITE_RETRY/);assert.match(await first,/OK/);
console.log('SITE_CAPTURE_FIRST: captura completó y cambio pide reintento');
// Two administrative batches acquire the administrative mutex before any tuple locks.
await prepare();let batch2Done=false;
const batch1=run("begin;update public.site_users set site_id='"+sb+"' where profile_id='"+a+"';select pg_sleep(2);update public.site_users set site_id='"+sa+"' where profile_id='70000000-0000-4000-8000-000000000005';commit");
await new Promise(r=>setTimeout(r,500));
const batch2=run("begin;update public.site_users set site_id='"+sb+"' where profile_id='70000000-0000-4000-8000-000000000005';select pg_sleep(1);update public.site_users set site_id='"+sa+"' where profile_id='"+a+"';commit").then(x=>{batch2Done=true;return x});
await new Promise(r=>setTimeout(r,500));assert.equal(batch2Done,false,'el segundo lote administrativo espera');
await batch1;await batch2;console.log('SITE_ADMIN_BATCH_ORDER_PASS: lotes opuestos serializados');
// A mixed site_users -> sites transaction cannot wait for a capture while holding its actor lock.
await prepare();
const mixed=run("begin;update public.site_users set site_id='"+sb+"' where profile_id='"+a+"';select pg_sleep(2);update public.sites set is_active=false where id='"+sb+"';commit").then(x=>x,e=>e.message);
await new Promise(r=>setTimeout(r,500));const mixedCapture=run(capture);
assert.match(await mixed,/F2_SITE_RETRY/);assert.match(await mixedCapture,/OK/);
const unchanged=await run("select case when (select site_id from public.site_users where profile_id='"+a+"')='"+sa+"'::uuid and (select is_active from public.sites where id='"+sb+"') then 'UNCHANGED' else 'CHANGED' end");assert.equal(unchanged,'UNCHANGED','el lote rechazado no deja cambios parciales');
console.log('SITE_MIXED_ORDER_PASS: cambio administrativo abortado de forma reintentable');
await run("update public.site_users set site_id='"+sb+"' where profile_id='70000000-0000-4000-8000-000000000005';update public.sites set is_active=true; insert into public.site_users(profile_id,site_id) values('"+a+"','"+sa+"') on conflict(profile_id) do update set site_id=excluded.site_id");
