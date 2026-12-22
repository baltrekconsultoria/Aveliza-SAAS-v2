-- DES-02A.5: authorized module read; no configuration or privileges are granted here.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$begin if to_regclass('f2_eval_private.des_ticket_modules') is null or to_regprocedure('f2_eval_private.capture_site_current(uuid)') is null then raise exception 'DES_MODULE_PREREQUISITE';end if;end$$;
create function public.f2_eval_ticket_modules(p_day date) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare own uuid;me uuid;site uuid;k uuid;
begin
 own:=f2_eval_private.require_scope(p_day);me:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
 perform pg_advisory_xact_lock(hashtextextended(own::text,0));perform f2_eval_private.require_scope(p_day);
 perform 1 from f2_eval_private.day_members where actor=me and day=p_day for share;
 perform 1 from f2_eval_private.supervisor_scope where actor=me and day=p_day for share;
 if not f2_eval_private.confirm_allowed(me,p_day) then raise exception 'DES_MODULE_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));
 for k in select distinct x from unnest(array[me,own]) x where x is not null order by x loop perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||k::text,0));end loop;
 site:=f2_eval_private.capture_site_current(me);
 if site is null or f2_eval_private.capture_site_current(own) is distinct from site then raise exception 'DES_MODULE_DENIED' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('siteId',m.site_id,'siteCode',m.site_code,'moduleCode',m.module_code) order by m.module_code) from f2_eval_private.des_ticket_modules m join public.sites s on s.id=m.site_id and s.is_active and s.code=m.site_code where m.site_id=site and m.active),'[]'::jsonb);
end$$;
revoke all on function public.f2_eval_ticket_modules(date) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_ticket_modules(date) to authenticated;
commit;
