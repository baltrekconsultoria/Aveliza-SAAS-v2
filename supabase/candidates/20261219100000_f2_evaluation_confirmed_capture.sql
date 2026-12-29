-- AVZ-PES-02: captures require an already persisted truck confirmation.
-- Additive evaluation guard. Requires 20261216250000 and 20261218100000.
-- Existing historical captures are retained; no grants, productive movements or remote changes.
begin;
do $$begin
 if to_regprocedure('f2_eval_private.confirmed_trucks(jsonb)') is null
  or not exists(select 1 from pg_catalog.pg_trigger where tgrelid='f2_eval_private.session_current'::regclass and tgname='f2_eval_z_truck_confirmation' and not tgisinternal and tgenabled in ('O','A')) then
  raise exception 'F2_CAPTURE_PREREQUISITE';
 end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create function f2_eval_private.confirmed_capture_guard() returns trigger
language plpgsql set search_path='' as $$
declare prior jsonb; c jsonb; old_plan jsonb; new_plan jsonb; me uuid; site uuid;
begin
 -- UPSERT fires the INSERT trigger before the UPDATE trigger; read the locked persisted row.
 select payload into prior from f2_eval_private.session_current where actor=new.actor and day=new.day;
 prior:=coalesce(prior,'{}'::jsonb);
 for c in select n from jsonb_array_elements(coalesce(new.payload->'captures','[]'::jsonb)) n
  where not exists(select 1 from jsonb_array_elements(coalesce(prior->'captures','[]'::jsonb)) o where o=n)
 loop
  -- The same authenticated actor and shared-session owner are revalidated inside the save transaction.
  me:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
  -- Lock existing authorization rows before rechecking; ordinary revocations then serialize.
  perform 1 from f2_eval_private.day_members m where m.actor=me and m.day=new.day for share;
  perform 1 from f2_eval_private.supervisor_scope s where s.actor=me and s.day=new.day for share;
  site:=public.f2_eval_actor_site(new.actor);
  if f2_eval_private.require_scope(new.day) is distinct from new.actor
     or not f2_eval_private.confirm_allowed(me,new.day)
     or site is null or public.f2_eval_actor_site(me) is distinct from site then
   raise exception 'EVAL_CAPTURE_DENIED' using errcode='23514';
  end if;
  select p into old_plan from jsonb_array_elements(coalesce(prior->'plans','[]'::jsonb)) p where p->>'id'=c->>'assignmentId';
  select p into new_plan from jsonb_array_elements(coalesce(new.payload->'plans','[]'::jsonb)) p where p->>'id'=c->>'assignmentId';
  if old_plan is null or new_plan is distinct from old_plan
     or coalesce(old_plan->>'trailer','')=''
     or c->>'trailer' is distinct from old_plan->>'trailer'
     or c->>'orderId' is distinct from old_plan->>'orderId'
     or c->>'lineId' is distinct from old_plan->>'lineId'
     or not exists(select 1 from f2_eval_private.confirmed_trucks(prior) t where t=old_plan->>'trailer')
     or not exists(select 1 from f2_eval_private.confirmed_trucks(new.payload) t where t=old_plan->>'trailer') then
   raise exception 'EVAL_CAPTURE_NOT_CONFIRMED' using errcode='23514';
  end if;
 end loop;
 return new;
end$$;
revoke all on function f2_eval_private.confirmed_capture_guard() from public,anon,authenticated,service_role;
create trigger f2_eval_y_confirmed_capture before insert or update on f2_eval_private.session_current
 for each row execute function f2_eval_private.confirmed_capture_guard();
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
