-- FUN-03: an operator with a current T2 duty opens today's or a coming day for themselves when they select it.
-- No per-person preparation, no order grants and no self-chosen role: the level comes from the registered duty and the
-- shared session is that of the same operational site. Existing rows are never changed (revocations and expiries stay).
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin
 if to_regprocedure('public.f2_commercial_site_scope(date)') is null or to_regclass('t2.operational_duties') is null
   or to_regclass('f2_eval_private.day_members') is null then raise exception 'FUN03_OPEN_PREREQUISITE';end if;
end$$;
-- The duty reader is the one defined with the operational days (20261216280000). Where that change is not installed
-- only the reader is added: no date window, no order grants and no other role is touched.
do $duties$begin
 if to_regprocedure('public.f2_t2_duty_holders()') is null then
  create function public.f2_t2_duty_holders() returns table(actor uuid,level text)
  language sql stable security definer set search_path='' as $reader$
   select d.profile_id,case when bool_or(d.duty_code='T2_SUPERIOR') then 'superior' when bool_or(d.duty_code='T2_SUPERVISOR') then 'supervisor' else 'operador' end
     from t2.operational_duties d join public.profiles p on p.id=d.profile_id
    where p.is_active and d.duty_code in ('T2_PESADOR','T2_SUPERVISOR','T2_SUPERIOR') and d.revoked_at is null and (d.valid_until is null or d.valid_until>statement_timestamp())
    group by d.profile_id
  $reader$;
  revoke all on function public.f2_t2_duty_holders() from public,anon,authenticated,service_role;
  grant execute on function public.f2_t2_duty_holders() to f2_eval_executor;
  comment on function public.f2_t2_duty_holders() is 'AVZ-FUN-03';
 end if;
end $duties$;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create function public.f2_eval_ensure_day(p_day date) returns jsonb language plpgsql volatile security definer set search_path='' as $$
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
revoke all on function public.f2_eval_ensure_day(date) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_ensure_day(date) to authenticated;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
do $$begin
 if has_schema_privilege('f2_eval_executor','public','create') then raise exception 'EVAL_INSTALLER_ROLE_OPEN';end if;
end$$;
notify pgrst, 'reload schema';
commit;
