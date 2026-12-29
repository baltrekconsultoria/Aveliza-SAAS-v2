-- Run after f2_des_synthetic_availability.sql on the existing guarded synthetic fixture.
\set ON_ERROR_STOP on
-- AVZ-INT-04B data: module, exit scope and helpers this test used to inherit; c1 is bound to its source.
insert into f2_eval_private.des_ticket_modules values('5a000000-0000-4000-8000-000000000001','A','M1',true) on conflict(site_id,module_code) do update set active=true,site_code='A';
insert into f2_eval_private.des_exit_scope(actor,day,expires_at) values('70000000-0000-4000-8000-000000000002','2026-12-01',now()+interval '1 hour') on conflict(actor,day) do update set expires_at=excluded.expires_at,revoked_at=null;
create or replace function public.des_test_bind(who int,c text,s uuid) returns text language plpgsql as $$begin perform public.t_claims(who);return public.f2_eval_bind_synthetic_source('2026-12-01',c,s)::text;exception when others then return sqlerrm;end$$;
grant execute on function public.des_test_bind(int,text,uuid) to authenticated;
set session authorization authenticator;set role authenticated;
insert into public.results select '10_bind',public.des_test_bind(2,'c1','e1000000-0000-4000-8000-000000000001');
reset role;reset session authorization;
create or replace function public.des_test_exit(who int,request uuid,expected bigint) returns text language plpgsql as $$begin perform public.t_claims(who);return public.f2_eval_authorize_departure('2026-12-01',expected,request,'T2-A')::text;exception when others then return sqlerrm;end$$;
create or replace function public.des_test_add_list(who int) returns text language plpgsql as $$declare p jsonb;begin perform public.t_claims(who);p:=public.f2_eval_session_load('2026-12-01')->'payload';p:=jsonb_set(p,'{lists}',jsonb_build_array(jsonb_build_object('code','L-EX','customer','QA','captureIds',jsonb_build_array('c1','c3'),'closedAt','2026-12-01T12:00:00Z')),true);return public.t_save(who,p);exception when others then return sqlerrm;end$$;
grant execute on function public.des_test_exit(int,uuid,bigint),public.des_test_add_list(int) to authenticated;
set session authorization authenticator;set role authenticated;
insert into public.results select '10_list',public.des_test_add_list(2);
begin;select public.t_claims(2);insert into public.results select '11_ticket',public.f2_eval_emit_ticket('2026-12-01',8,'c7000000-0000-4000-8000-000000000001','L-EX','M1')::text;commit;
insert into public.results select '12_close',public.des_test_close_diff(2,'{"a":"exceso con recepcion"}','c7000000-0000-4000-8000-000000000003',9);
reset role;reset session authorization;
-- A ticketed capture whose reservation is missing: removed here as data, since no API path produces it any more.
delete from f2_eval_private.des_synthetic_ordinary_sources where owner='70000000-0000-4000-8000-000000000002' and capture_id='c1';
update t2.inventory_buckets set reserved_qty=reserved_qty-3 where id='b1000000-0000-4000-8000-000000000001';
set session authorization authenticator;set role authenticated;
insert into public.results select '13_missing',public.des_test_exit(2,'c7000000-0000-4000-8000-000000000004',10);
reset role;reset session authorization;
do $$begin if (select v from public.results where k='13_missing')<>'DES_ORDINARY_RESERVATION_REQUIRED' then raise exception 'DES_TEST_EXPECT_MISSING %',(select v from public.results where k='13_missing');end if; if (select physical_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000002')<>5 or (select status from f2_eval_private.des_excess_claims where capture_id='c3')<>'reserved' then raise exception 'DES_TEST_PARTIAL_FAILURE';end if;end$$;
insert into f2_eval_private.des_synthetic_ordinary_sources(owner,day,capture_id,source_id,quantity,status) values('70000000-0000-4000-8000-000000000002','2026-12-01','c1','e1000000-0000-4000-8000-000000000001',3,'reserved');
update t2.inventory_buckets set reserved_qty=reserved_qty+3 where id='b1000000-0000-4000-8000-000000000001';
-- Deliberately abort an otherwise successful exit; all inventory and event writes roll back.
set session authorization authenticator;set role authenticated;
do $$begin begin perform public.t_claims(2);perform public.f2_eval_authorize_departure('2026-12-01',10,'c7000000-0000-4000-8000-000000000099','T2-A');raise exception 'TEST_ABORT';exception when others then if sqlerrm<>'TEST_ABORT' then raise;end if;end;end$$;
reset role;reset session authorization;
do $$begin if (select count(*) from f2_eval_private.des_synthetic_consumptions)<>0 or (select status from f2_eval_private.des_excess_claims where capture_id='c3')<>'reserved' then raise exception 'DES_TEST_ROLLBACK';end if;end$$;
set session authorization authenticator;set role authenticated;
insert into public.results select '14_exit',public.des_test_exit(2,'c7000000-0000-4000-8000-000000000004',10);
insert into public.results select '15_replay',public.des_test_exit(2,'c7000000-0000-4000-8000-000000000004',10);
reset role;reset session authorization;
do $$declare r jsonb;begin
 if (select v from public.results where k='10_list')<>'OK' then raise exception 'DES_TEST_LIST';end if;
 r:=(select v::jsonb from public.results where k='14_exit');if r->'authorization'->>'trailer'<>'T2-A' then raise exception 'DES_TEST_EXIT %',r;end if;
 if (select v::jsonb->>'replayed' from public.results where k='15_replay')<>'true' then raise exception 'DES_TEST_REPLAY';end if;
 if (select physical_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000001')<>7 or (select reserved_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000001')<>4 or (select physical_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000002')<>2 or (select reserved_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000002')<>0 then raise exception 'DES_TEST_BALANCES';end if;
 if (select status from f2_eval_private.des_excess_claims where capture_id='c3')<>'consumed' or (select sum(quantity) from f2_eval_private.des_synthetic_consumptions)<>6 then raise exception 'DES_TEST_CONSUMPTIONS';end if;
 raise notice 'DES_SYNTHETIC_CONSUMPTION_PASS';end$$;


create or replace function public.des_consumption_tamper(mode text) returns text language plpgsql as $$declare p jsonb;begin
 perform public.t_claims(2);p:=public.f2_eval_session_load('2026-12-01')->'payload';
 if mode='remove' then p:=jsonb_set(p,'{loadClosures}','[]'::jsonb);
 elsif mode='annul' then p:=jsonb_set(p,'{annulments}',coalesce(p->'annulments','[]'::jsonb)||jsonb_build_array(jsonb_build_object('captureId','c1','reason','QA','at','2026-12-01T12:00:00Z')));
 elsif mode='add' then p:=jsonb_set(p,'{captures}',(p->'captures')||jsonb_build_array(public.pes_capture('c-new','a','T2-A')));end if;
 return public.t_save(2,p);exception when others then return sqlerrm;end$$;
grant execute on function public.des_consumption_tamper(text) to authenticated;
set session authorization authenticator;set role authenticated;
insert into public.results select '16_remove',public.des_consumption_tamper('remove');
insert into public.results select '17_annul',public.des_consumption_tamper('annul');
insert into public.results select '18_add',public.des_consumption_tamper('add');
reset role;reset session authorization;
do $$begin
 if exists(select 1 from public.results where (k='16_remove' and v not in ('DES_CLOSED_LOAD_IMMUTABLE','EVAL_RECORD_IMMUTABLE')) or (k='17_annul' and v not in ('DES_CLOSED_LOAD_IMMUTABLE','EVAL_LIST_LOCKED')) or (k='18_add' and v not in ('DES_CLOSED_LOAD_IMMUTABLE','EVAL_CAPTURE_LIMIT'))) then raise exception 'DES_TEST_IMMUTABILITY %',(select string_agg(k||'='||v,' ') from public.results where k in ('16_remove','17_annul','18_add'));end if;
 raise notice 'DES_CLOSED_LOAD_IMMUTABLE_PASS';end$$;

set session authorization authenticator;set role authenticated;
begin;select public.t_claims(2);
do $$declare p jsonb; x jsonb;begin
 p:=public.f2_eval_session_load('2026-12-01')->'payload';
 if jsonb_array_length(p->'exitAuthorizations')<>1 or public.t_save(2,p)<>'OK' then raise exception 'DES_TEST_RELOAD';end if;
 x:=public.f2_eval_excess_sources('2026-12-01','a');
 if (select (s->>'available')::int from jsonb_array_elements(x) s where s->>'id'='e1000000-0000-4000-8000-000000000001')<>3 or (select (s->>'available')::int from jsonb_array_elements(x) s where s->>'id'='e1000000-0000-4000-8000-000000000002')<>2 then raise exception 'DES_TEST_REMAINING %',x;end if;
 raise notice 'DES_CONSUMPTION_RELOAD_PASS';end$$;commit;
reset role;reset session authorization;
