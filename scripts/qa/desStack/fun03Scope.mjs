import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
export async function fun03Scope({psql,read,rpc,ok,login,uid,step,SITE,TRUCK}){
 psql(`create table public.site_commercial_zones(zone_value text primary key,site_id uuid not null);alter table public.site_commercial_zones enable row level security;
  insert into public.site_commercial_zones values('ATE','${SITE}'),('BAMBUES','${SITE}'),('ICA','5a000000-0000-4000-8000-000000000002');
  create function persist07_sales_api.can_read_verified_orders() returns boolean language sql stable security definer set search_path='' as $$select coalesce(auth.uid() in ('${uid(2)}'::uuid,'${uid(5)}'::uuid),false)$$;
  grant execute on function persist07_sales_api.can_read_verified_orders() to f2_eval_executor;`,'postgres');
 psql(read('supabase/candidates/20261223141000_f2_commercial_site_scope.sql'),'postgres');psql("notify pgrst,'reload schema';");
 await new Promise(r=>setTimeout(r,1000));
 const call=(day,token)=>rpc('f2_commercial_site_scope',{p_day:day},token),a=await login(2),b=await login(5),unauthorized=await login(3);
 for(const day of ['2020-01-01','2050-12-31']){const data=await ok(call(day,a));assert.equal(data.day,day);assert.equal(data.siteId,SITE);assert.deepEqual(data.zones,['ATE','BAMBUES']);}
 assert.deepEqual((await ok(call('2050-12-31',b))).zones,['ICA']);
 assert.ok((await call('2050-12-31',unauthorized)).status>=400);assert.ok((await call('2050-12-31')).status>=400);
 // The preexisting P07 scope in this fixture is a stub. Replace it with a representative grant-only definition
 // to exercise the exact additive patch and its rollback; no production data or grants are used.
 psql(`create schema if not exists p07_verified_scope;create table p07_verified_scope.order_grants(profile_id uuid,header_id text,delivery_date date,revoked_at timestamptz,expires_at timestamptz);
 create or replace function public.p07_verified_order_scope_v1(p_delivery_date date,p_header_id text) returns boolean language sql stable security definer set search_path='' as $$
 SELECT coalesce((coalesce(persist07_sales_api.can_read_verified_orders(),false) AND p_delivery_date BETWEEN DATE '2026-11-01' AND DATE '2026-12-07' AND p_header_id ~ '^[1-9][0-9]{0,9}$' AND EXISTS(SELECT 1 FROM p07_verified_scope.order_grants g WHERE g.profile_id=auth.uid() AND g.header_id=p_header_id AND g.delivery_date=p_delivery_date AND g.revoked_at IS NULL AND g.expires_at>statement_timestamp())),false);$$;
 grant execute on function public.p07_verified_order_scope_v1(date,text) to authenticated;`,'postgres');
 psql(read('supabase/candidates/20261223150000_f2_commercial_site_order_proof.sql'),'postgres');psql("notify pgrst,'reload schema';");await new Promise(r=>setTimeout(r,1000));
 const proof={p_actor:uid(2),p_day:'2050-12-31',p_order:'123',p_site:SITE,p_zone:'ATE',p_snapshot:{id:'123',deliveryDate:'2050-12-31',status:'Preventa',lines:[{id:'456',quantity:0,male:null,female:1,unit:'JABAS',product:'VIVO'}]}};
 assert.ok((await rpc('f2_eval_attest_site_order',proof,a)).status>=400,'unauthenticated writer cannot attest');
 assert.equal(await ok(rpc('p07_verified_order_scope_v1',{p_delivery_date:proof.p_day,p_header_id:proof.p_order},a)),false);
 psql(`set role service_role;select public.f2_eval_attest_site_order('${uid(2)}','2050-12-31','123','${SITE}','ATE','${JSON.stringify(proof.p_snapshot)}'::jsonb);`);
 assert.equal(await ok(rpc('p07_verified_order_scope_v1',{p_delivery_date:proof.p_day,p_header_id:proof.p_order},a)),false,'a cached logistics proof never grants legacy commercial reads');
 assert.equal(await ok(rpc('p07_verified_order_scope_v1',{p_delivery_date:proof.p_day,p_header_id:proof.p_order},b)),false);
 psql(`update public.site_commercial_zones set site_id='5a000000-0000-4000-8000-000000000002' where zone_value='ATE';`);
 assert.equal(await ok(rpc('p07_verified_order_scope_v1',{p_delivery_date:proof.p_day,p_header_id:proof.p_order},a)),false);
 psql(`update public.site_commercial_zones set site_id='${SITE}' where zone_value='ATE';update f2_eval_private.fun03_site_order_proofs set expires_at=now()-interval '1 second';`);
 assert.equal(await ok(rpc('p07_verified_order_scope_v1',{p_delivery_date:proof.p_day,p_header_id:proof.p_order},a)),false);
 assert.throws(()=>psql(read('supabase/candidates/20261223150000_f2_commercial_site_order_proof.rollback.sql'),'postgres'),/FUN03_PROOF_HISTORY_EXISTS/);
 // A later change or an expired proof may block a fresh commercial read, but cannot erase a confirmed load.
 const day='2026-12-01',snapshot={id:'123',deliveryDate:day,status:'Preventa',lines:[{id:'456',quantity:3,male:null,female:0,unit:'JABAS',product:'VIVO'}]};
 const attest=value=>psql(`set role service_role;select public.f2_eval_attest_site_order('${uid(2)}','${day}','123','${SITE}','ATE','${JSON.stringify(value)}'::jsonb);`);
 attest(snapshot);
 psql(`select public.f2_eval_record_order_limits('${uid(2)}','${day}','["123"]','[{"orderId":"123","lineId":"456","unit":"JABAS","quantity":3,"male":null,"female":0,"product":"VIVO"}]');`);
 const load=()=>ok(rpc('f2_eval_session_load',{p_day:day},a));
 const doc={plans:[{id:'plan-123',orderId:'123',lineId:'456',trailer:'T2-A',crates:3,male:null,female:null}],captures:[],origins:[],trailers:['T2-A'],history:[],trailerVehicles:{'T2-A':`t2:${TRUCK}`}};
 const save=async()=>ok(rpc('f2_eval_session_save',{p_day:day,p_expected:(await load()).revision,p_request:randomUUID(),p_payload:doc},a));
 await save();doc.history=[{sequence:1,action:'Confirmación de camión',reason:'T2-A',before:null,after:null,at:'2026-12-18T10:00:00Z'}];await save();
 assert.equal(psql("select count(*) from f2_eval_private.fun03_confirmed_commercial where order_id='123';"),'1');
 let changes=await ok(rpc('f2_eval_commercial_changes',{p_day:day},a));assert.equal(changes.changes[0].state,'unchanged');
 psql("update f2_eval_private.fun03_site_order_proofs set expires_at=now()-interval '1 second' where order_id='123' and day='2026-12-01';");
 assert.equal(await ok(rpc('p07_verified_order_scope_v1',{p_delivery_date:day,p_header_id:'123'},a)),false,'expired proof does not allow a fresh commercial read');
 const stored=await load();assert.equal(stored.payload.plans[0].id,'plan-123');
 changes=await ok(rpc('f2_eval_commercial_changes',{p_day:day},a));assert.equal(changes.changes[0].state,'verification_unavailable');
 const unverifiedPlan={...doc,plans:[...doc.plans,{...doc.plans[0],id:'new-plan',trailer:'T2-B',crates:1}]};
 const blocked=await rpc('f2_eval_session_save',{p_day:day,p_expected:stored.revision,p_request:randomUUID(),p_payload:unverifiedPlan},a);
 assert.equal(blocked.data?.message,'FUN03_PLANNING_PROOF_REQUIRED','historical access cannot create new planning');
 const next={...snapshot,lines:[{...snapshot.lines[0],quantity:4,female:null}]};attest(next);
 changes=await ok(rpc('f2_eval_commercial_changes',{p_day:day},a));assert.equal(changes.changes[0].state,'changed');assert.equal(changes.changes[0].original.lines[0].quantity,3);assert.equal(changes.changes[0].original.lines[0].female,0);assert.equal(changes.changes[0].current.lines[0].female,null);
 assert.deepEqual((await load()).payload,stored.payload,'verification must never rewrite the logistics session');
 assert.ok((await rpc('f2_eval_commercial_changes',{p_day:day},b)).status>=400,'another site cannot read the historic comparison');
 assert.throws(()=>psql(read('supabase/candidates/20261223150000_f2_commercial_site_order_proof.rollback.sql'),'postgres'),/FUN03_PROOF_HISTORY_EXISTS/);
 // A preexisting confirmation without a baseline must never acquire a fabricated original on later saves.
 psql("delete from f2_eval_private.fun03_confirmed_commercial where assignment_id='plan-123';");await save();
 assert.equal(psql("select count(*) from f2_eval_private.fun03_confirmed_commercial where assignment_id='plan-123';"),'0');
 changes=await ok(rpc('f2_eval_commercial_changes',{p_day:day},a));assert.equal(changes.changes[0].state,'baseline_unavailable');
 // Delete only the fixture's own synthetic evidence, to exercise the empty rollback in the disposable database.
 psql('delete from f2_eval_private.fun03_confirmed_commercial;delete from f2_eval_private.fun03_site_order_proofs;');
 psql(read('supabase/candidates/20261223150000_f2_commercial_site_order_proof.rollback.sql'),'postgres');
 step('FUN-03: confirmed logistics survives expired verification; changed commercial values remain separate');
 step('FUN-03: service-only proof respects actor, site mapping, expiration and guarded reversal');
 psql(read('supabase/candidates/20261223141000_f2_commercial_site_scope.rollback.sql'),'postgres');
 assert.equal(psql("select to_regprocedure('public.f2_commercial_site_scope(date)') is null;"),'t');
 step('FUN-03: read scope is site-filtered, role-gated and independent of manual day grants');console.log('FUN03_SCOPE_PASS');
}
