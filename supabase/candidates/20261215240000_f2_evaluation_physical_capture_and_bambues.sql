-- Evaluacion: (1) destino Bambues de cada origen nuevo verificado en servidor con la lectura NET09 autorizada;
-- (2) capturas fisicas aceptadas solo con habilitacion individual vigente (hardware_scope, vacia al instalar).
-- No crea habilitaciones, movimientos, stock ni escrituras sobre T1. Ejecutar completo en una transaccion.
begin;
grant usage on schema net09_t1_private to f2_eval_executor;
grant aveliza_net09_reader to current_user with inherit true, set false;
grant execute on function net09_t1_private.route_supply(uuid,integer) to f2_eval_executor;
grant aveliza_net09_reader to current_user with inherit false, set false;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;

create table f2_eval_private.hardware_scope(
 actor uuid not null, day date not null, expires_at timestamptz not null, revoked_at timestamptz,
 primary key(actor,day)
);
alter table f2_eval_private.hardware_scope enable row level security;
revoke all on f2_eval_private.hardware_scope from public,anon,authenticated;

create function f2_eval_private.capture_source_allowed(c jsonb,p_old jsonb,p_actor uuid,p_day date) returns boolean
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

create function f2_eval_private.require_bambues_origins(p_old jsonb,p_new jsonb) returns void
language plpgsql set search_path='' as $$
declare o jsonb; supply jsonb; is_new boolean;
begin
 for o in select value from jsonb_array_elements(coalesce(p_new->'origins','[]'::jsonb)) loop
  is_new:=not exists(select 1 from jsonb_array_elements(coalesce(p_old->'origins','[]'::jsonb)) x where x=o);
  -- Un origen ya aceptado se vuelve a consultar solo si recibe una pesada nueva.
  continue when not is_new and not exists(select 1 from jsonb_array_elements(p_new->'captures') c where c->>'originId'=o->>'id'
    and not exists(select 1 from jsonb_array_elements(coalesce(p_old->'captures','[]'::jsonb)) k where k=c));
  if coalesce(o->>'routeId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
   raise exception 'EVAL_ORIGIN_DESTINATION' using errcode='23514';
  end if;
  supply:=net09_t1_private.route_supply((o->>'routeId')::uuid,50);
  if supply->>'destinationId' is distinct from '9f014d6e-6291-42af-881d-5c583944a275'
     or not exists(select 1 from jsonb_array_elements(supply->'lines') l where l->>'routeLineId'=o->>'rowId') then
   raise exception 'EVAL_ORIGIN_DESTINATION' using errcode='23514';
  end if;
  if supply->>'routeStatus' in ('cancelled','annulled') then
   raise exception 'EVAL_ORIGIN_ROUTE_CANCELLED' using errcode='23514';
  end if;
  -- La version solo se exige al vincular: despues el origen con pesadas queda bloqueado.
  if is_new and o->>'routeVersion' is not null and supply->>'routeVersion' is not null and o->>'routeVersion' is distinct from supply->>'routeVersion' then
   raise exception 'EVAL_ORIGIN_ROUTE_VERSION' using errcode='23514';
  end if;
 end loop;
end $$;

create or replace function f2_eval_private.origins_trigger() returns trigger
language plpgsql set search_path='' as $$
declare previous jsonb;
begin
 select payload into previous from f2_eval_private.session_current where actor=new.actor and day=new.day;
 perform f2_eval_private.validate_origins(previous,new.payload);
 perform f2_eval_private.require_bambues_origins(previous,new.payload);
 return new;
end $$;
revoke all on function f2_eval_private.capture_source_allowed(jsonb,jsonb,uuid,date),f2_eval_private.require_bambues_origins(jsonb,jsonb) from public,anon,authenticated;

-- Unico cambio en el guardado certificado: la condicion sobre el origen de la captura.
do $patch$
declare d text; n text;
begin
 d:=pg_get_functiondef('public.f2_eval_session_save(date,bigint,uuid,jsonb)'::regprocedure);
 n:=replace(d,'c->>''source'' is distinct from ''simulator''','not f2_eval_private.capture_source_allowed(c,old_row.payload,a,p_day)');
 if n=d then raise exception 'EVAL_PATCH_NOT_APPLIED'; end if;
 execute n;
end $patch$;

reset role;
revoke create on schema public from f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
