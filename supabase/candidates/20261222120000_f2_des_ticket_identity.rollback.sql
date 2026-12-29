-- AVZ-DES-02A WIP: do not delete issued identifiers or their idempotency receipts.
begin;
do $$begin
 if to_regprocedure('public.f2_eval_ticket_modules(date)') is not null then raise exception 'DES_MODULE_READ_DEPENDENCY';end if;
 if to_regprocedure('public.f2_eval_emit_ticket(date,bigint,uuid,text,text)') is not null then raise exception 'DES_TICKET_DEPENDENCY';end if;
 if exists(select 1 from f2_eval_private.des_ticket_modules) or exists(select 1 from f2_eval_private.des_tickets) or exists(select 1 from f2_eval_private.des_ticket_requests)
 or exists(select 1 from f2_eval_private.des_ticket_counters) then raise exception 'DES_TICKET_DATA_PRESENT';end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop function f2_eval_private.des_allocate_ticket(uuid,text,text,uuid);
drop table f2_eval_private.des_ticket_requests,f2_eval_private.des_tickets,f2_eval_private.des_ticket_counters,f2_eval_private.des_ticket_modules;
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
