-- Synthetic-only integration after f2_des_synthetic_availability.sql.
\set ON_ERROR_STOP on
-- AVZ-INT-04B data: module, exit scope and helpers this test used to inherit; c1 is bound to its source.
insert into f2_eval_private.des_ticket_modules values('5a000000-0000-4000-8000-000000000001','A','M1',true) on conflict(site_id,module_code) do update set active=true,site_code='A';
insert into f2_eval_private.des_exit_scope(actor,day,expires_at) values('70000000-0000-4000-8000-000000000002','2026-12-01',now()+interval '1 hour') on conflict(actor,day) do update set expires_at=excluded.expires_at,revoked_at=null;
create or replace function public.des_test_exit(who int,request uuid,expected bigint) returns text language plpgsql as $$begin perform public.t_claims(who);return public.f2_eval_authorize_departure('2026-12-01',expected,request,'T2-A')::text;exception when others then return sqlerrm;end$$;
grant execute on function public.des_test_exit(int,uuid,bigint) to authenticated;
create or replace function public.des_test_bind(who int,c text,s uuid) returns text language plpgsql as $$begin perform public.t_claims(who);return public.f2_eval_bind_synthetic_source('2026-12-01',c,s)::text;exception when others then return sqlerrm;end$$;
grant execute on function public.des_test_bind(int,text,uuid) to authenticated;
set session authorization authenticator;set role authenticated;
insert into public.results select '10_bind',public.des_test_bind(2,'c1','e1000000-0000-4000-8000-000000000001');
reset role;reset session authorization;
create or replace function public.des_test_add_list(who int) returns text language plpgsql as $$declare p jsonb;begin perform public.t_claims(who);p:=public.f2_eval_session_load('2026-12-01')->'payload';p:=jsonb_set(p,'{lists}',jsonb_build_array(jsonb_build_object('code','L-EX','customer','QA','captureIds',jsonb_build_array('c1','c3'),'closedAt','2026-12-01T12:00:00Z')),true);return public.t_save(who,p);exception when others then return sqlerrm;end$$;
grant execute on function public.des_test_add_list(int) to authenticated;
set session authorization authenticator;set role authenticated;
insert into public.results select '10_list',public.des_test_add_list(2);
begin;select public.t_claims(2);
insert into public.results select '11_ticket',public.f2_eval_emit_ticket('2026-12-01',8,'c7000000-0000-4000-8000-000000000001','L-EX','M1')::text;
commit;
insert into public.results select '12_close_no_reason',public.des_test_close_diff(2,'{}','c7000000-0000-4000-8000-000000000002',9);
insert into public.results select '13_close',public.des_test_close_diff(2,'{"a":"exceso con recepción acreditada"}','c7000000-0000-4000-8000-000000000003',9);
reset role;reset session authorization;
insert into f2_eval_private.des_exit_scope(actor,day,expires_at) values('70000000-0000-4000-8000-000000000002','2026-12-01',now()+interval '1 hour') on conflict(actor,day) do update set expires_at=excluded.expires_at,revoked_at=null;
set session authorization authenticator;set role authenticated;
insert into public.results select '14_exit',public.des_test_exit(2,'c7000000-0000-4000-8000-000000000004',10);
reset role;reset session authorization;
do $$declare l jsonb;begin
 if (select v from public.results where k='10_list')<>'OK' then raise exception 'DES_EXCESS_LIST %',(select v from public.results where k='10_list');end if;
 if (select v from public.results where k='12_close_no_reason')<>'DES_DIFFERENCE_REASON_REQUIRED' then raise exception 'DES_EXCESS_CLOSE_REASON';end if;
 l:=(select v::jsonb->'closure'->'lines'->0 from public.results where k='13_close');
 if (l->>'assigned')::int<>3 or (l->>'loaded')::int<>6 or (l->>'difference')::int<>3 or (l->>'pending')::int<>0 then raise exception 'DES_EXCESS_CLOSE %',l;end if;
 if (select v::jsonb->'authorization'->>'trailer' from public.results where k='14_exit')<>'T2-A' then raise exception 'DES_EXCESS_EXIT';end if;
 raise notice 'DES_EXCESS_TO_DEPARTURE_PASS';end$$;
