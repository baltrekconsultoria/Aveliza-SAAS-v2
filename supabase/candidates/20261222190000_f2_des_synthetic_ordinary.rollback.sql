begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin
 if to_regprocedure('f2_eval_private.des_ticket_source_guard()') is not null then raise exception 'DES_TICKET_SOURCE_DEPENDENCY';end if;
 if to_regprocedure('public.f2_eval_synthetic_bindings(date)') is not null then raise exception 'DES_BINDINGS_DEPENDENCY';end if;
 if exists(select 1 from f2_eval_private.des_synthetic_ordinary_sources) or exists(select 1 from f2_eval_private.des_synthetic_consumptions where kind='ordinary') then raise exception 'DES_ORDINARY_DATA_PRESENT';end if;
end$$;
drop function public.f2_eval_bind_synthetic_source(date,text,uuid);
drop function f2_eval_private.des_qa_provision_source(uuid,uuid,date,uuid,text,text,text,uuid,text,text);
drop index f2_eval_private.des_qa_source_identity;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop trigger f2_eval_s_des_ordinary_release on f2_eval_private.session_current;
reset role;
drop function f2_eval_private.des_ordinary_release();
do $$declare r record;begin for r in select body from f2_eval_private.des_ordinary_saved_definitions order by name loop execute r.body;end loop;end$$;
drop table f2_eval_private.des_ordinary_saved_definitions;
alter table f2_eval_private.des_synthetic_ordinary_sources drop column quantity,drop column status;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
