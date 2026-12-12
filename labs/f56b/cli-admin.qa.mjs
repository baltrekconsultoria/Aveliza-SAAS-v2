// Isolated Supabase CLI, PostgreSQL 17, synthetic rows only.
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {prepareCliBatch} from './cli-plan.mjs';
import {selectionSql,parseSelection} from './net09-selection.mjs';
const db=new URL(process.env.DB_URL??'');
const workdir=process.env.NET09_STACK_DIR;
if(process.env.NET09_LOCAL_STACK!=='yes'||db.hostname!=='127.0.0.1'||db.port!=='58422'||db.pathname!=='/postgres'||!workdir)throw Error('LOCAL_STACK_REQUIRED');
const sql=q=>execFileSync('psql',[db.toString(),'-X','-v','ON_ERROR_STOP=1','-Atq'],{input:q,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
const dir=mkdtempSync(join(tmpdir(),'f56b-cli-'));
let stage='SETUP';
const run=(query,name,expected=0)=>{
 const path=join(dir,name+'.sql');writeFileSync(path,query,{flag:'wx',mode:0o600});
 const r=spawnSync('supabase',['db','query','--local','--file',path,'--workdir',workdir],{encoding:'utf8',timeout:45000});
 if(expected===0 && r.status!==0){
  const clean=(r.stderr||r.stdout||'').replace(/postgres(?:ql)?:[/][/][^\s]+/g,'[redacted]').replaceAll(decodeURIComponent(db.password),'[redacted]').slice(-1200);
  console.error('F56B_SYNTHETIC_CLI_ERROR',name,clean);
 }
 if(expected===0)assert.equal(r.status,0);else assert.notEqual(r.status,0);
};
try{
 const actor='f5600000-0000-4000-8000-000000000001';
 sql("insert into auth.users(id) values ('"+actor+"'); update public.profiles set role='net09_viewer',is_active=true where id='"+actor+"'");
 const expiry=new Date(Date.now()+3600000).toISOString(),hash=x=>createHash('md5').update(x).digest('hex');
 const mkManifest=(start)=>{
  const entries=Array.from({length:270},(_,i)=>({header_id:String(start+i),delivery_date:'2026-12-01',action:'create'}));
  return {eligible:270,withheld_revoked:0,coverage:{sourceCoverage:'unverified',selectedDays:['2026-12-01']},manifest:entries,
   fingerprint_md5:hash(entries.map(x=>x.delivery_date+':'+x.header_id).sort().join(','))};
 };
 stage='P07_BEFORE_IMAGE_GUARD';
 let p=prepareCliBatch({kind:'p07',actor,expiry,approvalReference:'fixture',approved:mkManifest(7000000)});
 const tampered=p.grantSql.replace('"prior_expiry":null','"prior_expiry":"2026-01-01T00:00:00Z"');
 assert.notEqual(tampered,p.grantSql);run(tampered,'p07-tampered',1);
 assert.equal(sql("select count(*) from p07_verified_scope.order_grants where profile_id='"+actor+"'"),'0');
 stage='P07_COMMIT_EXEC';
 run(p.grantSql,'p07-grant');
 stage='P07_COMMIT_CHECK'; assert.equal(sql("select count(*) from p07_verified_scope.order_grants where profile_id='"+actor+"' and revoked_at is null"),'270');
 stage='P07_REVERSE_EXEC'; run(p.reverseSql,'p07-reverse');
 assert.equal(sql("select count(*) from p07_verified_scope.order_grants where profile_id='"+actor+"' and revoked_at is not null"),'270');
 stage='P07_REVOKED_FAIL_CLOSED';
 p=prepareCliBatch({kind:'p07',actor,expiry,approvalReference:'fixture',approved:mkManifest(7000000)});
 run(p.grantSql,'p07-revoked',1);
 assert.equal(sql("select count(*) from p07_verified_scope.order_grants where profile_id='"+actor+"' and revoked_at is null"),'0');
 stage='NET09_SETUP';
 const pairs=Array.from({length:7},(_,i)=>({route_id:'15000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),purchase_order_id:'13000000-0000-4000-8000-000000000001',action:'renew',expected_expires_at:'2026-12-02T23:00:00Z'}));
 sql("update public.routes set route_date='2026-12-01' where id in ("+pairs.map(x=>"'"+x.route_id+"'::uuid").join(',')+"); insert into net09_t1_private.route_grants(profile_id,route_id,purchase_order_id,expires_at) select '"+actor+"',id,purchase_order_id,'2026-12-02T23:00:00Z' from public.routes where id in ("+pairs.map(x=>"'"+x.route_id+"'::uuid").join(',')+")");
 const fingerprint=hash(pairs.map(x=>x.route_id+':'+x.purchase_order_id).sort().join(','));
 stage='NET09_READONLY_CLI';
 const selectFile=join(dir,'net09-selection.sql');
 writeFileSync(selectFile,selectionSql(actor).replace('60a685599244d260b3386264164fdef4',fingerprint),{flag:'wx',mode:0o600});
 const selectionRun=spawnSync('supabase',['db','query','--local','--file',selectFile,'--workdir',workdir,'--output','json'],{encoding:'utf8',timeout:45000});
 assert.equal(selectionRun.status,0);
 assert.equal(parseSelection(selectionRun.stdout,fingerprint).pairs.length,7);
 const approved={count:7,eligible:7,fingerprint,pairs};
 p=prepareCliBatch({kind:'net09',actor,expiry,approvalReference:'fixture',approved},fingerprint);
 stage='NET09_COMMIT_REVERSE';
 run(p.grantSql,'net09-grant');
 assert.equal(sql("select count(*) from net09_t1_private.route_grants where profile_id='"+actor+"' and expires_at>'2026-12-02T23:00:00Z' and revoked_at is null"),'7');
 run(p.reverseSql,'net09-reverse');
 assert.equal(sql("select count(*) from net09_t1_private.route_grants where profile_id='"+actor+"' and expires_at='2026-12-02T23:00:00Z'"),'7');
 stage='NET09_REVOKED_FAIL_CLOSED';
 sql("update net09_t1_private.route_grants set revoked_at=now() where profile_id='"+actor+"' and route_id='"+pairs[0].route_id+"'");
 run(p.grantSql,'net09-revoked',1);
 assert.equal(sql("select count(*) from net09_t1_private.route_grants where profile_id='"+actor+"' and expires_at='2026-12-02T23:00:00Z'"),'7');
 stage='TIMEOUT_BEHAVIOUR';
 const timeoutProbe=spawnSync('psql',[db.toString(),'-X','-v','ON_ERROR_STOP=1','-c',"DO $$ BEGIN PERFORM set_config('statement_timeout','80ms',true); PERFORM pg_sleep(0.3); END $$;"],{encoding:'utf8',timeout:5000});
 if(timeoutProbe.status===null)throw Error('TIMEOUT_PROBE_INDETERMINATE');
 if(timeoutProbe.status!==0)assert.match(timeoutProbe.stderr,/statement timeout/i);
 console.log('F56B_INNER_SETCONFIG_TIMEOUT='+ (timeoutProbe.status===0?'NOT_EFFECTIVE_FOR_CURRENT_STATEMENT':'CANCELLED_OR_ERROR'));
 const cancelActor='f5600000-0000-4000-8000-000000000099';
 const cancelled=spawnSync('psql',[db.toString(),'-X','-v','ON_ERROR_STOP=1','-c',"BEGIN; INSERT INTO auth.users(id) VALUES ('"+cancelActor+"'); SELECT pg_sleep(1); COMMIT;"],{encoding:'utf8',timeout:5000,env:{...process.env,PGOPTIONS:'-c statement_timeout=100ms'}});
 assert.notEqual(cancelled.status,0);
 assert.match(cancelled.stderr,/statement timeout/i);
 assert.equal(sql("select count(*) from auth.users where id='"+cancelActor+"'"),'0');
 console.log('F56B_EXTERNAL_TIMEOUT_ROLLBACK_SYNTHETIC_PASS');
 console.log('F56B_CLI_TRANSACTION_SYNTHETIC_PASS');
}catch{console.error('F56B_CLI_TRANSACTION_SYNTHETIC_FAIL '+stage);process.exitCode=1}