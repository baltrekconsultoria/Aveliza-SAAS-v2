-- Refuse reversal when evaluation history already depends on difference semantics.
begin;
do $$begin
 if to_regprocedure('public.f2_eval_emit_ticket(date,bigint,uuid,text,text)') is not null or to_regprocedure('f2_eval_private.des_synthetic_claim(uuid,date,jsonb,numeric,jsonb)') is not null then raise exception 'DES_DIFF_DEPENDENCY';end if;
 if exists(select 1 from f2_eval_private.des_close_requests where reasons<>'{}'::jsonb)
 or exists(select 1 from (select payload from f2_eval_private.session_current union all select payload from f2_eval_private.session_history union all select payload from f2_eval_private.receipts) s cross join lateral jsonb_array_elements(coalesce(s.payload->'captures','[]'::jsonb)) c where c ? 'excessReason' or c ? 'unitsSource')
 then raise exception 'DES_DIFFERENCE_DATA_PRESENT';end if;
end$$;
drop function public.f2_eval_close_load(date,bigint,uuid,text,uuid,jsonb);
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;
do $patch$ declare d text;n text;begin
 d:=pg_get_functiondef('public.f2_eval_session_save(date,bigint,uuid,jsonb)'::regprocedure);
 n:=replace(d,'if total>(current_plan->>''crates'')::numeric and not f2_eval_private.des_capture_excess_valid(p_payload,old_row.payload,''assignmentId'',c->>''assignmentId'',(current_plan->>''crates'')::numeric,a,p_day) then raise exception ''EVAL_CAPTURE_LIMIT''','if total>(current_plan->>''crates'')::numeric then raise exception ''EVAL_CAPTURE_LIMIT''');
 if n=d then raise exception 'DES_DIFF_ROLLBACK_FAILED';end if;execute n;
end $patch$;
drop trigger f2_eval_v_des_capture_metadata on f2_eval_private.session_current;
drop function f2_eval_private.des_capture_metadata_guard();
drop function f2_eval_private.des_capture_excess_valid(jsonb,jsonb,text,text,numeric,uuid,date);
drop function f2_eval_private.des_reserve_available_excess(uuid,date,jsonb,numeric,jsonb);
alter table f2_eval_private.des_close_requests drop column reasons;
reset role;
revoke create on schema public from f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
