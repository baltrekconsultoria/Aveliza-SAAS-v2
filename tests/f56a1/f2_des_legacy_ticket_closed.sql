-- Synthetic only; execute after availability fixture with 200000 installed and 220000 absent.
\set ON_ERROR_STOP on
select current_database() like '%synthetic%' as synthetic_guard \gset
\if :synthetic_guard
\else
\echo refusing non-synthetic database
\quit 1
\endif
insert into f2_eval_private.des_ticket_modules values('5a000000-0000-4000-8000-000000000001','A','M1',true) on conflict(site_id,module_code) do update set active=true,site_code='A';
insert into f2_eval_private.des_exit_scope(actor,day,expires_at) values('70000000-0000-4000-8000-000000000002','2026-12-01',now()+interval '1 hour') on conflict(actor,day) do update set expires_at=excluded.expires_at,revoked_at=null;
create or replace function public.des_legacy_list() returns text language plpgsql as $$declare p jsonb;begin perform public.t_claims(2);p:=public.f2_eval_session_load('2026-12-01')->'payload';p:=jsonb_set(p,'{lists}',jsonb_build_array(jsonb_build_object('code','L-OLD','customer','QA','captureIds',jsonb_build_array('c1','c3'))),true);return public.t_save(2,p);exception when others then return sqlerrm;end$$;
create or replace function public.des_legacy_exit() returns text language plpgsql as $$begin perform public.t_claims(2);return public.f2_eval_authorize_departure('2026-12-01',10,'ce000000-0000-4000-8000-000000000004','T2-A')::text;exception when others then return sqlerrm;end$$;
grant execute on function public.des_legacy_list(),public.des_legacy_exit() to authenticated;
set session authorization authenticator;set role authenticated;
insert into public.results select '10_list',public.des_legacy_list();
begin;select public.t_claims(2);insert into public.results select '11_bind',public.f2_eval_bind_synthetic_source('2026-12-01','c1','e1000000-0000-4000-8000-000000000001')::text;commit;
begin;select public.t_claims(2);insert into public.results select '12_ticket',public.f2_eval_emit_ticket('2026-12-01',8,'ce000000-0000-4000-8000-000000000001','L-OLD','M1')::text;commit;
insert into public.results select '13_close',public.des_test_close_diff(2,'{"a":"QA"}','ce000000-0000-4000-8000-000000000002',9);
reset role;reset session authorization;
-- Install only in this local test after the historical ticket is already persisted.
\ir ../../supabase/candidates/20261222220000_f2_des_closed_ticket_lists.sql
set session authorization authenticator;set role authenticated;
insert into public.results select '14_exit',public.des_legacy_exit();
reset role;reset session authorization;
do $$declare t jsonb;begin
 t:=(select v::jsonb->'ticket' from public.results where k='12_ticket');
 if (select v from public.results where k='10_list')<>'OK' or (select v from public.results where k='14_exit')<>'DES_EXIT_TICKET_NOT_CLOSED' then raise exception 'DES_TEST_LEGACY %',(select string_agg(k||'='||v,' ') from public.results where k>='10_list');end if;
 if not exists(select 1 from f2_eval_private.des_tickets where id=(t->>'ticketId')::uuid and identifier=t->>'identifier') or (select count(*) from f2_eval_private.des_synthetic_consumptions)<>0 or (select status from f2_eval_private.des_synthetic_ordinary_sources where capture_id='c1')<>'reserved' then raise exception 'DES_TEST_LEGACY_MUTATED';end if;
 raise notice 'DES_LEGACY_TICKET_NOT_CLOSED_PASS';end$$;
