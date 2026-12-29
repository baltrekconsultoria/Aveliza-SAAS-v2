-- Fail closed: preserve synthetic source links and reservation history.
begin;
do $$begin
 if to_regprocedure('f2_eval_private.des_synthetic_departure()') is not null then raise exception 'DES_CONSUMPTION_DEPENDENCY';end if;
 if exists(select 1 from f2_eval_private.des_excess_sources) or exists(select 1 from f2_eval_private.des_excess_claims) or exists(select 1 from f2_eval_private.des_excess_context) then raise exception 'DES_AVAILABILITY_DATA_PRESENT';end if;
end$$;
drop function public.f2_eval_excess_sources(date,text);
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop trigger f2_eval_t_des_excess_context on f2_eval_private.session_current;
drop trigger f2_eval_des_excess_context_end on f2_eval_private.session_current;
create or replace function f2_eval_private.des_reserve_available_excess(p_owner uuid,p_day date,p_capture jsonb,p_quantity numeric,p_payload jsonb) returns boolean language sql volatile set search_path='' as $$ select false $$;
do $patch$ declare d text;n text;begin
 d:=pg_get_functiondef('f2_eval_private.validate_origins(jsonb,jsonb)'::regprocedure);
 n:=replace(d,'if sc>(o->>''crates'')::numeric and not f2_eval_private.des_origin_excess_valid(p_new,c->>''originId'',(o->>''crates'')::numeric) then raise exception ''EVAL_ORIGIN_LIMIT''','if sc>(o->>''crates'')::numeric then raise exception ''EVAL_ORIGIN_LIMIT''');
 if n=d then raise exception 'DES_AVAILABILITY_ORIGIN_ROLLBACK_FAILED';end if;execute n;
end $patch$;
reset role;
drop function f2_eval_private.des_origin_excess_valid(jsonb,text,numeric);
drop function f2_eval_private.des_excess_context_begin();
drop function f2_eval_private.des_excess_context_end();
drop function f2_eval_private.des_synthetic_claim(uuid,date,jsonb,numeric,jsonb);
drop table f2_eval_private.des_excess_claims,f2_eval_private.des_excess_sources,f2_eval_private.des_excess_context;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
