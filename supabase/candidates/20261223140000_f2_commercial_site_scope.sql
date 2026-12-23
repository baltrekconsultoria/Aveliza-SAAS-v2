-- FUN-03: read-only commercial scope for an active T2 actor, independent from execution-day grants.
-- Does not confer access to orders: the SharePoint reader must enforce these zones on every result.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin
 if to_regprocedure('persist07_sales_api.can_read_verified_orders()') is null or to_regprocedure('f2_eval_private.capture_site_current(uuid)') is null or to_regclass('public.site_commercial_zones') is null then raise exception 'FUN03_SCOPE_PREREQUISITE';end if;
 if not (select relrowsecurity from pg_class where oid='public.site_commercial_zones'::regclass) then raise exception 'FUN03_SCOPE_RLS_REQUIRED';end if;
 if has_table_privilege('f2_eval_executor','public.site_commercial_zones','SELECT') then raise exception 'FUN03_SCOPE_ACL_DRIFT';end if;
end$$;
grant select on public.site_commercial_zones to f2_eval_executor;
create policy f2_fun03_executor_zones on public.site_commercial_zones for select to f2_eval_executor using(site_id=f2_eval_private.capture_site_current((nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid));
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create function public.f2_commercial_site_scope(p_day date) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare me uuid:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;site uuid;zones jsonb;
begin
 if p_day is null or me is null or persist07_sales_api.can_read_verified_orders() is not true then raise exception 'FUN03_SCOPE_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||me::text,0));
 site:=f2_eval_private.capture_site_current(me);
 if site is null then raise exception 'FUN03_SCOPE_DENIED' using errcode='42501';end if;
 select coalesce(jsonb_agg(z.zone_value order by z.zone_value),'[]'::jsonb) into zones from public.site_commercial_zones z where z.site_id=site;
 return jsonb_build_object('day',p_day,'siteId',site,'zones',zones);
end$$;
revoke all on function public.f2_commercial_site_scope(date) from public,anon,authenticated,service_role;
grant execute on function public.f2_commercial_site_scope(date) to authenticated;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
commit;
