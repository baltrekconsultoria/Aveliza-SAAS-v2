-- Requires the synthetic availability fixture, helper from f2_des_ordinary_binding.sql, and candidates 210000/220000/230000.
\set ON_ERROR_STOP on
insert into f2_eval_private.des_ticket_modules values('5a000000-0000-4000-8000-000000000001','A','M1',true) on conflict(site_id,module_code) do update set active=true,site_code='A';
create or replace function public.des_ticket_source_emit() returns text language plpgsql as $$begin perform public.t_claims(2);return public.f2_eval_emit_ticket('2026-12-01',8,'cc000000-0000-4000-8000-000000000001','L-COVER','M1')::text;exception when others then return sqlerrm;end$$;
create or replace function public.des_ticket_source_list() returns text language plpgsql as $$declare p jsonb;begin perform public.t_claims(2);p:=public.f2_eval_session_load('2026-12-01')->'payload';p:=jsonb_set(p,'{lists}',jsonb_build_array(jsonb_build_object('code','L-COVER','customer','QA','captureIds',jsonb_build_array('c1','c3'),'closedAt','2026-12-01T12:00:00Z')),true);return public.t_save(2,p);exception when others then return sqlerrm;end$$;
grant execute on function public.des_ticket_source_emit(),public.des_ticket_source_list() to authenticated;
set session authorization authenticator;set role authenticated;
insert into public.results select '10_list',public.des_ticket_source_list();
insert into public.results select '11_pending',public.des_ticket_source_emit();
reset role;reset session authorization;
do $$begin if (select v from public.results where k='11_pending')<>'DES_TICKET_SOURCE_UNCOVERED' or exists(select 1 from f2_eval_private.des_tickets) or exists(select 1 from f2_eval_private.des_ticket_counters) then raise exception 'DES_TEST_TICKET_PENDING %',(select v from public.results where k='11_pending');end if;end$$;
set session authorization authenticator;set role authenticated;
begin read only;select public.t_claims(2);
do $$declare x jsonb;begin x:=public.f2_eval_synthetic_bindings('2026-12-01');if not exists(select 1 from jsonb_array_elements(x->'coverage') b where b->>'captureId'='c1' and b->>'status'='pending') or not exists(select 1 from jsonb_array_elements(x->'coverage') b where b->>'captureId'='c3' and b->>'status'='covered' and b->>'excessQuantity'='3') then raise exception 'DES_TEST_PENDING %',x;end if;end$$;commit;
insert into public.results select '12_bind',public.des_test_bind(2,'c1','e1000000-0000-4000-8000-000000000001');
begin read only;select public.t_claims(2);
do $$declare x jsonb;begin x:=public.f2_eval_synthetic_bindings('2026-12-01');if not exists(select 1 from jsonb_array_elements(x->'coverage') b where b->>'captureId'='c1' and b->>'status'='covered' and b->>'ordinaryQuantity'='3') then raise exception 'DES_TEST_READONLY %',x;end if;raise notice 'DES_BINDINGS_READ_ONLY_PASS';end$$;commit;
insert into public.results select '13_emit',public.des_ticket_source_emit();
insert into public.results select '14_replay',public.des_ticket_source_emit();
reset role;reset session authorization;
do $$begin
 if (select v::jsonb->'ticket'->>'listCode' from public.results where k='13_emit')<>'L-COVER' or (select v::jsonb->>'replayed' from public.results where k='14_replay')<>'true' or (select count(*) from f2_eval_private.des_tickets)<>1 or (select reserved_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000001')<>7 then raise exception 'DES_TICKET_SOURCE_TEST %',(select string_agg(k||'='||v,' ') from public.results where k>='10_list');end if;
 raise notice 'DES_TICKET_SOURCE_RECOVERY_PASS';end$$;
