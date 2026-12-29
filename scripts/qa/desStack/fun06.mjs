// FUN-06: pedido adicional desde Pesadas hasta la ruta del chofer. Solo datos sintéticos en la pila local.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

const CHAIN=['20261223100000_f2_fun_qa_accredit','20261223110000_f2_fun_qa_excess','20261223120000_f2_fun_load_adjustments','20261223130000_f2_fun_adjusted_closure','20261223140000_f2_fun_qa_preapproved'];
const NEW='supabase/candidates/20261223170000_f2_additional_orders';
const install=({psql,read,installRut,root,resolve,SITE,orders})=>{
 installRut(file=>psql(read(resolve(root,file)),'postgres'));
 for(const name of CHAIN)psql(read(`supabase/candidates/${name}.sql`),'postgres');
 psql(`create table public.site_commercial_zones(zone_value text primary key,site_id uuid not null);alter table public.site_commercial_zones enable row level security;
  insert into public.site_commercial_zones values('ATE','${SITE}');
  create or replace function persist07_sales_api.can_read_verified_orders() returns boolean language sql stable security definer set search_path='' as $$select auth.uid() is not null$$;
  grant execute on function persist07_sales_api.can_read_verified_orders() to f2_eval_executor;
  create or replace function public.p07_verified_order_scope_v1(date,text) returns boolean language sql stable as $$select $2 in (${orders})$$;`,'postgres');
 for(const name of ['20261223141000_f2_commercial_site_scope','20261223150000_f2_commercial_site_order_proof'])psql(read(`supabase/candidates/${name}.sql`),'postgres');
};
const available=({psql,day,SITE,BUCKET})=>psql(`insert into f2_eval_private.fun06_availability(day,site_id,product,bucket_id,receipt_key,product_ref,category) values('${day}','${SITE}','VIVO','${BUCKET}','eval-receipt','PRODUCT-QA','QA-CAT');`);

/** Para el recorrido en la aplicación local: cadena instalada y disponibilidad sintética explícita para pedidos adicionales. */
export async function fun06Demo(context){
 install({...context,orders:"'o','101','102','103'"});
 context.psql(context.read(`${NEW}.sql`),'postgres');
 available(context);
}

export async function fun06(context){
 const {psql,read,rpc,ok,login,uid,day,step,TRUCK,DRIVER,BUCKET,SITE}=context;
 install({...context,orders:"'o','p'"});
 const guards=['f2_eval_private.require_order_scopes(date,jsonb)','f2_eval_private.des_require_orders_readonly(date,jsonb)','f2_eval_private.fun03_planning_guard()','f2_eval_private.truck_confirmation_trigger()'];
 const hashes=()=>guards.map(f=>psql(`select md5(replace(pg_get_functiondef('${f}'::regprocedure),chr(13),''));`)).join();
 const members=()=>psql(`select md5(coalesce(string_agg(m::text,',' order by m.roleid,m.member,m.grantor),'')) from pg_auth_members m;`);
 const before=hashes(),roles=members();
 psql(read(`${NEW}.sql`),'postgres');psql("notify pgrst,'reload schema';");
 await new Promise(r=>setTimeout(r,1500));
 assert.notEqual(hashes(),before);assert.equal(members(),roles,'memberships changed');
 assert.equal(psql(`select concat_ws(':',has_table_privilege('authenticated','f2_eval_private.fun06_orders','select'),has_table_privilege('authenticated','f2_eval_private.fun06_availability','insert'),has_table_privilege('service_role','f2_eval_private.fun06_orders','insert'),
  has_function_privilege('authenticated','public.f2_eval_attest_customers(uuid,date,uuid,jsonb)','execute'),has_function_privilege('anon','public.f2_eval_additional_weighing(date,bigint,uuid,jsonb)','execute'),has_function_privilege('authenticated','public.f2_eval_additional_weighing(date,bigint,uuid,jsonb)','execute'));`),'f:f:f:f:f:t');
 step('FUN-06 installs over FUN-03 and FUN-04D: private tables, only the two user functions are granted');

 const token=await login(2),outsider=await login(5);
 const rev=async()=>(await ok(rpc('f2_eval_session_load',{p_day:day},token))).revision;
 const payload=async()=>(await ok(rpc('f2_eval_session_load',{p_day:day},token))).payload;
 const doc={plans:[{id:'a',orderId:'o',lineId:'j',trailer:'T2-A',crates:3,male:2,female:1,position:1}],captures:[],origins:[],trailers:['T2-A'],history:[],trailerVehicles:{'T2-A':`t2:${TRUCK}`}};
 const save=async d=>rpc('f2_eval_session_save',{p_day:day,p_expected:await rev(),p_request:randomUUID(),p_payload:d},token);
 await ok(save(doc));
 const weigh=async(over={},as=token,request=randomUUID(),expected)=>rpc('f2_eval_additional_weighing',{p_day:day,p_expected:expected??await rev(),p_request:request,
  p_input:{trailer:'T2-A',customerId:'501',product:'VIVO',bird:'POLLO',crate:'J',crates:2,tarePerCrate:5,gross:60,scaleId:'SIM-1',capturedAt:'2026-12-01T10:00:00Z',...over}},as);
 const refused=async(promise,code)=>{const r=await promise;assert.ok(r.status>=400,JSON.stringify(r.data));assert.equal(r.data?.message,code,JSON.stringify(r.data));};
 await refused(weigh(),'FUN06_TRUCK_NOT_OPEN');
 doc.history=[{sequence:1,action:'Confirmación de camión',reason:'T2-A',before:null,after:null,at:'2026-12-01T09:00:00Z'}];await ok(save(doc));
 await refused(weigh(),'FUN06_CUSTOMER_UNVERIFIED');
 assert.ok((await rpc('f2_eval_attest_customers',{p_actor:uid(2),p_day:day,p_site:SITE,p_customers:[{id:'501',name:'CLIENTE QA'}]},token)).status>=400);
 psql(`select public.f2_eval_attest_customers('${uid(2)}','${day}','${SITE}','[{"id":"501","name":"CLIENTE QA"}]');`);
 await refused(weigh(),'FUN06_NO_AVAILABILITY');
 assert.equal(psql('select count(*) from f2_eval_private.fun06_orders;'),'0');
 step('rejected without an open confirmed truck, a server-verified customer or accredited availability; nothing is left behind');

 available(context);
 assert.ok((await weigh({},outsider)).status>=400);
 const reserved=()=>Number(psql(`select reserved_qty from t2.inventory_buckets where id='${BUCKET}';`));
 const zero=reserved(),request=randomUUID(),expected=await rev();
 const first=await ok(weigh({},token,request,expected));
 assert.match(first.orderId,/^ADC-[0-9a-f]{32}$/);assert.equal(first.replayed,false);assert.equal(reserved(),zero+2);
 const again=await ok(weigh({},token,request,expected));assert.equal(again.replayed,true);assert.equal(again.orderId,first.orderId);assert.equal(reserved(),zero+2);
 await refused(weigh({gross:61},token,request,expected),'FUN06_REQUEST_CONFLICT');
 await refused(weigh({orderId:first.orderId},token,randomUUID(),expected),'EVAL_REVISION_CONFLICT');
 const second=await ok(weigh({orderId:first.orderId,crates:1,gross:30}));
 assert.equal(second.orderId,first.orderId);assert.notEqual(second.lineId,first.lineId);assert.equal(reserved(),zero+3);
 let stored=await payload();
 assert.equal(stored.plans.length,3);assert.equal(stored.captures.length,2);assert.deepEqual(stored.captures.map(c=>c.net),[50,25]);
 const coverage=await ok(rpc('f2_eval_synthetic_bindings',{p_day:day},token));
 assert.deepEqual(coverage.coverage.map(c=>c.status),['covered','covered']);
 const list=await ok(rpc('f2_eval_additional_orders',{p_day:day},token));
 assert.deepEqual([list.orders.length,list.orders[0].customerName,list.orders[0].lines.length,list.availableProducts],[1,'CLIENTE QA',2,['VIVO']]);
 step('two weighings create one order: each is saved, accredited and reserved; the retry replays without duplicating');

 const forged=structuredClone(stored);forged.plans.push({id:'x',orderId:first.orderId,lineId:'x',trailer:'T2-A',crate:'J',crates:1,male:null,female:null,position:9});
 await refused(save(forged),'FUN06_ADDITIONAL_ONLY');
 const commercial=structuredClone(stored);commercial.plans.push({id:'y',orderId:'p',lineId:'k',trailer:'T2-A',crate:'J',crates:1,male:null,female:null,position:9});
 assert.ok((await save(commercial)).status>=400,'the confirmed truck stays immutable for commercial orders');
 await ok(save(stored));
 assert.equal((await payload()).plans.length,3);
 const tooMuch=await weigh({orderId:first.orderId,crates:9,gross:200});assert.ok(tooMuch.status>=400,JSON.stringify(tooMuch.data));
 assert.equal(reserved(),zero+3);assert.equal((await payload()).captures.length,2);
 step('a normal save cannot add to the additional order or to the confirmed truck; over the balance nothing is stored');

 const third=await ok(weigh({orderId:first.orderId,crates:1,gross:30}));assert.equal(reserved(),zero+4);
 stored=await payload();
 stored.annulments=[...(stored.annulments??[]),{captureId:third.captureId,reason:'Pesada equivocada en QA',at:'2026-12-01T11:00:00Z'}];
 await ok(save(stored));
 assert.equal(reserved(),zero+3,'the reservation of the annulled weighing is released');
 assert.equal((await payload()).captures.length,3,'the annulled weighing stays in history');
 step('an additional weighing is annulled with the existing rule: it stays in history and its reservation is released');

 stored=await payload();
 stored.lists=[{code:'L-ADC',customer:'CLIENTE QA',captureIds:stored.captures.filter(c=>c.id!==third.captureId).map(c=>c.id),closedAt:'2026-12-01T12:00:00Z'}];
 await ok(save(stored));
 const ticket=await ok(rpc('f2_eval_emit_ticket',{p_day:day,p_expected:await rev(),p_request:randomUUID(),p_list:'L-ADC',p_module:'M1'},token));
 assert.match(ticket.ticket.identifier,/^A-M1-\d+$/);
 await ok(rpc('f2_eval_close_load',{p_day:day,p_expected:await rev(),p_request:randomUUID(),p_truck:'T2-A',p_driver:DRIVER,p_reasons:{'a':'Pedido sin pesar en QA',[stored.plans.at(-1).id]:'Pesada anulada en QA'}},token));
 psql(`insert into f2_eval_private.des_exit_scope(actor,day,expires_at) values('${uid(2)}','${day}',now()+interval '10 minutes') on conflict do nothing;`);
 await ok(rpc('f2_eval_authorize_departure',{p_day:day,p_expected:await rev(),p_request:randomUUID(),p_truck:'T2-A'},token));
 await refused(weigh({orderId:first.orderId,crates:1,gross:30}),'FUN06_TRUCK_NOT_OPEN');
 step('ticket, load closure and departure work for the additional order; the closed truck takes no more weighings');

 psql(`begin;select set_config('request.jwt.claims','{"sub":"${uid(1)}"}',true);insert into public.f2_rut_driver_links(profile_id,driver_id) values('${uid(3)}','${DRIVER}');commit;`,'postgres');
 const route=await ok(rpc('f2_rut_route',{p_day:day},await login(3)));
 const stop=route.routes.find(r=>r.routeId==='T2-A')?.stops.find(x=>x.orderId===first.orderId)??route.routes.flatMap(r=>r.stops).find(x=>x.orderId===first.orderId);
 assert.ok(stop,JSON.stringify(route));assert.equal(stop.customer,'CLIENTE QA');assert.equal(stop.products.length,2);assert.equal(stop.products.reduce((n,p)=>n+p.loaded.crates,0),3,JSON.stringify(stop.products));
 step('the additional order reaches the route of its driver with the weighed quantities and its ticket');
 assert.throws(()=>psql(read(`${NEW}.rollback.sql`),'postgres'),/FUN06_HISTORY_EXISTS/);
 return {token,orderId:first.orderId};
}
