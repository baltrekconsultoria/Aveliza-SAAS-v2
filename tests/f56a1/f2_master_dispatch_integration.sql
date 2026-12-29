-- Requires the existing T2/PES fixture and the T2 master candidate in a disposable DB.
\set ON_ERROR_STOP on
truncate f2_eval_private.session_current,f2_eval_private.session_history,f2_eval_private.receipts,public.results;
update f2_eval_private.actor_scope set revoked_at=null,expires_at=now()+interval '1 hour';
update f2_eval_private.day_members set revoked_at=null,expires_at=now()+interval '1 hour';
update f2_eval_private.order_limits set expires_at=now()+interval '1 hour';
update public.f2_vehicles set status='active' where id='90000000-0000-4000-8000-000000000001';
update public.f2_vehicle_sites set available=true where vehicle_id='90000000-0000-4000-8000-000000000001';
set session authorization authenticator;set role authenticated;
insert into public.results select '01_guarda',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',3,2,1)],'{}','["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001')));
insert into public.results select '02_confirma',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',3,2,1)],array['T2-A'],'["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001')));
reset role;reset session authorization;
-- Inactivation after confirmation must not erase or invalidate historic work.
update public.f2_vehicles set status='inactive' where id='90000000-0000-4000-8000-000000000001';
update public.f2_vehicle_sites set available=false where vehicle_id='90000000-0000-4000-8000-000000000001';
set session authorization authenticator;set role authenticated;
insert into public.results select '03_pesa',public.t_save(7,public.doc(array[public.plan('a','j','T2-A',3,2,1)],array['T2-A'],'["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001'),'captures',jsonb_build_array(public.pes_capture('c','a','T2-A'))));
reset role;reset session authorization;
do $$declare got text;begin
 select string_agg(k||'='||v,' ' order by k collate "C") into got from public.results;
 if got is distinct from '01_guarda=OK 02_confirma=OK 03_pesa=OK' then raise exception 'F2_MASTER_INTEGRATION_FAIL %',got;end if;
 raise notice 'F2_MASTER_INTEGRATION_PASS %',got;
end$$;
