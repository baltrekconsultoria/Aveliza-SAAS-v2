-- Synthetic evaluation only; ticket coverage proposal is explicitly installed by the test.
\set ON_ERROR_STOP on
insert into f2_eval_private.des_exit_scope(actor,day,expires_at) values('70000000-0000-4000-8000-000000000002','2026-12-01',now()+interval '1 hour') on conflict(actor,day) do update set expires_at=excluded.expires_at,revoked_at=null;
create or replace function public.des_test_exit(who int,request uuid,expected bigint) returns text language plpgsql as $$begin perform public.t_claims(who);return public.f2_eval_authorize_departure('2026-12-01',expected,request,'T2-A')::text;exception when others then return sqlerrm;end$$;
create or replace function public.des_test_add_list(who int) returns text language plpgsql as $$declare p jsonb;begin perform public.t_claims(who);p:=public.f2_eval_session_load('2026-12-01')->'payload';p:=jsonb_set(p,'{lists}',jsonb_build_array(jsonb_build_object('code','L-1','customer','QA','captureIds',jsonb_build_array('c1'),'closedAt','2026-12-01T12:00:00Z'),jsonb_build_object('code','L-2','customer','QA','captureIds',jsonb_build_array('c3'),'closedAt','2026-12-01T12:00:00Z')),true);return public.t_save(who,p);exception when others then return sqlerrm;end$$;
grant execute on function public.des_test_exit(int,uuid,bigint),public.des_test_add_list(int) to authenticated;
set session authorization authenticator;set role authenticated;
insert into public.results select '10_bind',public.des_test_bind(2,'c1','e1000000-0000-4000-8000-000000000001');
insert into public.results select '11_close',public.des_test_close_diff(2,'{"a":"exceso QA"}','ca000000-0000-4000-8000-000000000001',7);
insert into public.results select '12_no_ticket',public.des_test_exit(2,'ca000000-0000-4000-8000-000000000002',8);
reset role;reset session authorization;
do $$begin
 if (select v from public.results where k='12_no_ticket')<>'DES_EXIT_TICKET_REQUIRED' then raise exception 'DES_TEST_TICKET_REQUIRED %',(select v from public.results where k='12_no_ticket');end if;
 if (select status from f2_eval_private.des_synthetic_ordinary_sources where capture_id='c1')<>'reserved' or (select reserved_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000001')<>7 or (select count(*) from f2_eval_private.des_synthetic_consumptions)<>0 then raise exception 'DES_TEST_TICKET_ATOMICITY';end if;
end$$;
set session authorization authenticator;set role authenticated;
insert into public.results select '13_list',public.des_test_add_list(2);
begin;select public.t_claims(2);insert into public.results select '14_ticket',public.f2_eval_emit_ticket('2026-12-01',9,'ca000000-0000-4000-8000-000000000003','L-1','M1')::text;commit;
insert into public.results select '14b_partial',public.des_test_exit(2,'ca000000-0000-4000-8000-000000000005',10);
begin;select public.t_claims(2);insert into public.results select '14c_ticket',public.f2_eval_emit_ticket('2026-12-01',10,'ca000000-0000-4000-8000-000000000006','L-2','M1')::text;commit;
insert into public.results select '15_exit',public.des_test_exit(2,'ca000000-0000-4000-8000-000000000004',11);
insert into public.results select '16_replay',public.des_test_exit(2,'ca000000-0000-4000-8000-000000000004',11);
reset role;reset session authorization;
do $$begin
 if (select v from public.results where k='14b_partial')<>'DES_EXIT_TICKET_REQUIRED' or (select v from public.results where k='13_list')<>'OK' or (select v::jsonb->'authorization'->>'trailer' from public.results where k='15_exit')<>'T2-A' or (select v::jsonb->>'replayed' from public.results where k='16_replay')<>'true' then raise exception 'DES_TEST_COVERED_EXIT %',(select string_agg(k||'='||v,' ') from public.results where k between '13_list' and '16_replay');end if;
 if (select status from f2_eval_private.des_synthetic_ordinary_sources where capture_id='c1')<>'consumed' or (select status from f2_eval_private.des_excess_claims where capture_id='c3')<>'consumed' or (select sum(quantity) from f2_eval_private.des_synthetic_consumptions)<>6 or (select physical_qty||':'||reserved_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000001')<>'7:4' then raise exception 'DES_TEST_COVERED_BALANCE';end if;
 raise notice 'DES_ORDINARY_TICKET_DEPARTURE_PASS';end$$;
