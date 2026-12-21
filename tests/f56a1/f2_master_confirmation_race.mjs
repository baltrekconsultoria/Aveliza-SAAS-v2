// Existing synthetic PG17 fixture, with T2/PES-02/PES-02C/MAE candidates.
import {spawn} from 'node:child_process';import assert from 'node:assert/strict';
const psql=process.env.PES_PSQL;if(!psql)throw Error('PES_PSQL required');
const run=sql=>new Promise((resolve,reject)=>{const p=spawn(psql,['-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-c',sql],{env:process.env});let out='',err='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d);p.on('error',reject);p.on('close',code=>resolve({code,out,err}));});
const v='90000000-0000-4000-8000-000000000001',site='5a000000-0000-4000-8000-000000000001';
const doc=confirmed=>"public.doc(array[public.plan('a','j','T2-A',3,2,1)],"+(confirmed?"array['T2-A']":"'{}'")+",'[\"T2-A\"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:"+v+"'))";
const save=confirmed=>"set session authorization authenticator;set role authenticated;select public.t_save(2,"+doc(confirmed)+")";
async function prepare(draft=true){
 const setup="truncate f2_eval_private.session_current,f2_eval_private.session_history,f2_eval_private.receipts;update f2_eval_private.actor_scope set revoked_at=null,expires_at=now()+interval '1 hour';update f2_eval_private.day_members set revoked_at=null,expires_at=now()+interval '1 hour';update f2_eval_private.order_limits set expires_at=now()+interval '1 hour';update public.sites set is_active=true;update public.f2_vehicles set status='active' where id='"+v+"';update public.f2_vehicle_sites set available=true where vehicle_id='"+v+"' and site_id='"+site+"'";
 assert.equal((await run(setup)).code,0);if(draft)assert.match((await run(save(false))).out,/OK/);
}
for(const [name,change] of [
 ['VEHICLE_STATUS',"update public.f2_vehicles set status='inactive' where id='"+v+"'"],
 ['VEHICLE_SITE',"update public.f2_vehicle_sites set available=false where vehicle_id='"+v+"' and site_id='"+site+"'"]
]){
 await prepare();let done=false;const first=run('begin;'+change+';select pg_sleep(2);commit').then(x=>{done=true;return x});
 await new Promise(r=>setTimeout(r,500));const confirmation=await run(save(true));
 assert.equal(done,true,name+' debe esperar al cambio');assert.equal(confirmation.code,0);assert.match(confirmation.out,/EVAL_VEHICLE_UNKNOWN/);assert.equal((await first).code,0);
 await prepare();const confirmed=run('begin;'+save(true)+';select pg_sleep(2);commit');await new Promise(r=>setTimeout(r,500));let changed=false;
 const second=run(change).then(x=>{changed=true;return x});await new Promise(r=>setTimeout(r,500));assert.equal(changed,false,name+' espera la confirmación');
 assert.match((await confirmed).out,/OK/);assert.equal((await second).code,0);console.log('MASTER_CONFIRM_RACE_PASS '+name);
}
await prepare(false);let done=false;
const change=run("begin;update public.f2_vehicles set status='inactive' where id='"+v+"';select pg_sleep(2);commit").then(x=>{done=true;return x});
await new Promise(r=>setTimeout(r,500));const adding=await run(save(false));assert.equal(done,true);assert.match(adding.out,/EVAL_VEHICLE_UNKNOWN/);await change;
console.log('MASTER_NEW_REFERENCE_RACE_PASS');
