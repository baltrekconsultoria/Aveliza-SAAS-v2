-- AVZ-PES-02C: candidate only. Install after T2-11 and PES-02; no data changes.
-- Lock order: shared active-site-set, then actor keys sorted. Site membership writers
-- participate automatically. Captures on unrelated actors remain concurrent.
begin;
create function f2_eval_private.capture_site_current(p_actor uuid) returns uuid
language plpgsql volatile security definer set search_path='' as $$
declare result uuid;
begin
 select u.site_id into result from public.site_users u where u.profile_id=p_actor;
 if found then return result; end if;
 if (select count(*) from public.sites where is_active)=1 then
  select id into result from public.sites where is_active;
 end if;
 return result;
end$$;
revoke all on function f2_eval_private.capture_site_current(uuid) from public,anon,authenticated,service_role;
grant execute on function f2_eval_private.capture_site_current(uuid) to f2_eval_executor;

do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create function f2_eval_private.capture_site_barrier() returns trigger
language plpgsql security definer set search_path='' as $$
declare prior jsonb; me uuid; k uuid; owner_site uuid;
begin
 select payload into prior from f2_eval_private.session_current where actor=new.actor and day=new.day;
 if not exists(select 1 from jsonb_array_elements(coalesce(new.payload->'captures','[]'::jsonb)) c
  where not exists(select 1 from jsonb_array_elements(coalesce(prior->'captures','[]'::jsonb)) o where o=c)) then return new; end if;
 me:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
 if me is null then raise exception 'EVAL_CAPTURE_DENIED' using errcode='23514'; end if;
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));
 for k in select distinct x from unnest(array[me,new.actor]) x order by x loop
  perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||k::text,0));
 end loop;
 -- VOLATILE lookup is a separate post-lock query: the old T2 helper is STABLE.
 owner_site:=f2_eval_private.capture_site_current(new.actor);
 if owner_site is null or f2_eval_private.capture_site_current(me) is distinct from owner_site then
  raise exception 'EVAL_CAPTURE_DENIED' using errcode='23514';
 end if;
 return new;
end$$;
create function f2_eval_private.site_user_writer_barrier() returns trigger
language plpgsql security definer set search_path='' as $$
declare k uuid;
begin
 if tg_op='UPDATE' and old.profile_id is not distinct from new.profile_id and old.site_id is not distinct from new.site_id then return new; end if;
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));
 for k in select distinct x from unnest(array[case when tg_op<>'INSERT' then old.profile_id end,case when tg_op<>'DELETE' then new.profile_id end]) x where x is not null order by x loop
  perform pg_advisory_xact_lock(hashtextextended('f2:site:actor:'||k::text,0));
 end loop;
 if tg_op='DELETE' then return old; end if; return new;
end$$;
create function f2_eval_private.site_set_writer_barrier() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.id is not distinct from new.id and old.is_active is not distinct from new.is_active then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended('f2:site:active-set',0));
 if tg_op='DELETE' then return old; end if; return new;
end$$;
revoke all on function f2_eval_private.capture_site_barrier(),f2_eval_private.site_user_writer_barrier(),f2_eval_private.site_set_writer_barrier() from public,anon,authenticated,service_role;
create trigger f2_eval_x_site_capture before insert or update on f2_eval_private.session_current for each row execute function f2_eval_private.capture_site_barrier();
reset role;
create trigger f2_eval_site_user_barrier before insert or update or delete on public.site_users for each row execute function f2_eval_private.site_user_writer_barrier();
create trigger f2_eval_site_set_barrier before insert or update or delete on public.sites for each row execute function f2_eval_private.site_set_writer_barrier();
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
