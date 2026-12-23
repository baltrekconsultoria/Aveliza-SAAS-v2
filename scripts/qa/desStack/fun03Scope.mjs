import assert from 'node:assert/strict';
export async function fun03Scope({psql,read,rpc,ok,login,uid,step,SITE}){
 psql(`create table public.site_commercial_zones(zone_value text primary key,site_id uuid not null);alter table public.site_commercial_zones enable row level security;
  insert into public.site_commercial_zones values('ATE','${SITE}'),('BAMBUES','${SITE}'),('ICA','5a000000-0000-4000-8000-000000000002');
  create function persist07_sales_api.can_read_verified_orders() returns boolean language sql stable security definer set search_path='' as $$select coalesce(auth.uid() in ('${uid(2)}'::uuid,'${uid(5)}'::uuid),false)$$;
  grant execute on function persist07_sales_api.can_read_verified_orders() to f2_eval_executor;`,'postgres');
 psql(read('supabase/candidates/20261223140000_f2_commercial_site_scope.sql'),'postgres');psql("notify pgrst,'reload schema';");
 await new Promise(r=>setTimeout(r,1000));
 const call=(day,token)=>rpc('f2_commercial_site_scope',{p_day:day},token),a=await login(2),b=await login(5),unauthorized=await login(3);
 for(const day of ['2020-01-01','2050-12-31']){const data=await ok(call(day,a));assert.equal(data.day,day);assert.equal(data.siteId,SITE);assert.deepEqual(data.zones,['ATE','BAMBUES']);}
 assert.deepEqual((await ok(call('2050-12-31',b))).zones,['ICA']);
 assert.ok((await call('2050-12-31',unauthorized)).status>=400);assert.ok((await call('2050-12-31')).status>=400);
 psql(read('supabase/candidates/20261223140000_f2_commercial_site_scope.rollback.sql'),'postgres');
 assert.equal(psql("select to_regprocedure('public.f2_commercial_site_scope(date)') is null;"),'t');
 step('FUN-03: read scope is site-filtered, role-gated and independent of manual day grants');console.log('FUN03_SCOPE_PASS');
}
