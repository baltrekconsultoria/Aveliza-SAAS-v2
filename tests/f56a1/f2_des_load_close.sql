-- Synthetic-only DES-02A.1; requires existing T2 fixture plus PES/site/MAE/close candidates.
\set ON_ERROR_STOP on
delete from f2_eval_private.des_close_requests where owner='70000000-0000-4000-8000-000000000002';
delete from public.f2_driver_sites where driver_id in ('91000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000002');
delete from public.f2_vehicle_sites where vehicle_id='90000000-0000-4000-8000-000000000001';
delete from public.f2_drivers where id in ('91000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000002');
delete from public.f2_vehicles where id='90000000-0000-4000-8000-000000000001';
truncate f2_eval_private.session_current,f2_eval_private.session_history,f2_eval_private.receipts,public.results;
update f2_eval_private.actor_scope set revoked_at=null,expires_at=now()+interval '1 hour';
update f2_eval_private.day_members set revoked_at=null,expires_at=now()+interval '1 hour';
update f2_eval_private.supervisor_scope set revoked_at=null,expires_at=now()+interval '1 hour';
update f2_eval_private.order_limits set expires_at=now()+interval '1 hour';
insert into public.f2_vehicles(id,plate,capacity_crates,status) values('90000000-0000-4000-8000-000000000001','QA-T2',100,'active');
insert into public.f2_drivers(id,full_name,status) values('91000000-0000-4000-8000-000000000001','Chofer QA','active'),('91000000-0000-4000-8000-000000000002','Chofer fuera de sede','active');
insert into public.f2_vehicle_sites values('90000000-0000-4000-8000-000000000001','5a000000-0000-4000-8000-000000000001',true);
insert into public.f2_driver_sites values('91000000-0000-4000-8000-000000000001','5a000000-0000-4000-8000-000000000001',true),('91000000-0000-4000-8000-000000000002','5a000000-0000-4000-8000-000000000002',true);
create or replace function public.des_test_close(who int,driver uuid,request uuid,expected bigint) returns text language plpgsql as $$
begin perform public.t_claims(who);return public.f2_eval_close_load('2026-12-01',expected,request,'T2-A',driver)::text;exception when others then return sqlerrm;end$$;
grant execute on function public.des_test_close(int,uuid,uuid,bigint) to authenticated;
set session authorization authenticator;set role authenticated;
insert into public.results select '01_plan',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',1,1,0)],'{}','["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001')));
insert into public.results select '02_confirm',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',1,1,0)],array['T2-A'],'["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001')));
insert into public.results select '03_capture',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',1,1,0)],array['T2-A'],'["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001'),'captures',jsonb_build_array(public.pes_capture('c','a','T2-A'))));
begin; select public.t_claims(2);
do $$declare x jsonb;begin x:=public.f2_eval_t2_drivers('2026-12-01');if jsonb_array_length(x)<>1 or x->0->>'name'<>'Chofer QA' then raise exception 'DRIVER_LIST_SCOPE %',x;end if;end$$; commit;
insert into public.results select '03b_bypass',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',1,1,0)],array['T2-A'],'["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001'),'captures',jsonb_build_array(public.pes_capture('c','a','T2-A')),'loadClosures',jsonb_build_array(jsonb_build_object('code','forged','trailer','T2-A','captureIds',jsonb_build_array('c'),'at',now()))));
insert into public.results select '04_driver_null',public.des_test_close(2,null,'c1000000-0000-4000-8000-000000000001',3);
insert into public.results select '05_driver_wrong_site',public.des_test_close(2,'91000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000002',3);
insert into public.results select '06_site_denied',public.des_test_close(5,'91000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000003',3);
insert into public.results select '07_success',public.des_test_close(2,'91000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000004',3);
insert into public.results select '08_replay',public.des_test_close(2,'91000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000004',3);
insert into public.results select '09_changed_request',public.des_test_close(2,'91000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000004',3);
reset role;reset session authorization;
update public.f2_drivers set full_name='Nombre cambiado',status='inactive' where id='91000000-0000-4000-8000-000000000001';
do $$declare x text;begin
 select string_agg(k||'='||v,' ' order by k) into x from public.results where k<='06_site_denied';
 if x<>'01_plan=OK 02_confirm=OK 03_capture=OK 03b_bypass=DES_CLOSE_RPC_REQUIRED 04_driver_null=DES_CLOSE_INVALID 05_driver_wrong_site=DES_DRIVER_UNAVAILABLE 06_site_denied=EVAL_REVISION_CONFLICT' then raise exception 'DES_CLOSE_SETUP %',x;end if;
 if (select v from public.results where k='07_success')::jsonb->'closure'->'association'->>'driverId'<>'91000000-0000-4000-8000-000000000001' then raise exception 'DES_CLOSE_DRIVER';end if;
 if (select v from public.results where k='08_replay')::jsonb->>'replayed'<>'true' then raise exception 'DES_CLOSE_REPLAY';end if;
 if (select v from public.results where k='09_changed_request')<>'DES_CLOSE_REQUEST_CONFLICT' then raise exception 'DES_CLOSE_CONFLICT';end if;
 if (select payload->'loadClosures'->0->'association'->>'driverName' from f2_eval_private.session_current where actor='70000000-0000-4000-8000-000000000002' and day='2026-12-01')<>'Chofer QA' then raise exception 'DES_DRIVER_HISTORY';end if;
 raise notice 'DES_CLOSE_01_PASS';
end$$;
