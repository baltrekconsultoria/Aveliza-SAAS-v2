-- Apertura y distribucion de pedidos y rutas desde la aplicacion, sin SQL diario. PROPUESTA pendiente de validacion
-- funcional: el nivel superior abre la jornada y habilita; el Supervisor Logistico distribuye lo que tiene;
-- el pesador trabaja solo con lo recibido. No asigna funciones a nadie. Requiere 20261216280000.
begin;
create table p07_verified_scope.assignment_log(id bigint generated always as identity primary key,day date not null,
 actor uuid not null,target uuid not null,kind text not null check(kind in ('order','route')),ref text not null,
 granted boolean not null,at timestamptz not null default clock_timestamp());
alter table p07_verified_scope.assignment_log enable row level security;
revoke all on p07_verified_scope.assignment_log from public,anon,authenticated;

-- Integrantes vigentes de la jornada (la tabla pertenece al rol de evaluacion).
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;
create function public.f2_day_team(p_day date) returns table(actor uuid,level text)
language sql stable security definer set search_path='' as $$
 select m.actor,m.level from f2_eval_private.day_members m where m.day=p_day and m.revoked_at is null and m.expires_at>statement_timestamp()
$$;
revoke all on function public.f2_day_team(date) from public,anon,authenticated;
do $$begin execute format('grant execute on function public.f2_day_team(date) to %I',session_user);end$$;
reset role;
revoke create on schema public from f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;

-- Nivel de quien llama en una jornada abierta, o null.
create function public.f2_day_level(p_day date) returns text
language sql stable security definer set search_path='' as $$
 select t.level from public.f2_day_team(p_day) t where t.actor=auth.uid() and persist07_sales_api.can_read_verified_orders() is true
   and p_day between (statement_timestamp() at time zone 'America/Lima')::date-1 and (statement_timestamp() at time zone 'America/Lima')::date+7
$$;

-- Solo quien ya puede leer todo el listado de ventas puede pedir la lista de pedidos de un dia.
create function public.f2_can_list_day(p_day date) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(public.f2_day_level(p_day)='superior' and persist07_sales_api.can_read_orders(),false)
$$;

create function public.f2_day_assignments(p_day date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); my_level text:=public.f2_day_level(p_day); all_routes boolean;
begin
 if my_level is null or my_level='operador' then raise exception 'ASSIGN_DENIED' using errcode='42501'; end if;
 all_routes:=my_level='superior' and exists(select 1 from public.profiles p where p.id=me and p.role::text='administrator');
 return jsonb_build_object('level',my_level,'canListDay',public.f2_can_list_day(p_day),
  'team',(select coalesce(jsonb_agg(jsonb_build_object('actor',t.actor,'name',p.display_name,'level',t.level,
      'orders',(select count(*) from p07_verified_scope.order_grants g where g.profile_id=t.actor and g.delivery_date=p_day and g.revoked_at is null and g.expires_at>statement_timestamp()),
      'routes',(select count(*) from net09_t1_private.route_grants g join public.routes r on r.id=g.route_id where g.profile_id=t.actor and r.route_date=p_day and g.revoked_at is null and (g.expires_at is null or g.expires_at>statement_timestamp()))
    ) order by p.display_name),'[]'::jsonb)
   from public.f2_day_team(p_day) t join public.profiles p on p.id=t.actor where my_level='superior' or t.level='operador'),
  'orders',(select coalesce(jsonb_agg(g.header_id order by g.header_id),'[]'::jsonb) from p07_verified_scope.order_grants g
    where g.profile_id=me and g.delivery_date=p_day and g.revoked_at is null and g.expires_at>statement_timestamp()),
  'routes',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'code',r.code,'plate',r.fleet_unit_plate_snapshot) order by r.departure_order,r.code),'[]'::jsonb)
    from public.routes r where r.route_date=p_day and r.status::text not in ('cancelled','annulled')
     and (all_routes or exists(select 1 from net09_t1_private.route_grants g where g.profile_id=me and g.route_id=r.id and g.revoked_at is null
       and (g.expires_at is null or g.expires_at>statement_timestamp())))));
end$$;

create function public.f2_assign_day(p_day date,p_target uuid,p_orders text[],p_routes uuid[],p_revoke boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); my_level text:=public.f2_day_level(p_day); target_level text; all_orders boolean; all_routes boolean;
 orders text[]:=coalesce(p_orders,'{}'); routes uuid[]:=coalesce(p_routes,'{}'); until timestamptz:=((p_day+2)::timestamp at time zone 'America/Lima');
begin
 select t.level into target_level from public.f2_day_team(p_day) t where t.actor=p_target;
 if my_level is null or my_level='operador' or target_level is null or (my_level='supervisor' and target_level<>'operador') then
  raise exception 'ASSIGN_DENIED' using errcode='42501'; end if;
 if p_revoke is null or cardinality(orders)>600 or cardinality(routes)>200 or cardinality(orders)+cardinality(routes)=0
    or exists(select 1 from unnest(orders) o where o is null or o !~ '^[1-9][0-9]{0,9}$') then raise exception 'ASSIGN_INVALID' using errcode='22023'; end if;
 all_orders:=my_level='superior' and persist07_sales_api.can_read_orders() is true;
 all_routes:=my_level='superior' and exists(select 1 from public.profiles p where p.id=me and p.role::text='administrator');
 -- Nadie entrega lo que no tiene.
 if not all_orders and exists(select 1 from unnest(orders) o where not exists(select 1 from p07_verified_scope.order_grants g
    where g.profile_id=me and g.header_id=o and g.delivery_date=p_day and g.revoked_at is null and g.expires_at>statement_timestamp())) then
  raise exception 'ASSIGN_NOT_HELD' using errcode='42501'; end if;
 if exists(select 1 from unnest(routes) x where not exists(select 1 from public.routes r where r.id=x and r.route_date=p_day and r.status::text not in ('cancelled','annulled'))
    or (not all_routes and not exists(select 1 from net09_t1_private.route_grants g where g.profile_id=me and g.route_id=x and g.revoked_at is null
      and (g.expires_at is null or g.expires_at>statement_timestamp())))) then
  raise exception 'ASSIGN_NOT_HELD' using errcode='42501'; end if;
 if p_revoke then
  update p07_verified_scope.order_grants set revoked_at=clock_timestamp() where profile_id=p_target and delivery_date=p_day and header_id=any(orders) and revoked_at is null;
  update net09_t1_private.route_grants set revoked_at=clock_timestamp() where profile_id=p_target and route_id=any(routes) and revoked_at is null;
 else
  insert into p07_verified_scope.order_grants as g(profile_id,header_id,delivery_date,expires_at)
   select p_target,o,p_day,until from (select distinct unnest(orders) o) x
   on conflict(profile_id,header_id,delivery_date) do update set expires_at=greatest(g.expires_at,excluded.expires_at),revoked_at=null;
  insert into net09_t1_private.route_grants as g(profile_id,route_id,purchase_order_id,expires_at)
   select p_target,r.id,r.purchase_order_id,until from public.routes r where r.id=any(routes)
   on conflict(profile_id,route_id) do update set purchase_order_id=excluded.purchase_order_id,revoked_at=null,
     expires_at=case when g.expires_at is null and g.revoked_at is null then null else greatest(g.expires_at,excluded.expires_at) end;
 end if;
 insert into p07_verified_scope.assignment_log(day,actor,target,kind,ref,granted)
  select p_day,me,p_target,'order',o,not p_revoke from (select distinct unnest(orders) o) x
  union all select p_day,me,p_target,'route',x::text,not p_revoke from (select distinct unnest(routes) x) y;
 return jsonb_build_object('orders',(select count(distinct o) from unnest(orders) o),'routes',(select count(distinct x) from unnest(routes) x));
end$$;

revoke all on function public.f2_day_level(date),public.f2_can_list_day(date),public.f2_day_assignments(date),public.f2_assign_day(date,uuid,text[],uuid[],boolean) from public,anon;
grant execute on function public.f2_can_list_day(date),public.f2_day_assignments(date),public.f2_assign_day(date,uuid,text[],uuid[],boolean) to authenticated;
revoke all on function public.f2_day_level(date) from authenticated;
do $$begin
 if exists(select 1 from pg_auth_members m join pg_roles r on r.oid=m.roleid join pg_roles u on u.oid=m.member
   where r.rolname='f2_eval_executor' and u.rolname=current_user and (m.set_option or m.inherit_option))
  or has_schema_privilege('f2_eval_executor','public','create') then raise exception 'EVAL_INSTALLER_ROLE_OPEN'; end if;
end$$;
notify pgrst, 'reload schema';
commit;
