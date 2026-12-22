-- Required by confirmed functional rule; install only after the coordinated QA preflight is GO.
-- Requires DES actions. Every live capture in a closed truck must have an emitted ticket.
begin;
set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin if to_regclass('f2_eval_private.des_ticket_captures') is null then raise exception 'DES_TICKET_COVERAGE_PREREQUISITE';end if;end$$;
create function f2_eval_private.des_ticket_coverage_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare e jsonb;closure jsonb;cid text;
begin
 for e in select v from jsonb_array_elements(coalesce(new.payload->'exitAuthorizations','[]'::jsonb)) v where not exists(select 1 from jsonb_array_elements(coalesce(old.payload->'exitAuthorizations','[]'::jsonb)) o where o=v) loop
  select l into closure from jsonb_array_elements(coalesce(new.payload->'loadClosures','[]'::jsonb)) l where l->>'code'=e->>'closureCode' and l->>'trailer'=e->>'trailer';
  if closure is null or jsonb_typeof(closure->'captureIds') is distinct from 'array' or jsonb_array_length(closure->'captureIds')=0 then raise exception 'DES_EXIT_CLOSURE_REQUIRED' using errcode='23514';end if;
  for cid in select jsonb_array_elements_text(closure->'captureIds') loop
   if not exists(select 1 from f2_eval_private.des_ticket_captures tc join f2_eval_private.des_tickets t on t.id=tc.ticket_id join lateral jsonb_array_elements(coalesce(new.payload->'issuedTickets','[]'::jsonb)) x on x->>'ticketId'=t.id::text where tc.owner=new.actor and tc.day=new.day and tc.capture_id=cid and x->>'trailer'=e->>'trailer' and x->'captureIds' ? cid) then raise exception 'DES_EXIT_TICKET_REQUIRED' using errcode='23514';end if;
  end loop;
 end loop;return new;
end$$;
revoke all on function f2_eval_private.des_ticket_coverage_guard() from public,anon,authenticated,service_role;
grant execute on function f2_eval_private.des_ticket_coverage_guard() to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create trigger f2_eval_b_des_ticket_coverage before update on f2_eval_private.session_current for each row execute function f2_eval_private.des_ticket_coverage_guard();
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
