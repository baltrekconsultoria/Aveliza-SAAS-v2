-- Run after f2_des_ordinary_split.sql on the isolated synthetic fixture.
\set ON_ERROR_STOP on
create or replace function public.des_test_bindings(who int) returns text language plpgsql as $$begin perform public.t_claims(who);return public.f2_eval_synthetic_bindings('2026-12-01')::text;exception when others then return sqlerrm;end$$;
grant execute on function public.des_test_bindings(int) to authenticated;
set session authorization authenticator;set role authenticated;
insert into public.results select '10_bindings',public.des_test_bindings(2);
insert into public.results select '11_other_actor',public.des_test_bindings(5);
reset role;reset session authorization;
do $$declare x jsonb;begin
 if has_function_privilege('anon','public.f2_eval_synthetic_bindings(date)','execute') or has_function_privilege('service_role','public.f2_eval_synthetic_bindings(date)','execute') then raise exception 'DES_BINDINGS_PRIVILEGE';end if;
 x:=(select v::jsonb from public.results where k='10_bindings');
 if (x->>'revision')::bigint<>(select revision from f2_eval_private.session_current where actor='70000000-0000-4000-8000-000000000002' and day='2026-12-01') or jsonb_array_length(x->'coverage')<>1 or not exists(select 1 from jsonb_array_elements(x->'coverage') b where b->>'captureId'='split1' and b->>'status'='covered' and b->>'ordinaryQuantity'='2') or exists(select 1 from jsonb_array_elements(x->'coverage') b where b->>'captureId'='split2') then raise exception 'DES_BINDINGS_RELOAD %',x;end if;
 if (select v from public.results where k='11_other_actor') not in ('EVAL_DENIED','DES_BINDINGS_DENIED','EVAL_REVISION_CONFLICT') then raise exception 'DES_BINDINGS_ISOLATION %',(select v from public.results where k='11_other_actor');end if;
end$$;
update f2_eval_private.actor_scope set revoked_at=now() where actor='70000000-0000-4000-8000-000000000002' and day='2026-12-01';
set session authorization authenticator;set role authenticated;
insert into public.results select '12_revoked',public.des_test_bindings(2);
reset role;reset session authorization;
update f2_eval_private.actor_scope set revoked_at=null where actor='70000000-0000-4000-8000-000000000002' and day='2026-12-01';
do $$begin if (select v from public.results where k='12_revoked') not in ('EVAL_DENIED','DES_BINDINGS_DENIED') then raise exception 'DES_BINDINGS_REVOKED %',(select v from public.results where k='12_revoked');end if;raise notice 'DES_BINDINGS_RECOVERY_PASS';end$$;
