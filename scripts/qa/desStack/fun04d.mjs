// AVZ-FUN-04D: relaciones aprobadas por adelantado y activadas por la verificación existente. Solo datos sintéticos.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

const CHAIN=['20261223100000_f2_fun_qa_accredit','20261223110000_f2_fun_qa_excess','20261223120000_f2_fun_load_adjustments','20261223130000_f2_fun_adjusted_closure'];
const NEW='supabase/candidates/20261223140000_f2_fun_qa_preapproved';
const install=({psql,read,installRut,root,resolve})=>{
 installRut(file=>psql(read(resolve(root,file)),'postgres'));
 for(const name of CHAIN)psql(read(`supabase/candidates/${name}.sql`),'postgres');
};
const script=({psql,read})=>(value,apply=false)=>psql(`\\set args '${JSON.stringify(value)}'\n\\set apply ${apply?'true':'false'}\n${read('scripts/ops/f2FunQaApprovals.sql')}`,'postgres');
/** Lo que entrega la lectura del pedido en el servidor para una línea en jabas. */
const served=(orderId,lineId,over={})=>({orderId,lineId,unit:'JABAS',quantity:3,male:2,female:1,product:'VIVO',birdType:'POLLO',supplier:'PROVEEDOR-QA',...over});
const approved=(orderId,lineId,over={})=>({orderId,lineId,category:'QA-CAT',approved:true,lineUnit:'JABAS',lineProduct:'VIVO',lineBird:'POLLO',lineSupplier:'PROVEEDOR-QA',...over});

export async function fun04d(context){
 const {psql,read,rpc,ok,login,uid,day,step,TRUCK,BUCKET,SITE}=context;
 install(context);
 const fns=['f2_eval_record_order_limits(uuid,date,jsonb,jsonb)','f2_eval_accredit_qa_capture(date,text,text)','f2_eval_prepare_qa_excess(date,text,text,text)'];
 const hashes=()=>fns.map(f=>psql(`select md5(pg_get_functiondef('public.${f}'::regprocedure));`)).join();
 const members=()=>psql(`select md5(coalesce(string_agg(m::text,',' order by m.roleid,m.member,m.grantor),'')) from pg_auth_members m;`);
 const before=hashes(),roles=members();
 psql(read(`${NEW}.sql`),'postgres');
 // Compatibility with FUN-03: the whole walkthrough runs again with the site scope, proofs and day opening installed.
 if(process.env.F2_WITH_FUN03==='true'){
  const {SITE}=context;
  psql(`create table public.site_commercial_zones(zone_value text primary key,site_id uuid not null);alter table public.site_commercial_zones enable row level security;
   insert into public.site_commercial_zones values('ATE','${SITE}');
   create or replace function persist07_sales_api.can_read_verified_orders() returns boolean language sql stable security definer set search_path='' as $$select auth.uid() is not null$$;
   grant execute on function persist07_sales_api.can_read_verified_orders() to f2_eval_executor;
   create or replace function public.p07_verified_order_scope_v1(date,text) returns boolean language sql stable as $$select $2 in ('o','p','q')$$;`,'postgres');
  for(const name of ['20261223141000_f2_commercial_site_scope','20261223150000_f2_commercial_site_order_proof'])psql(read(`supabase/candidates/${name}.sql`),'postgres');
  psql("notify pgrst,'reload schema';");step('FUN-03 candidates installed over FUN-04D');
 }
 psql(`create or replace function public.p07_verified_order_scope_v1(date,text) returns boolean language sql stable as $$select $2 in ('o','p','q')$$;
  update t2.inventory_buckets set physical_qty=10 where id='${BUCKET}';notify pgrst,'reload schema';`);
 await new Promise(r=>setTimeout(r,1500));
 assert.equal(members(),roles,'memberships changed');
 assert.equal(psql(`select concat_ws(':',has_table_privilege('authenticated','f2_eval_private.des_qa_relation_approvals','select'),has_table_privilege('service_role','f2_eval_private.des_qa_relation_approvals','insert'),
  has_function_privilege('authenticated','public.f2_eval_record_order_limits(uuid,date,jsonb,jsonb)','execute'),has_function_privilege('anon','public.f2_eval_qa_relations(date)','execute'),has_function_privilege('authenticated','public.f2_eval_qa_relations(date)','execute'));`),'f:f:f:f:t');
 step('install keeps memberships; approvals are private; only the read is granted to users');

 const stock=()=>psql(`select (select physical_qty||':'||reserved_qty from t2.inventory_buckets where id='${BUCKET}')||':'||(select count(*) from f2_eval_private.des_excess_sources)||':'||(select count(*) from f2_eval_private.des_excess_claims)||':'||(select count(*) from f2_eval_private.des_source_commitments);`);
 const untouched=stock();
 const args={owner:uid(2),day,siteId:SITE,receipt:'eval-receipt',product:'PRODUCT-QA',approvalRef:'TEST-APPROVED',authorizedLines:[approved('o','j'),approved('p','k')]};
 const run=script(context);
 const count=sql=>psql(`select count(*) from ${sql};`);
 assert.throws(()=>run({...args,authorizedLines:[{...approved('o','j'),approved:false}]},true),/FUN04D_LINE_NOT_APPROVED/);
 assert.throws(()=>run({...args,receipt:'other'},true),/FUN04D_RECEIPT_INVALID/);
 run(args);assert.equal(count('f2_eval_private.des_qa_relation_approvals'),'0');
 run(args,true);run(args,true);assert.equal(count('f2_eval_private.des_qa_relation_approvals'),'2');
 assert.throws(()=>run({...args,authorizedLines:[approved('o','j',{category:'OTHER'})]},true),/FUN04D_APPROVAL_CONFLICT/);
 assert.equal(count('f2_eval_private.des_qa_receipt_scopes'),'0');assert.equal(stock(),untouched);
 step('approvals registered in advance: idempotent, no scopes, no stock, no sources, no reservations');

 const token=await login(2),outsider=await login(5);
 const verify=(...lines)=>psql(`select public.f2_eval_record_order_limits('${uid(2)}','${day}','${JSON.stringify([...new Set(lines.map(l=>l.orderId))])}','${JSON.stringify(lines)}');`);
 const state=()=>psql(`select string_agg(order_id||'='||state||coalesce('/'||reason,''),' ' order by order_id) from f2_eval_private.des_qa_relation_approvals;`);
 const scopes=()=>psql(`select coalesce(string_agg(order_id||'='||active,' ' order by order_id),'') from f2_eval_private.des_qa_receipt_scopes;`);
 assert.ok((await rpc('f2_eval_record_order_limits',{p_actor:uid(2),p_day:day,p_orders:['o'],p_lines:[served('o','j')]},token)).status>=400);
 // Verificación al guardar: una línea coincide, otra llega con un producto distinto del aprobado.
 assert.equal(verify(served('o','j',{product:' Vivo '}),served('p','k',{product:'VIVO PELADO'}),served('q','m')),'3');
 assert.equal(state(),'o=active p=blocked/LINE_PRODUCT_CHANGED');assert.equal(scopes(),'o=true');assert.equal(stock(),untouched);
 step('server verification activates the matching relation, blocks the changed line and ignores the unapproved one');

 const doc={plans:[{id:'a',orderId:'o',lineId:'j',trailer:'T2-A',crates:3,male:2,female:1},{id:'b',orderId:'p',lineId:'k',trailer:'T2-A',crates:3,male:2,female:1},{id:'c',orderId:'q',lineId:'m',trailer:'T2-A',crates:1,male:1,female:0}],
  captures:[],origins:[],trailers:['T2-A'],history:[],trailerVehicles:{'T2-A':`t2:${TRUCK}`}};
 const rev=async()=>(await ok(rpc('f2_eval_session_load',{p_day:day},token))).revision;
 const save=async()=>ok(rpc('f2_eval_session_save',{p_day:day,p_expected:await rev(),p_request:randomUUID(),p_payload:doc},token));
 await save();
 doc.history=[{sequence:1,action:'Confirmación de camión',reason:'T2-A',before:null,after:null,at:'2026-12-18T10:00:00Z'}];await save();
 const read1=await ok(rpc('f2_eval_qa_relations',{p_day:day},token));
 assert.deepEqual(read1.relations.map(r=>[r.orderId,r.state,r.reason]),[['o','active',null],['p','blocked','LINE_PRODUCT_CHANGED']]);
 assert.ok((await rpc('f2_eval_qa_relations',{p_day:day},outsider)).status>=400||(await ok(rpc('f2_eval_qa_relations',{p_day:day},outsider))).relations.length===read1.relations.length);
 const capture=(id,plan,orderId,lineId)=>({id,assignmentId:plan,trailer:'T2-A',orderId,lineId,crates:3,source:'simulator'});
 doc.captures=[capture('c1','a','o','j'),capture('c2','b','p','k')];await save();
 const accredit=(id,receipt,as=token)=>rpc('f2_eval_accredit_qa_capture',{p_day:day,p_capture:id,p_receipt:receipt},as);
 assert.equal((await ok(accredit('c1',null))).options.length,1);assert.deepEqual((await ok(accredit('c2',null))).options,[]);
 assert.equal((await ok(accredit('c1','eval-receipt'))).status,'reserved');
 assert.equal((await accredit('c2','eval-receipt')).data?.message,'FUN04_RECEIPT_DENIED');
 doc.lists=[{code:'L-1',customer:'QA 1',captureIds:['c1'],closedAt:'2026-12-01T12:00:00Z'},{code:'L-2',customer:'QA 2',captureIds:['c2'],closedAt:'2026-12-01T12:05:00Z'}];await save();
 const ticket=async list=>rpc('f2_eval_emit_ticket',{p_day:day,p_expected:await rev(),p_request:randomUUID(),p_list:list,p_module:'M1'},token);
 await ok(ticket('L-1'));const refused=await ticket('L-2');assert.ok(refused.status>=400,JSON.stringify(refused.data));
 step('weigh, accredit and ticket with no administrative command after the save; the blocked line gets no ticket and does not affect the other');

 // Cambios posteriores de la línea: cada verificación vuelve a comparar.
 const only=(over)=>{verify(served('o','j',over),served('p','k'));return state();};
 assert.equal(only({unit:'UND'}),'o=blocked/LINE_UNIT_CHANGED p=active');assert.equal(scopes(),'o=false p=true');
 assert.equal(only({supplier:'OTRO'}),'o=blocked/LINE_SUPPLIER_CHANGED p=active');
 assert.equal(only({birdType:'ROJA'}),'o=blocked/LINE_PRODUCT_CHANGED p=active');
 assert.equal(only({male:0,female:0,quantity:0}),'o=blocked/LINE_WITHOUT_ACCREDITED_CRATES p=active');
 verify(served('o','otra'),served('p','k'));assert.equal(state(),'o=blocked/LINE_NOT_FOUND p=active');
 assert.equal(only({male:1,female:1,quantity:2}),'o=active p=active');assert.equal(scopes(),'o=true p=true');
 step('unit, product, supplier, missing quantity or missing line block it; restoring the line reactivates it; quantity changes do not');

 assert.equal((await ok(accredit('c2',null))).options.length,1);
 run({...args,action:'revoke',authorizedLines:[{orderId:'p',lineId:'k'}]},true);
 assert.equal(state(),'o=active p=revoked/REVOKED');assert.equal(scopes(),'o=true p=false');
 assert.deepEqual((await ok(accredit('c2',null))).options,[]);assert.equal((await accredit('c2','eval-receipt')).data?.message,'FUN04_RECEIPT_DENIED');
 assert.equal(only({}),'o=active p=revoked/REVOKED');assert.equal(scopes(),'o=true p=false');
 assert.throws(()=>run(args,true),/FUN04D_APPROVAL_CONFLICT/);
 step('revocation is final: a later verification does not reactivate it');

 // Saldo insuficiente: la relación queda activa, la acreditación no reserva.
 psql(`delete from f2_eval_private.des_qa_relation_approvals where order_id='p';delete from f2_eval_private.des_qa_receipt_scopes where order_id='p';`);
 run({...args,authorizedLines:[approved('p','k')]},true);only({});
 const held=psql(`select reserved_qty from t2.inventory_buckets where id='${BUCKET}';`);
 psql(`update t2.inventory_buckets set physical_qty=reserved_qty where id='${BUCKET}';`);
 const sources=count('f2_eval_private.des_excess_sources'),poor=await accredit('c2','eval-receipt');
 assert.equal(poor.data?.message,'FUN04_RECEIPT_UNAVAILABLE',JSON.stringify(poor.data));
 assert.equal(count('f2_eval_private.des_excess_sources'),sources);assert.equal(psql(`select reserved_qty from t2.inventory_buckets where id='${BUCKET}';`),held);
 psql(`update t2.inventory_buckets set physical_qty=10 where id='${BUCKET}';`);
 step('insufficient balance: the relation stays active and the accreditation reserves nothing');

 // Vigencia.
 const prep=async()=>(await ok(rpc('f2_eval_prepare_qa_excess',{p_day:day,p_assignment:'b',p_origin:null,p_receipt:null},token))).options.length;
 assert.equal(await prep(),1);
 psql(`update f2_eval_private.des_qa_receipt_scopes set expires_at=now()-interval '1 minute' where order_id='p';update f2_eval_private.des_qa_relation_approvals set expires_at=now()-interval '1 minute' where order_id='p';`);
 assert.deepEqual((await ok(accredit('c2',null))).options,[]);assert.equal(await prep(),0);
 assert.equal((await ok(rpc('f2_eval_qa_relations',{p_day:day},token))).relations.find(r=>r.orderId==='p').reason,'APPROVAL_EXPIRED');
 assert.equal(only({}),'o=active p=blocked/APPROVAL_EXPIRED');
 step('an expired approval stops accreditation');

 const kept=count('f2_eval_private.des_qa_relation_approvals'),reserved=stock();assert.notEqual(reserved,untouched,'c1 sigue reservada');
 psql(read(`${NEW}.rollback.sql`),'postgres');
 assert.equal(hashes(),before,'functions not restored');assert.equal(scopes(),'o=false p=false');assert.equal(count('f2_eval_private.des_qa_relation_approvals'),kept);
 assert.equal(stock(),reserved,'reservations changed');
 psql(read(`${NEW}.sql`),'postgres');only({});assert.equal(scopes(),'o=true p=false');assert.equal(members(),roles);
 step('rollback restores the previous functions and keeps approvals and reservations; reinstall works');
 console.log('FUN04D_PASS');
}

/** Para el recorrido en la aplicación local: cadena instalada y relaciones de los pedidos sintéticos (101 coincide, 102 cambió). */
export async function fun04dDemo(context){
 const {psql,read,uid,day,SITE}=context;
 install(context);
 psql(read(`${NEW}.sql`),'postgres');
 const line=(orderId,lineId,product)=>approved(orderId,lineId,{lineProduct:product,lineBird:'Pollo',lineSupplier:''});
 script(context)({owner:uid(2),day,siteId:SITE,receipt:'eval-receipt',product:'PRODUCT-QA',approvalRef:'DEMO',authorizedLines:[line('101','1011','Pollo Brasa'),line('102','1021','Pollo Brasa')]},true);
}
