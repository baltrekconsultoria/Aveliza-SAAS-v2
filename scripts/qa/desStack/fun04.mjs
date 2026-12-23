import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

export async function fun04({psql,read,rpc,ok,login,uid,day,step,TRUCK,BUCKET,SITE,installRut,root,resolve}){
 installRut(file=>psql(read(resolve(root,file)),'postgres'));
 psql(read('supabase/candidates/20261223100000_f2_fun_qa_accredit.sql'),'postgres');
 psql("notify pgrst,'reload schema';");
 await new Promise(r=>setTimeout(r,1000));
 const token=await login(2),outsider=await login(5);
 const doc={plans:[{id:'a',orderId:'o',lineId:'j',trailer:'T2-A',crates:3,male:2,female:1}],captures:[],origins:[],trailers:['T2-A'],history:[],trailerVehicles:{'T2-A':`t2:${TRUCK}`}};
 const save=async()=>{const x=await ok(rpc('f2_eval_session_load',{p_day:day},token));return ok(rpc('f2_eval_session_save',{p_day:day,p_expected:x.revision,p_request:randomUUID(),p_payload:doc},token));};
 const call=(receipt,as=token)=>rpc('f2_eval_accredit_qa_capture',{p_day:day,p_capture:'c1',p_receipt:receipt},as);
 await save();
 let r=await call(null);assert.equal(r.data?.message,'FUN04_CAPTURE_INVALID');
 doc.captures=[];doc.history=[{sequence:1,action:'Confirmación de camión',reason:'T2-A',before:null,after:null,at:'2026-12-18T10:00:00Z'}];await save();
 doc.captures=[{id:'c1',assignmentId:'a',trailer:'T2-A',orderId:'o',lineId:'j',crates:3,source:'simulator'}];await save();
 assert.deepEqual((await ok(call(null))).options,[]);
 r=await call('eval-receipt');assert.equal(r.data?.message,'FUN04_RECEIPT_DENIED');
 psql(`insert into f2_eval_private.des_qa_receipt_scopes(owner,day,site_id,order_id,line_id,bucket_id,receipt_key,product_ref,category) values('${uid(2)}','${day}','${SITE}','o','j','${BUCKET}','eval-receipt','PRODUCT-QA','QA-CAT');`);
 // Configured product and origin must match the receipt and the capture.
 psql(`update f2_eval_private.des_qa_receipt_scopes set product_ref='OTHER' where receipt_key='eval-receipt';`);
 assert.deepEqual((await ok(call(null))).options,[]);r=await call('eval-receipt');assert.ok(r.status>=400);
 psql(`update f2_eval_private.des_qa_receipt_scopes set product_ref='PRODUCT-QA',origin_row_id='OTHER-ORIGIN' where receipt_key='eval-receipt';`);
 assert.deepEqual((await ok(call(null))).options,[]);r=await call('eval-receipt');assert.equal(r.data?.message,'FUN04_RECEIPT_DENIED');
 psql(`update f2_eval_private.des_qa_receipt_scopes set origin_row_id='' where receipt_key='eval-receipt';`);
 const before=psql(`select physical_qty||':'||reserved_qty from t2.inventory_buckets where id='${BUCKET}';`);
 const options=await ok(call(null));assert.equal(options.options.length,1);assert.equal(options.options[0].category,'QA-CAT');assert.equal(psql(`select physical_qty||':'||reserved_qty from t2.inventory_buckets where id='${BUCKET}';`),before);
 r=await call('eval-receipt',outsider);assert.ok(r.status>=400);
 // Insufficient stock and another order's physical commitment must reject and roll back the source itself.
 psql(`update t2.inventory_buckets set physical_qty=2 where id='${BUCKET}';`);
 r=await call('eval-receipt');assert.ok(r.status>=400,JSON.stringify(r));
 assert.equal(psql('select count(*) from f2_eval_private.des_excess_sources;'),'0');
 psql(`update t2.inventory_buckets set physical_qty=10 where id='${BUCKET}';insert into f2_eval_private.des_source_commitments values('${BUCKET}','other','line',8);`);
 r=await call('eval-receipt');assert.ok(r.status>=400,JSON.stringify(r));
 assert.equal(psql(`select physical_qty||':'||reserved_qty from t2.inventory_buckets where id='${BUCKET}';`),'10:0');
 assert.equal(psql('select count(*) from f2_eval_private.des_excess_sources;'),'0');
 psql(`delete from f2_eval_private.des_source_commitments where bucket_id='${BUCKET}';`);
 r=await rpc('f2_eval_accredit_qa_capture',{p_day:day,p_capture:'c1',p_receipt:'eval-receipt'});assert.ok(r.status>=400);
 assert.throws(()=>psql(read('supabase/candidates/20261223100000_f2_fun_qa_accredit.rollback.sql'),'postgres'),/FUN04_QA_SCOPES_EXIST/);
 const pair=await Promise.all([call('eval-receipt'),call('eval-receipt')]);for(const x of pair)assert.equal(x.status,200,JSON.stringify(x));
 assert.equal(pair[0].data.sourceId,pair[1].data.sourceId);assert.deepEqual(pair.map(x=>x.data.replayed).sort(),[false,true]);
 assert.equal(psql(`select physical_qty||':'||reserved_qty from t2.inventory_buckets where id='${BUCKET}';`),'10:3');
 assert.equal(psql('select count(*) from f2_eval_private.des_excess_sources;'),'1');
 assert.equal(psql('select count(*) from f2_eval_private.rut_synthetic_source_categories;'),'1');
 const again=await ok(call('eval-receipt',await login(2)));assert.equal(again.replayed,true);
 assert.equal((await ok(rpc('f2_eval_synthetic_bindings',{p_day:day},token))).coverage[0].status,'covered');
 step('FUN-04: scopes, confirmation, isolation, atomic reservation, concurrent replay and reload');
 console.log('FUN04_PASS');
}
