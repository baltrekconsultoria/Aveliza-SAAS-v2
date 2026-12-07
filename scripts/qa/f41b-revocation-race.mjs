// Two local PostgreSQL sessions, synthetic scope predicate only. Never hosted.
import {spawn,spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const bin=process.env.F41B_PSQL;
if(!bin || process.env.F41B_TEST_CONFIRM!=='local-disposable-58643')throw Error('F41B_LOCAL_ONLY');
const args=['-X','-q','-A','-t','-h','127.0.0.1','-p','58643','-U','codex41b','-d','aveliza_f41b_disposable','-v','ON_ERROR_STOP=1'];
function one(sql){const p=spawnSync(bin,[...args,'-c',sql],{encoding:'utf8',timeout:10000});if(p.status!==0)throw Error('psql failed: '+p.stderr);return p.stdout.trim()}
function session(){const p=spawn(bin,args,{stdio:['pipe','pipe','pipe']});let out='',err='',waiters=[];
 p.stdout.on('data',x=>{out+=x.toString();for(const w of [...waiters])if(out.includes(w.marker)){waiters=waiters.filter(q=>q!==w);w.resolve(out)}});
 p.stderr.on('data',x=>{err+=x.toString()});
 return {send(sql){p.stdin.write(sql+'\n')},until(marker){if(out.includes(marker))return Promise.resolve(out);return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('timeout '+marker+' '+err)),10000);waiters.push({marker,resolve:value=>{clearTimeout(timer);resolve(value)}})})},async close(){p.stdin.end();await new Promise((resolve,reject)=>{p.on('exit',code=>code===0?resolve():reject(Error('psql exit '+code+' '+err)))})}};
}
assert.equal(one('SELECT current_database()'), 'aveliza_f41b_disposable');
assert.equal(one("SET ROLE f41b_reader; SET f41b.actor='actor_b'; SELECT count(*) FROM f41b.grants WHERE route='route_1'"),'0');
const a=session();
try{
 a.send("SET ROLE f41b_reader; SET f41b.actor='actor_a'; BEGIN ISOLATION LEVEL REPEATABLE READ; SELECT 'BEFORE='||count(*) FROM f41b.grants WHERE route='route_1';");
 await a.until('BEFORE=1');
 assert.equal(one("UPDATE f41b.grants SET revoked_at=clock_timestamp() WHERE actor='actor_a' AND route='route_1'; SELECT 'REVOKED'"),'REVOKED');
 a.send("SELECT 'OLD_SNAPSHOT='||count(*) FROM f41b.grants WHERE route='route_1'; COMMIT; SELECT 'AFTER_COMMIT='||count(*) FROM f41b.grants WHERE route='route_1';");
 const output=await a.until('AFTER_COMMIT=0');assert.match(output,/OLD_SNAPSHOT=1/);
 await a.close();
 assert.equal(one("SET ROLE f41b_reader; SET f41b.actor='actor_a'; SELECT count(*) FROM f41b.grants WHERE route='route_1'"),'0');
 console.log('F41B_REVOCATION_RACE_PASS old_snapshot=1 new_snapshot=0 cross_actor=0');
}catch(error){a.send('ROLLBACK;');try{await a.close()}catch{}throw error}
