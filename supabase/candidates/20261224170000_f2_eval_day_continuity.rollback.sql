-- Restaura la apertura sin renovación y el vencimiento anterior de las funciones. Las jornadas renovadas vencen solas (2 días).
begin;set local lock_timeout='5s';set local statement_timeout='30s';
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop trigger f2_eval_0_write_authority on f2_eval_private.session_current;
drop trigger f2_eval_0_write_authority on f2_eval_private.des_action_requests;
drop trigger f2_eval_0_write_authority on f2_eval_private.des_close_requests;
drop trigger f2_eval_0_write_authority on f2_eval_private.des_operational_adjustments;
drop trigger f2_eval_0_write_authority on f2_eval_private.des_excess_sources;
drop trigger f2_eval_0_write_authority on f2_eval_private.des_synthetic_ordinary_sources;
drop trigger f2_eval_0_write_authority on f2_eval_private.fun06_captures;
drop function f2_eval_private.write_authority_guard();
create or replace function public.f2_eval_ensure_day(p_day date) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare me uuid:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
 today date:=(statement_timestamp() at time zone 'America/Lima')::date;site uuid;duty text;until timestamptz;shared uuid;
begin
 if me is null or p_day is null or persist07_sales_api.can_read_verified_orders() is distinct from true then raise exception 'FUN03_OPEN_DENIED' using errcode='42501';end if;
 select h.level into duty from public.f2_t2_duty_holders() h where h.actor=me;
 site:=f2_eval_private.capture_site_current(me);
 if duty is null or site is null then raise exception 'FUN03_OPEN_DENIED' using errcode='42501';end if;
 -- Past and far days are only consulted: nothing is opened or reopened for them.
 if p_day between today and today+7 then
  until:=((p_day+2)::timestamp at time zone 'America/Lima');
  perform pg_advisory_xact_lock(hashtext('f2_open_day'||p_day::text));
  insert into f2_eval_private.actor_scope(actor,day,expires_at) values(me,p_day,until) on conflict(actor,day) do nothing;
  -- Someone who already saved an individual session for that day keeps it.
  if not exists(select 1 from f2_eval_private.day_members m where m.day=p_day and m.actor=me)
     and not exists(select 1 from f2_eval_private.session_current s where s.actor=me and s.day=p_day) then
   select m.owner into shared from f2_eval_private.day_members m
    where m.day=p_day and m.revoked_at is null and m.expires_at>clock_timestamp() and f2_eval_private.capture_site_current(m.actor)=site
    order by m.owner limit 1;
   insert into f2_eval_private.day_members(day,actor,owner,level,expires_at) values(p_day,me,coalesce(shared,me),duty,until) on conflict(day,actor) do nothing;
  end if;
 end if;
 return jsonb_build_object('day',p_day,'open',exists(select 1 from f2_eval_private.actor_scope a where a.actor=me and a.day=p_day and a.revoked_at is null and a.expires_at>clock_timestamp()));
end$$;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
do $$begin
 if has_schema_privilege('f2_eval_executor','public','create') then raise exception 'EVAL_INSTALLER_ROLE_OPEN';end if;
end$$;
update t2.operational_duties set valid_until=timestamptz '2027-01-01 00:00 America/Lima'
 where revoked_at is null and duty_code in ('T2_PESADOR','T2_SUPERVISOR') and valid_until is null;
notify pgrst, 'reload schema';
commit;
