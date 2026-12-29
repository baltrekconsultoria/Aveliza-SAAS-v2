begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin
 if exists(select 1 from f2_eval_private.session_history s cross join lateral jsonb_array_elements(coalesce(s.payload->'loadClosures','[]'::jsonb)) l cross join lateral jsonb_array_elements(coalesce(l->'lines','[]'::jsonb)) x where x ? 'operationalTarget') or exists(select 1 from f2_eval_private.session_current s cross join lateral jsonb_array_elements(coalesce(s.payload->'loadClosures','[]'::jsonb)) l cross join lateral jsonb_array_elements(coalesce(l->'lines','[]'::jsonb)) x where x ? 'operationalTarget') then raise exception 'FUN04C_CLOSURE_HISTORY_EXISTS';end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;
do $$declare d text;begin select definition into strict d from f2_eval_private.des_fun04c_saved_definition;execute d;end$$;
drop table f2_eval_private.des_fun04c_saved_definition;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
commit;
