-- Run after f2_des_ticket_source_guard.sql; no production data.
\set ON_ERROR_STOP on
insert into f2_eval_private.des_exit_scope(actor,day,expires_at) values('70000000-0000-4000-8000-000000000002','2026-12-01',now()+interval '1 hour') on conflict(actor,day) do update set expires_at=excluded.expires_at,revoked_at=null;
set session authorization authenticator;set role authenticated;
begin;select public.t_claims(2);select public.f2_eval_close_load('2026-12-01',9,'cd000000-0000-4000-8000-000000000001','T2-A','91000000-0000-4000-8000-000000000001','{"a":"QA"}');commit;
begin;select public.t_claims(2);select public.f2_eval_authorize_departure('2026-12-01',10,'cd000000-0000-4000-8000-000000000002','T2-A');commit;
begin read only;select public.t_claims(2);
do $$declare x jsonb;begin x:=public.f2_eval_synthetic_bindings('2026-12-01');if jsonb_array_length(x->'coverage')<>2 or exists(select 1 from jsonb_array_elements(x->'coverage') c where c->>'status'<>'consumed') then raise exception 'DES_COVERAGE_CONSUMED %',x;end if;raise notice 'DES_COVERAGE_CONSUMED_PASS';end$$;commit;
reset role;reset session authorization;
