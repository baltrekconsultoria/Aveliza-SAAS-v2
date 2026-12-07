import {spawn,spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
if(process.env.F47B_CONFIRM!=='127.0.0.1:58645-disposable')throw Error('local disposable only');
const bin=process.env.F47B_PSQL;if(!bin)throw Error('missing psql');
const args=['-X','-q','-A','-t','-h','127.0.0.1','-p','58645','-U','f47bqa','-d','net09_47b_test','-v','ON_ERROR_STOP=1'];
const one=(sql)=>{const r=spawnSync(bin,[...args,'-c',sql],{encoding:'utf8',timeout:10000});if(r.status!==0)throw Error(r.stderr);return r.stdout.trim()};
const actor='00000000-0000-4000-8000-000000000001',route='00000000-0000-4000-8000-000000000101',purchase='00000000-0000-4000-8000-000000000201';
const pair=[{route_id:route,purchase_order_id:purchase,action:'renew',expected_expires_at:'2026-12-01T00:00:00Z'}];
const expiry=new Date(Date.now()+3600000).toISOString();
let a=spawn(bin,args,{stdio:['pipe','pipe','pipe'],env:{...process.env,PGAPPNAME:'f47b_lock_holder'}}),out='',err='';
a.stdout.on('data',x=>out+=x);a.stderr.on('data',x=>err+=x);
const wait=async pred=>{for(let i=0;i<100;i++){if(pred())return;await new Promise(r=>setTimeout(r,50))}throw Error('barrier timeout '+err)};
try{
 a.stdin.write(`BEGIN; SELECT 'LOCKED' FROM public.routes WHERE id='${route}' FOR UPDATE;\n`);await wait(()=>out.includes('LOCKED'));
 const bargs=[...args,'-v',`actor_id=${actor}`,'-v',`expires_at=${expiry}`,'-v',`pairs_json=${JSON.stringify(pair)}`];
 const b=spawn(bin,bargs,{stdio:['pipe','pipe','pipe'],env:{...process.env,PGAPPNAME:'f47b_renewer'}});let berr='';b.stderr.on('data',x=>berr+=x);b.stdin.end(readFileSync(new URL('./NET09_RENOVACION_BORRADOR.sql',import.meta.url),'utf8'));
 const completed=new Promise(resolve=>b.on('exit',code=>resolve(code)));
 let observed=false;for(let i=0;i<80;i++){if(one("SELECT count(*) FROM pg_stat_activity WHERE application_name='f47b_renewer' AND cardinality(pg_blocking_pids(pid))>0")==='1'){observed=true;break}await new Promise(r=>setTimeout(r,50))}assert.ok(observed,'no verified lock wait');
 a.stdin.write(`UPDATE net09_t1_private.route_grants SET expires_at='2026-11-30 00:00+00' WHERE route_id='${route}'; COMMIT; SELECT 'COMMITTED';\n`);await wait(()=>out.includes('COMMITTED'));a.stdin.end();
 const code=await completed;assert.notEqual(code,0);assert.match(berr,/F45B_SCOPE_CHANGED/);assert.equal(one(`SELECT expires_at='2026-11-30 00:00+00' FROM net09_t1_private.route_grants WHERE route_id='${route}'`),'t');
 console.log('F47B_NET09_LOCK_RACE_PASS blocked_then_stale_rejected');
}finally{a.stdin.end();a.kill()}
