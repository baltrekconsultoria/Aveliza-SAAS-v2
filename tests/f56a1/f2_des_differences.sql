-- Synthetic-only DES-02A.2; requires A.1 and the differences candidate.
\set ON_ERROR_STOP on
truncate f2_eval_private.session_current,f2_eval_private.session_history,f2_eval_private.receipts,public.results;
delete from f2_eval_private.des_close_requests where owner='70000000-0000-4000-8000-000000000002';
update public.f2_drivers set status='active' where id='91000000-0000-4000-8000-000000000001';
update f2_eval_private.actor_scope set revoked_at=null,expires_at=now()+interval '1 hour';
update f2_eval_private.day_members set revoked_at=null,expires_at=now()+interval '1 hour';
update f2_eval_private.order_limits set expires_at=now()+interval '1 hour';
create or replace function public.des_test_close_diff(who int,reasons jsonb,request uuid,expected bigint) returns text language plpgsql as $$
begin perform public.t_claims(who);return public.f2_eval_close_load('2026-12-01',expected,request,'T2-A','91000000-0000-4000-8000-000000000001',reasons)::text;exception when others then return sqlerrm;end$$;
grant execute on function public.des_test_close_diff(int,jsonb,uuid,bigint) to authenticated;
set session authorization authenticator;set role authenticated;
insert into public.results select '01_plan',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',3,2,1)],'{}','["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001')));
insert into public.results select '02_confirm',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',3,2,1)],array['T2-A'],'["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001')));
insert into public.results select '03_initial',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',3,2,1)],array['T2-A'],'["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001'),'captures',jsonb_build_array(public.pes_capture('c1','a','T2-A'))));
insert into public.results select '04_excess_missing_reason',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',3,2,1)],array['T2-A'],'["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001'),'captures',jsonb_build_array(public.pes_capture('c1','a','T2-A'),public.pes_capture('c2','a','T2-A')||jsonb_build_object('crates',3))));
insert into public.results select '05_units_unmarked',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',3,2,1)],array['T2-A'],'["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001'),'captures',jsonb_build_array(public.pes_capture('c1','a','T2-A'),public.pes_capture('c2','a','T2-A')||jsonb_build_object('crates',3,'excessReason','extra justificado','units',24))));
insert into public.results select '06_excess_ok',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',3,2,1)],array['T2-A'],'["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001'),'captures',jsonb_build_array(public.pes_capture('c1','a','T2-A'),public.pes_capture('c2','a','T2-A')||jsonb_build_object('crates',3,'excessReason','extra justificado','units',24,'unitsSource','registered'))));
insert into public.results select '07_close_no_reason',public.des_test_close_diff(2,'{}','c3000000-0000-4000-8000-000000000001',4);
insert into public.results select '08_close_ok',public.des_test_close_diff(2,'{"a":"carga extra"}','c3000000-0000-4000-8000-000000000002',4);
insert into public.results select '09_replay',public.des_test_close_diff(2,'{"a":"carga extra"}','c3000000-0000-4000-8000-000000000002',4);
reset role;reset session authorization;
do $$declare x text;l jsonb;begin
 select string_agg(k||'='||v,' ' order by k) into x from public.results where k<='07_close_no_reason';
 if x<>'01_plan=OK 02_confirm=OK 03_initial=OK 04_excess_missing_reason=EVAL_CAPTURE_LIMIT 05_units_unmarked=DES_UNITS_SOURCE_REQUIRED 06_excess_ok=OK 07_close_no_reason=DES_DIFFERENCE_REASON_REQUIRED' then raise exception 'DES_DIFF_SETUP %',x;end if;
 l:=(select v::jsonb->'closure'->'lines'->0 from public.results where k='08_close_ok');
 if (l->>'assigned')::int<>3 or (l->>'loaded')::int<>4 or (l->>'difference')::int<>1 or (l->>'pending')::int<>0 or l->>'reason'<>'carga extra' then raise exception 'DES_DIFF_RESULT %',l;end if;
 if (select v::jsonb->>'replayed' from public.results where k='09_replay')<>'true' then raise exception 'DES_DIFF_REPLAY';end if;
 raise notice 'DES_DIFFERENCE_PASS';
end$$;
-- Second synthetic session: a shortfall remains pending, not delivered.
truncate f2_eval_private.session_current,f2_eval_private.session_history,f2_eval_private.receipts,public.results;
delete from f2_eval_private.des_close_requests where owner='70000000-0000-4000-8000-000000000002';
set session authorization authenticator;set role authenticated;
insert into public.results select '01_plan',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',3,2,1)],'{}','["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001')));
insert into public.results select '02_confirm',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',3,2,1)],array['T2-A'],'["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001')));
insert into public.results select '03_capture',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',3,2,1)],array['T2-A'],'["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001'),'captures',jsonb_build_array(public.pes_capture('c1','a','T2-A')||jsonb_build_object('units',6,'unitsSource','calculated'))));
insert into public.results select '04_no_reason',public.des_test_close_diff(2,'{}','c3000000-0000-4000-8000-000000000003',3);
insert into public.results select '05_shortage',public.des_test_close_diff(2,'{"a":"faltante informado"}','c3000000-0000-4000-8000-000000000004',3);
reset role;reset session authorization;
do $$declare l jsonb;begin
 if (select v from public.results where k='04_no_reason')<>'DES_DIFFERENCE_REASON_REQUIRED' then raise exception 'DES_SHORTAGE_REASON';end if;
 l:=(select v::jsonb->'closure'->'lines'->0 from public.results where k='05_shortage');
 if (l->>'assigned')::int<>3 or (l->>'loaded')::int<>1 or (l->>'difference')::int<>-2 or (l->>'pending')::int<>2 then raise exception 'DES_SHORTAGE_RESULT %',l;end if;
 if (select payload->'captures'->0->>'unitsSource' from f2_eval_private.session_current where actor='70000000-0000-4000-8000-000000000002' and day='2026-12-01')<>'calculated' then raise exception 'DES_UNITS_RELOAD';end if;
 raise notice 'DES_SHORTAGE_PASS';
end$$;
-- Preserved origin cap: justified excess must not fabricate T1 availability.
set role f2_eval_executor;
do $$declare p jsonb;begin
 p:=jsonb_build_object('plans',jsonb_build_array(jsonb_build_object('id','a','crates',3,'male',null,'female',null)),
  'origins',jsonb_build_array(jsonb_build_object('id','or1','assignmentId','a','rowId','r','routeId','q','supplier','s','product','p','crates',3,'male',null,'female',null)),
  'captures',jsonb_build_array(jsonb_build_object('id','c','assignmentId','a','originId','or1','crates',4,'excessReason','motivo')));
 begin perform f2_eval_private.validate_origins('{}'::jsonb,p);raise exception 'DES_ORIGIN_GUARD_MISSING';
 exception when sqlstate '22023' then if sqlerrm<>'EVAL_ORIGIN_LIMIT' then raise;end if;end;
 raise notice 'DES_ORIGIN_LIMIT_PRESERVED';
end$$;
reset role;
