-- Reversa de 20261229100000. Se niega si ya hay pesadas manuales o sin jaba: sin estas reglas
-- esas jornadas no se podrian volver a guardar. No borra registros.
begin;
do $$begin
 if exists(select 1 from f2_eval_private.session_current s cross join lateral jsonb_array_elements(coalesce(s.payload->'captures','[]'::jsonb)) c
   where c->>'source'='manual' or (c->>'crates')::numeric=0) then raise exception 'EVAL_MANUAL_DATA_PRESENT'; end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;

drop trigger f2_eval_capture_trace on f2_eval_private.session_current;
drop function f2_eval_private.capture_trace_trigger();

create or replace function f2_eval_private.capture_source_allowed(c jsonb,p_old jsonb,p_actor uuid,p_day date) returns boolean
language plpgsql set search_path='' as $$
declare e jsonb:=c->'physical';
begin
 if c->>'source'='simulator' then return not (c ? 'physical'); end if;
 if c->>'source' is distinct from 'hardware' or jsonb_typeof(e) is distinct from 'object' then return false; end if;
 if e->>'stability' is distinct from 'not_verified' or e->'operatorConfirmed' is distinct from 'true'::jsonb
    or jsonb_typeof(e->'readingAt') is distinct from 'string' or jsonb_typeof(e->'samples') is distinct from 'number'
    or jsonb_typeof(e->'spreadKg') is distinct from 'number' or jsonb_typeof(c->'gross') is distinct from 'number'
    or coalesce(c->>'scaleId','') not in ('BAL-01','BAL-02','BAL-03') then return false; end if;
 if (e->>'samples')::numeric<6 or (e->>'spreadKg')::numeric<0 or (e->>'spreadKg')::numeric>0.2000001
    or (c->>'gross')::numeric<=0 or (c->>'gross')::numeric>500 then return false; end if;
 -- Una captura fisica ya persistida se conserva aunque la habilitacion termine.
 if exists(select 1 from jsonb_array_elements(coalesce(p_old->'captures','[]'::jsonb)) x where x=c) then return true; end if;
 return exists(select 1 from f2_eval_private.hardware_scope s where s.actor=p_actor and s.day=p_day
   and s.revoked_at is null and s.expires_at>clock_timestamp());
end $$;

create or replace function f2_eval_private.capture_net_trigger() returns trigger
language plpgsql set search_path='' as $$
declare old_payload jsonb; c jsonb;
begin
 select s.payload into old_payload from f2_eval_private.session_current s where s.actor=new.actor and s.day=new.day;
 for c in
  select x from jsonb_array_elements(coalesce(new.payload->'captures','[]'::jsonb)) x
   where not exists(select 1 from jsonb_array_elements(coalesce(old_payload->'captures','[]'::jsonb)) prev where prev=x)
 loop
  if jsonb_typeof(c->'crates') is distinct from 'number' or jsonb_typeof(c->'tarePerCrate') is distinct from 'number'
     or jsonb_typeof(c->'gross') is distinct from 'number' or jsonb_typeof(c->'net') is distinct from 'number' then
   raise exception 'EVAL_NET' using errcode='23514'; end if;
  if (c->>'crates')::numeric<1 or (c->>'crates')::numeric<>trunc((c->>'crates')::numeric) or (c->>'tarePerCrate')::numeric<0 or (c->>'net')::numeric<=0
     or abs((c->>'gross')::numeric-(c->>'crates')::numeric*(c->>'tarePerCrate')::numeric-(c->>'net')::numeric)>0.01 then
   raise exception 'EVAL_NET' using errcode='23514'; end if;
 end loop;
 return new;
end$$;

do $patch$
declare d text; n text;
begin
 d:=pg_get_functiondef('public.f2_eval_session_save(date,bigint,uuid,jsonb)'::regprocedure);
 n:=replace(d,'or (c->>''crates'')::numeric<(case when c->>''crate''=''SE'' then 0 else 1 end) or trunc((c->>''crates'')::numeric)','or (c->>''crates'')::numeric<1 or trunc((c->>''crates'')::numeric)');
 if n=d then raise exception 'EVAL_PATCH_NOT_APPLIED'; end if;
 execute n;
end $patch$;

reset role;
revoke create on schema public from f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
notify pgrst, 'reload schema';
commit;
