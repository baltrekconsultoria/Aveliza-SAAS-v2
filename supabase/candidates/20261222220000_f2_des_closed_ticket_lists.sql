-- Confirmed rule: new ticket lists must be closed before persistence and emission.
-- A legacy malformed list remains readable but cannot be emitted.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin if to_regclass('f2_eval_private.des_ticket_captures') is null then raise exception 'DES_LIST_CLOSED_PREREQUISITE';end if;end$$;
create function f2_eval_private.des_list_closed_valid(p jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare stamp text;v timestamptz;
begin
 if jsonb_typeof(p->'closedAt') is distinct from 'string' then return false;end if;
 stamp:=p->>'closedAt';
 if stamp !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$' then return false;end if;
 begin v:=stamp::timestamptz;exception when invalid_datetime_format or datetime_field_overflow or invalid_time_zone_displacement_value then return false;end;
 return v is not null;
end$$;
create function f2_eval_private.des_list_closed_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare l jsonb;e jsonb;closure jsonb;cid text;
begin
 for l in select x from jsonb_array_elements(coalesce(new.payload->'lists','[]'::jsonb)) x where not exists(select 1 from jsonb_array_elements(coalesce(old.payload->'lists','[]'::jsonb)) prior where prior=x) loop
  if not f2_eval_private.des_list_closed_valid(l) then raise exception 'DES_LIST_NOT_CLOSED' using errcode='23514';end if;
 end loop;
 for e in select x from jsonb_array_elements(coalesce(new.payload->'issuedTickets','[]'::jsonb)) x where not exists(select 1 from jsonb_array_elements(coalesce(old.payload->'issuedTickets','[]'::jsonb)) prior where prior=x) loop
  select x into l from jsonb_array_elements(coalesce(old.payload->'lists','[]'::jsonb)) x where x->>'code'=e->>'listCode';
  if l is null or not f2_eval_private.des_list_closed_valid(l) or l->'captureIds' is distinct from e->'captureIds' then raise exception 'DES_LIST_NOT_CLOSED' using errcode='23514';end if;
 end loop;
 -- At a new departure, even previously issued tickets must refer to closed lists.
 for e in select x from jsonb_array_elements(coalesce(new.payload->'exitAuthorizations','[]'::jsonb)) x where not exists(select 1 from jsonb_array_elements(coalesce(old.payload->'exitAuthorizations','[]'::jsonb)) prior where prior=x) loop
  select x into closure from jsonb_array_elements(coalesce(new.payload->'loadClosures','[]'::jsonb)) x where x->>'code'=e->>'closureCode' and x->>'trailer'=e->>'trailer';
  if closure is null or jsonb_typeof(closure->'captureIds') is distinct from 'array' then raise exception 'DES_EXIT_TICKET_NOT_CLOSED' using errcode='23514';end if;
  for cid in select jsonb_array_elements_text(closure->'captureIds') loop
   if not exists(select 1 from f2_eval_private.des_ticket_captures tc join lateral jsonb_array_elements(coalesce(new.payload->'issuedTickets','[]'::jsonb)) t on t->>'ticketId'=tc.ticket_id::text join lateral jsonb_array_elements(coalesce(new.payload->'lists','[]'::jsonb)) list on list->>'code'=t->>'listCode' where tc.owner=new.actor and tc.day=new.day and tc.capture_id=cid and t->>'trailer'=e->>'trailer' and t->'captureIds' ? cid and list->'captureIds'=t->'captureIds' and f2_eval_private.des_list_closed_valid(list)) then raise exception 'DES_EXIT_TICKET_NOT_CLOSED' using errcode='23514';end if;
  end loop;
 end loop;
 return new;
end$$;
revoke all on function f2_eval_private.des_list_closed_valid(jsonb),f2_eval_private.des_list_closed_guard() from public,anon,authenticated,service_role;
grant execute on function f2_eval_private.des_list_closed_guard() to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create trigger f2_eval_c_des_list_closed before update on f2_eval_private.session_current for each row execute function f2_eval_private.des_list_closed_guard();
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
