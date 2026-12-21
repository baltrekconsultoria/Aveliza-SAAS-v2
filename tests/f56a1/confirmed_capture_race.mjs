// Existing synthetic truck fixture and PES-02 candidate must be installed in PGDATABASE.
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const psql=process.env.PES_PSQL;
if(!psql)throw Error('PES_PSQL is required');
const base="public.doc(array[public.plan('a','j','PES',3,2,1)],array['PES'],'[\"PES\"]')";
const payload=id=>base+"||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('c1','a','PES'),public.pes_capture('"+id+"','a','PES')))";
const run=(sql)=>new Promise((resolve,reject)=>{const p=spawn(psql,['-X','-q','-t','-A','-v','ON_ERROR_STOP=1','-c',sql],{env:process.env});let out='',err='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d);p.on('error',reject);p.on('close',code=>code?reject(Error(err)):resolve(out.trim()));});
const start=Date.now();
const first=run("set session authorization authenticator; set role authenticated; begin; select public.t_save(2,"+payload('c2')+"); select pg_sleep(3); commit;");
await new Promise(r=>setTimeout(r,700));
const second=run("set session authorization authenticator; set role authenticated; select public.t_save(7,"+payload('c3')+");");
const [a,b]=await Promise.all([first,second]);
assert.match(a,/OK/);assert.match(b,/EVAL_REVISION_CONFLICT/);
assert.ok(Date.now()-start>=2500,'la segunda transacción esperó el bloqueo del titular');
console.log('PES_CAPTURE_RACE_PASS: un guardado y un conflicto de revisión');

await run('truncate f2_eval_private.session_current, f2_eval_private.session_history, f2_eval_private.receipts');
const draft="public.doc(array[public.plan('a','j','PES',3,2,1)],'{}','[\"PES\"]')";
assert.match(await run("set session authorization authenticator; set role authenticated; select public.t_save(2,"+draft+");"),/OK/);
const beginning=Date.now();
const confirming=run("set session authorization authenticator; set role authenticated; begin; select public.t_save(2,"+base+"); select pg_sleep(3); commit;");
await new Promise(r=>setTimeout(r,700));
const capturing=run("set session authorization authenticator; set role authenticated; select public.t_save(7,"+base+"||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('c4','a','PES'))));");
const [confirmed,late]=await Promise.all([confirming,capturing]);
assert.match(confirmed,/OK/);assert.match(late,/EVAL_REVISION_CONFLICT/);assert.ok(Date.now()-beginning>=2500);
assert.match(await run("set session authorization authenticator; set role authenticated; select public.t_save(7,"+base+"||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('c4','a','PES'))));"),/OK/);
console.log('PES_CONFIRM_CAPTURE_RACE_PASS: revisión antigua rechazada; captura tras recarga aceptada');
