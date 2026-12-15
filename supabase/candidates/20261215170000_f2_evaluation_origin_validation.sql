-- Evaluation-only server validation of manual route origins (payload key "origins").
-- Additive to 20261214210028: a BEFORE trigger on the private snapshot table, so the
-- certified save/load/receipt bodies are untouched and a rejected origin rolls back the
-- whole save (snapshot, history and receipt). Run the complete file in one transaction.
-- It does not prove route supply, destination, receipt, stock or physical weighing.
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;

create function f2_eval_private.validate_origins(p_old jsonb,p_new jsonb) returns void
language plpgsql set search_path='' as $$
declare org jsonb; o jsonb; pl jsonb; c jsonb; old_o jsonb; f text; cnt integer; sc numeric; sm numeric; sf numeric;
begin
 org:=coalesce(p_new->'origins','[]'::jsonb);
 if jsonb_typeof(org)<>'array' or jsonb_array_length(org)>200 then raise exception 'EVAL_INVALID_ORIGIN' using errcode='22023'; end if;
 if (select count(*)<>count(distinct x->>'id') from jsonb_array_elements(org) x) then raise exception 'EVAL_INVALID_ORIGIN' using errcode='22023'; end if;
 for o in select value from jsonb_array_elements(org) loop
  if jsonb_typeof(o)<>'object' or coalesce(o->>'id','')='' or coalesce(o->>'rowId','')='' or coalesce(o->>'routeId','')=''
     or coalesce(o->>'supplier','')='' or coalesce(o->>'product','')='' or coalesce(o->>'assignmentId','')=''
     or jsonb_typeof(o->'crates')<>'number' or (o->>'crates')::numeric<1 or trunc((o->>'crates')::numeric)<>(o->>'crates')::numeric then
   raise exception 'EVAL_INVALID_ORIGIN' using errcode='22023';
  end if;
  foreach f in array array['male','female'] loop
   if coalesce(o->f,'null'::jsonb)<>'null'::jsonb and (jsonb_typeof(o->f)<>'number' or (o->>f)::numeric<0 or trunc((o->>f)::numeric)<>(o->>f)::numeric or (o->>f)::numeric>(o->>'crates')::numeric) then
    raise exception 'EVAL_INVALID_ORIGIN' using errcode='22023';
   end if;
  end loop;
  if o->>'male' is not null and o->>'female' is not null and (o->>'male')::numeric+(o->>'female')::numeric<>(o->>'crates')::numeric then
   raise exception 'EVAL_INVALID_ORIGIN' using errcode='22023';
  end if;
  if not exists(select 1 from jsonb_array_elements(p_new->'plans') x where x->>'id'=o->>'assignmentId') then
   raise exception 'EVAL_ORIGIN_LINK' using errcode='22023';
  end if;
 end loop;
 for pl in select value from jsonb_array_elements(p_new->'plans') loop
  select count(*),coalesce(sum((x->>'crates')::numeric),0),coalesce(sum((x->>'male')::numeric),0),coalesce(sum((x->>'female')::numeric),0)
   into cnt,sc,sm,sf from jsonb_array_elements(org) x where x->>'assignmentId'=pl->>'id';
  if cnt>8 or sc>(pl->>'crates')::numeric
     or (pl->>'male' is not null and sm>(pl->>'male')::numeric)
     or (pl->>'female' is not null and sf>(pl->>'female')::numeric) then
   raise exception 'EVAL_ORIGIN_LIMIT' using errcode='22023';
  end if;
 end loop;
 -- An origin already bound to a persisted capture can be neither changed nor removed.
 if p_old is not null then
  for c in select value from jsonb_array_elements(p_old->'captures') loop
   if c ? 'originId' then
    select x into old_o from jsonb_array_elements(coalesce(p_old->'origins','[]'::jsonb)) x where x->>'id'=c->>'originId';
    if old_o is distinct from (select x from jsonb_array_elements(org) x where x->>'id'=c->>'originId') then
     raise exception 'EVAL_ORIGIN_IMMUTABLE' using errcode='23514';
    end if;
   end if;
  end loop;
 end if;
 for c in select value from jsonb_array_elements(p_new->'captures') loop
  if c ? 'originId' then
   if jsonb_typeof(c->'originId')<>'string' then raise exception 'EVAL_ORIGIN_LINK' using errcode='22023'; end if;
   select x into o from jsonb_array_elements(org) x where x->>'id'=c->>'originId';
   if o is null or o->>'assignmentId' is distinct from c->>'assignmentId' then raise exception 'EVAL_ORIGIN_LINK' using errcode='22023'; end if;
   select sum((x->>'crates')::numeric) into sc from jsonb_array_elements(p_new->'captures') x where x->>'originId'=c->>'originId';
   if sc>(o->>'crates')::numeric then raise exception 'EVAL_ORIGIN_LIMIT' using errcode='22023'; end if;
  end if;
 end loop;
end $$;

create function f2_eval_private.origins_trigger() returns trigger
language plpgsql set search_path='' as $$
declare previous jsonb;
begin
 -- An upsert fires the INSERT trigger first, so read the stored revision explicitly.
 select payload into previous from f2_eval_private.session_current where actor=new.actor and day=new.day;
 perform f2_eval_private.validate_origins(previous,new.payload);
 return new;
end $$;
revoke all on function f2_eval_private.validate_origins(jsonb,jsonb),f2_eval_private.origins_trigger() from public,anon,authenticated;
create trigger session_origins before insert or update of payload on f2_eval_private.session_current
 for each row execute function f2_eval_private.origins_trigger();

reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
