// Run only after d32b1Pg17Services.qa.mjs in its disposable Supabase stack.
import {execFileSync,spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new URL(process.env.DB_URL??'');
if(process.env.NET09_LOCAL_STACK!=='yes'||db.hostname!=='127.0.0.1'||db.port!=='58422'||db.pathname!=='/postgres')throw Error('LOCAL_STACK_REQUIRED');
const sql=q=>execFileSync('psql',[db.toString(),'-X','-v','ON_ERROR_STOP=1','-Atq'],{input:q,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
try{
 const row=JSON.parse(sql("select row_to_json(q) from (select g.profile_id,g.route_id,g.purchase_order_id,g.expires_at from net09_t1_private.route_grants g join auth.users u on u.id=g.profile_id where u.email='route-b@net09.example.invalid' and g.revoked_at is null limit 1) q"));
 for(const k of ['profile_id','route_id','purchase_order_id'])assert.match(row[k],/^[0-9a-f-]{36}$/i);
 sql(`update public.routes set route_date='2026-12-01' where id='${row.route_id}'::uuid`);
 const pair=[{route_id:row.route_id,purchase_order_id:row.purchase_order_id,action:'renew',expected_expires_at:row.expires_at}];
 const vars={actor_id:row.profile_id,expires_at:new Date(Date.now()+3600000).toISOString(),pairs_json:JSON.stringify(pair)};
 const args=[db.toString(),'-X','-v','ON_ERROR_STOP=1','-Atq',...Object.entries(vars).flatMap(([k,v])=>['-v',`${k}=${v}`])];
 const template=readFileSync('labs/f45b-p07/NET09_RENOVACION_BORRADOR.sql','utf8').replace('ROLLBACK;',"SELECT 'F48B_ROUTE_RENEW='||count(*) FROM f45b_before; ROLLBACK;");
 assert.equal(execFileSync('psql',args,{input:template,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim(),'F48B_ROUTE_RENEW=1');
 const before=[{actor:row.profile_id,route_id:row.route_id,purchase_id:row.purchase_order_id,action:'renew',prior_expiry:row.expires_at,new_expiry:vars.expires_at}];
 const ren=readFileSync('labs/f45b-p07/NET09_RENOVACION_BORRADOR.sql','utf8').replace('ROLLBACK;','');
 const rev=readFileSync('labs/f45b-p07/NET09_REVERSION_BORRADOR.sql','utf8').replace('BEGIN;','').replace('ROLLBACK;',"SELECT 'F49B_ROUTE_REVERSED='||count(*) FROM f45b_reverse; ROLLBACK;");
 const reverseArgs=[...args,'-v',`before_json=${JSON.stringify(before)}`];
 assert.equal(execFileSync('psql',reverseArgs,{input:ren+'\n'+rev,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim(),'F49B_ROUTE_REVERSED=1');
 const stale=before.map(x=>({...x,new_expiry:'2026-01-01T00:00:00Z'}));
 const staleArgs=[...args,'-v',`before_json=${JSON.stringify(stale)}`];
 assert.notEqual(spawnSync('psql',staleArgs,{input:ren+'\n'+rev,encoding:'utf8',timeout:10000}).status,0);
 sql(`update net09_t1_private.route_grants set revoked_at=now() where profile_id='${row.profile_id}'::uuid and route_id='${row.route_id}'::uuid`);
 const denied=spawnSync('psql',args,{input:template,encoding:'utf8',timeout:10000});assert.notEqual(denied.status,0);
 console.log('F48B_NET09_ADMIN_REAL_SCHEMA_PASS');
}catch{console.error('F48B_NET09_ADMIN_REAL_SCHEMA_FAIL');process.exitCode=1}
