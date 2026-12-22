-- Isolated synthetic session after availability fixture; run before candidate 230000 to reproduce the old emission gap.
\set ON_ERROR_STOP on
insert into f2_eval_private.des_ticket_modules values('5a000000-0000-4000-8000-000000000001','A','M1',true) on conflict(site_id,module_code) do update set active=true,site_code='A';
create or replace function public.des_test_list_closed(p_stamp text) returns text language plpgsql as $$declare p jsonb;l jsonb;begin perform public.t_claims(2);p:=public.f2_eval_session_load('2026-12-01')->'payload';l:=jsonb_build_object('code','L-CLOSED','customer','QA','captureIds',jsonb_build_array('c1','c3'));if p_stamp is not null then l:=l||jsonb_build_object('closedAt',p_stamp);end if;p:=jsonb_set(p,'{lists}',jsonb_build_array(l),true);return public.t_save(2,p);exception when others then return sqlerrm;end$$;
grant execute on function public.des_test_list_closed(text) to authenticated;
set session authorization authenticator;set role authenticated;
insert into public.results select '10_missing',public.des_test_list_closed(null);
insert into public.results select '11_bad_date',public.des_test_list_closed('2026-02-31T10:00:00Z');
insert into public.results select '12_good',public.des_test_list_closed('2026-12-01T12:00:00Z');
begin;select public.t_claims(2);insert into public.results select '13_emit_no_ordinary_reservation',public.f2_eval_emit_ticket('2026-12-01',8,'cb000000-0000-4000-8000-000000000001','L-CLOSED','M1')::text;commit;
reset role;reset session authorization;
do $$begin
 if (select v from public.results where k='10_missing')<>'DES_LIST_NOT_CLOSED' or (select v from public.results where k='11_bad_date')<>'DES_LIST_NOT_CLOSED' or (select v from public.results where k='12_good')<>'OK' then raise exception 'DES_LIST_CLOSED_TEST %',(select string_agg(k||'='||v,' ') from public.results where k between '10_missing' and '12_good');end if;
 if (select v::jsonb->'ticket'->>'listCode' from public.results where k='13_emit_no_ordinary_reservation')<>'L-CLOSED' or exists(select 1 from f2_eval_private.des_synthetic_ordinary_sources where capture_id='c1') then raise exception 'DES_SOURCE_EMIT_OBSERVATION';end if;
 raise notice 'DES_LIST_CLOSED_PASS; DES_EMISSION_WITHOUT_SOURCE_CONFIRMED';end$$;
