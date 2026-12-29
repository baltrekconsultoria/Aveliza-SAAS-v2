-- Transicion a jornadas reales: sin ventana fija de fechas y apertura de jornada por el nivel superior.
-- No concede pedidos ni rutas: eso sigue siendo por persona. Requiere 20261216260000 y redesplegar la funcion
-- p07-verified-order-read sin su ventana fija. Ejecutar completo en una transaccion.
begin;
do $$
declare f regprocedure; body text;
begin
 foreach f in array array['public.p07_verified_order_scope_v1(date,text)'::regprocedure,'public.p07_verified_order_granted_ids_v1(date,text)'::regprocedure] loop
  body:=pg_get_functiondef(f);
  -- La definicion instalada usa mayusculas y saltos de linea: se busca sin distinguirlos.
  if body !~* 'between\s+date\s+''2026-11-01''\s+and\s+date\s+''2026-12-07''' then raise exception 'T2_WINDOW_UNEXPECTED %',f; end if;
  execute regexp_replace(body,'between\s+date\s+''2026-11-01''\s+and\s+date\s+''2026-12-07''','between date ''2026-11-01'' and (statement_timestamp() at time zone ''America/Lima'')::date+7','gi');
 end loop;
end$$;

-- La tabla de concesiones repite la ventana como restriccion: se conserva solo el limite inferior.
do $$
declare c text;
begin
 select conname into c from pg_constraint where conrelid='p07_verified_scope.order_grants'::regclass and contype='c' and pg_get_constraintdef(oid) like '%2026-12-07%';
 if c is null then raise exception 'T2_GRANT_WINDOW_NOT_FOUND'; end if;
 execute format('alter table p07_verified_scope.order_grants drop constraint %I',c);
end$$;
alter table p07_verified_scope.order_grants add constraint order_grants_delivery_date_floor check (delivery_date>=date '2026-11-01');

-- Personas con funcion T2 vigente (la tabla es del esquema t2; el rol de evaluacion no la lee directamente).
create function public.f2_t2_duty_holders() returns table(actor uuid,level text)
language sql stable security definer set search_path='' as $$
 select d.profile_id,case when bool_or(d.duty_code='T2_SUPERIOR') then 'superior' when bool_or(d.duty_code='T2_SUPERVISOR') then 'supervisor' else 'operador' end
   from t2.operational_duties d join public.profiles p on p.id=d.profile_id
  where p.is_active and d.duty_code in ('T2_PESADOR','T2_SUPERVISOR','T2_SUPERIOR') and d.revoked_at is null and (d.valid_until is null or d.valid_until>statement_timestamp())
  group by d.profile_id
$$;
revoke all on function public.f2_t2_duty_holders() from public,anon,authenticated;
grant execute on function public.f2_t2_duty_holders() to f2_eval_executor;

do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;
-- La jornada vence al corte del segundo dia siguiente. El titular de la sesion es quien la abrio primero.
create function public.f2_eval_open_day(p_day date) returns integer
language plpgsql security definer set search_path='' as $$
declare me uuid:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid; key uuid; until timestamptz; n integer;
begin
 if me is null or persist07_sales_api.can_read_verified_orders() is distinct from true or p_day is null or p_day not between (statement_timestamp() at time zone 'America/Lima')::date-1 and (statement_timestamp() at time zone 'America/Lima')::date+7
    or not exists(select 1 from public.f2_t2_duty_holders() h where h.actor=me and h.level='superior') then
  raise exception 'EVAL_DENIED' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext('f2_open_day'||p_day::text));
 select m.owner into key from f2_eval_private.day_members m where m.day=p_day limit 1;
 key:=coalesce(key,me); until:=((p_day+2)::timestamp at time zone 'America/Lima');
 insert into f2_eval_private.actor_scope(actor,day,expires_at) select h.actor,p_day,until from public.f2_t2_duty_holders() h
  on conflict(actor,day) do nothing;
 -- Una revocacion previa no se reactiva al reabrir la jornada.
 insert into f2_eval_private.day_members(day,actor,owner,level,expires_at) select p_day,h.actor,key,h.level,until from public.f2_t2_duty_holders() h
  on conflict(day,actor) do nothing;
 get diagnostics n=row_count;
 return n;
end$$;
revoke all on function public.f2_eval_open_day(date) from public,anon;
grant execute on function public.f2_eval_open_day(date) to authenticated;
reset role;
revoke create on schema public from f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
do $$begin
 if exists(select 1 from pg_auth_members m join pg_roles r on r.oid=m.roleid join pg_roles u on u.oid=m.member
   where r.rolname='f2_eval_executor' and u.rolname=current_user and (m.set_option or m.inherit_option))
  or has_schema_privilege('f2_eval_executor','public','create') then raise exception 'EVAL_INSTALLER_ROLE_OPEN'; end if;
end$$;
notify pgrst, 'reload schema';
commit;
