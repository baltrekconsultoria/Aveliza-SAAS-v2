-- Evaluacion: jornada compartida entre operadores autorizados y niveles operativos revocables.
-- Requiere 20261216230000. Instala sin miembros: cada sesion sigue siendo individual hasta asignarlos.
-- No amplia accesos comerciales (cada miembro necesita su habilitacion de jornada y sus permisos de pedidos),
-- no crea movimientos ni escribe en T1 o SharePoint. Ejecutar completo en una transaccion.
begin;
-- Autorizacion de lectura de ruta T1 por persona (misma condicion que la lectura NET09). La crea el instalador, que puede
-- leer las concesiones; solo el rol de evaluacion puede ejecutarla. Sin ruta verificable, deniega.
create function public.f2_eval_route_granted(p_actor uuid,p_route text,p_row text) returns boolean
language sql stable security definer set search_path='' as $$
 select (p_route is not null or p_row is not null) and exists(
  select 1 from net09_t1_private.route_grants g join public.routes r on r.id=g.route_id and r.purchase_order_id=g.purchase_order_id
   where g.profile_id=p_actor and g.revoked_at is null and (g.expires_at is null or g.expires_at>clock_timestamp())
     and (p_route is null or g.route_id::text=p_route)
     and (p_row is null or exists(select 1 from public.route_lines l where l.id::text=p_row and l.route_id=g.route_id)))
$$;
revoke all on function public.f2_eval_route_granted(uuid,text,text) from public,anon,authenticated;
grant execute on function public.f2_eval_route_granted(uuid,text,text) to f2_eval_executor;

-- Un saldo sin ruta propia (conteo inicial o transferencia) solo se comparte con quien tiene una ruta de ese proveedor.
create function public.f2_eval_supplier_granted(p_actor uuid,p_supplier text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from net09_t1_private.route_grants g join public.routes r on r.id=g.route_id and r.purchase_order_id=g.purchase_order_id
  where g.profile_id=p_actor and g.revoked_at is null and (g.expires_at is null or g.expires_at>clock_timestamp()) and r.supplier_name_snapshot=p_supplier)
$$;
revoke all on function public.f2_eval_supplier_granted(uuid,text) from public,anon,authenticated;
grant execute on function public.f2_eval_supplier_granted(uuid,text) to f2_eval_executor;

do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;

create table f2_eval_private.day_members(
 day date not null, actor uuid not null, owner uuid not null,
 level text not null check(level in ('operador','supervisor','superior')),
 expires_at timestamptz not null, revoked_at timestamptz,
 primary key(day,actor)
);
alter table f2_eval_private.day_members enable row level security;
revoke all on f2_eval_private.day_members from public,anon,authenticated;

-- Quien guarda cada revision, aunque la sesion sea compartida.
alter table f2_eval_private.session_history add column saved_by uuid
 default (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;

-- Misma verificacion que antes; devuelve el titular de la jornada compartida. La revision de la sesion y el
-- bloqueo por titular evitan que dos operadores se pisen o dupliquen asignaciones y pesadas.
create or replace function f2_eval_private.require_scope(p_day date) returns uuid
language plpgsql security definer set search_path='' as $$
declare a uuid; sid uuid; token_exp double precision; claims jsonb; scope_row f2_eval_private.actor_scope%rowtype; shared uuid;
begin
 begin claims:=current_setting('request.jwt.claims',true)::jsonb;a:=(claims->>'sub')::uuid;sid:=(claims->>'session_id')::uuid;token_exp:=(claims->>'exp')::double precision; exception when others then raise exception 'EVAL_DENIED' using errcode='42501'; end;
 if session_user<>'authenticator' or current_setting('role',true) is distinct from 'authenticated'
    or claims->>'role' is distinct from 'authenticated' or claims->>'aud' is distinct from 'authenticated'
    or claims->'is_anonymous' is distinct from 'false'::jsonb
    or claims->>'sub' is distinct from a::text
    or a is null or sid is null or token_exp is null or token_exp<=extract(epoch from clock_timestamp()) or p_day is null then
  raise exception 'EVAL_DENIED' using errcode='42501';
 end if;
 if persist07_sales_api.can_read_orders() is distinct from true then raise exception 'EVAL_DENIED' using errcode='42501'; end if;
 select * into scope_row from f2_eval_private.actor_scope where actor=a and day=p_day for share;
 if not found or scope_row.revoked_at is not null or scope_row.expires_at<=clock_timestamp() then raise exception 'EVAL_DENIED' using errcode='42501'; end if;
 select m.owner into shared from f2_eval_private.day_members m where m.actor=a and m.day=p_day and m.revoked_at is null and m.expires_at>clock_timestamp();
 return coalesce(shared,a);
end $$;

-- Compartida: tiene miembros vigentes o alguna revision la guardo otra persona.
create function f2_eval_private.day_is_shared(p_day date) returns boolean
language sql stable set search_path='' as $$
 with me as (select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid id),
 keys as (select id from me union select m.owner from f2_eval_private.day_members m,me where m.actor=me.id and m.day=p_day)
 select exists(select 1 from f2_eval_private.day_members m where m.day=p_day and m.revoked_at is null and (m.actor in (select id from keys) or m.owner in (select id from keys)))
     or exists(select 1 from f2_eval_private.session_history h where h.day=p_day and h.actor in (select id from keys) and h.saved_by is not null and h.saved_by<>h.actor)
$$;

-- Cada persona lee solo lo que sus concesiones permiten: todos los pedidos referidos (tambien los de la grilla) y, en
-- jornada compartida, todas las rutas T1 de origenes, recepciones y ajustes. Lo no verificable deniega la sesion.
create or replace function f2_eval_private.require_order_scopes(p_day date,p_payload jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare order_id text; ref record; me uuid:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
begin
 for order_id in
  select distinct id collate "C" from (
   select x->>'orderId' id from jsonb_array_elements(p_payload->'plans') x
   union all select x->>'orderId' from jsonb_array_elements(p_payload->'captures') x
   union all select x->'before'->>'orderId' from jsonb_array_elements(p_payload->'history') x
   union all select x->'after'->>'orderId' from jsonb_array_elements(p_payload->'history') x
   union all select x->>'orderId' from jsonb_array_elements(coalesce(p_payload->'gridDistribution'->'cells','[]'::jsonb)) x
  ) refs where id is not null order by id collate "C"
 loop
  if public.p07_verified_order_scope_v1(p_day,order_id) is distinct from true then raise exception 'EVAL_DENIED' using errcode='42501'; end if;
 end loop;
 if not f2_eval_private.day_is_shared(p_day) then return; end if;
 for ref in
  select x->>'routeId' route, x->>'rowId' line from jsonb_array_elements(coalesce(p_payload->'origins','[]'::jsonb)) x
  union select x->>'routeId', x->>'rowId' from jsonb_array_elements(coalesce(p_payload->'receptions','[]'::jsonb)) x
  union select x->>'routeId', null from jsonb_array_elements(coalesce(p_payload->'receptionClosures','[]'::jsonb)) x
  union select null, x->>'rowId' from jsonb_array_elements(coalesce(p_payload->'loadAdjustments','[]'::jsonb)) x
 loop
  if public.f2_eval_route_granted(me,ref.route,ref.line) is distinct from true then raise exception 'EVAL_DENIED' using errcode='42501'; end if;
 end loop;
 for ref in
  select x->>'supplier' supplier from jsonb_array_elements(coalesce(p_payload->'stockCounts','[]'::jsonb)) x
  union select x->>'supplier' from jsonb_array_elements(coalesce(p_payload->'transfers','[]'::jsonb)) x
 loop
  if public.f2_eval_supplier_granted(me,ref.supplier) is distinct from true then raise exception 'EVAL_DENIED' using errcode='42501'; end if;
 end loop;
end$$;

-- La pantalla la usa para no reemplazar lo que otra persona guardo.
create function public.f2_eval_day_shared(p_day date) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 perform f2_eval_private.require_scope(p_day);
 return f2_eval_private.day_is_shared(p_day);
end$$;
revoke all on function public.f2_eval_day_shared(date) from public,anon;
grant execute on function public.f2_eval_day_shared(date) to authenticated;

-- Guardar no permite reemplazar ni ocultar contenido que quien guarda no puede leer.
create function f2_eval_private.shared_read_trigger() returns trigger
language plpgsql set search_path='' as $$
declare old_payload jsonb;
begin
 if not f2_eval_private.day_is_shared(new.day) then return new; end if;
 select s.payload into old_payload from f2_eval_private.session_current s where s.actor=new.actor and s.day=new.day;
 if old_payload is not null then perform f2_eval_private.require_order_scopes(new.day,old_payload); end if;
 perform f2_eval_private.require_order_scopes(new.day,new.payload);
 return new;
end$$;
revoke all on function f2_eval_private.day_is_shared(date),f2_eval_private.shared_read_trigger() from public,anon,authenticated;
create trigger f2_eval_a_shared_read before insert or update on f2_eval_private.session_current
 for each row execute function f2_eval_private.shared_read_trigger();

-- El permiso de supervisor es de la persona que guarda, no del titular de la sesion.
create or replace function f2_eval_private.supervisor_allowed(p_actor uuid,p_day date) returns boolean
language sql stable set search_path='' as $$
 with me as (select coalesce((nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid,p_actor) id)
 select exists(select 1 from me,f2_eval_private.supervisor_scope s where s.actor=me.id and s.day=p_day and s.revoked_at is null and s.expires_at>clock_timestamp())
     or exists(select 1 from me,f2_eval_private.day_members m where m.actor=me.id and m.day=p_day and m.level in ('supervisor','superior') and m.revoked_at is null and m.expires_at>clock_timestamp())
$$;

-- Las referencias comerciales son las que verifico quien guarda.
create or replace function f2_eval_private.order_limits_trigger() returns trigger
language plpgsql set search_path='' as $$
declare old_payload jsonb; k record; lim f2_eval_private.order_limits%rowtype; used record;
 me uuid:=coalesce((nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid,new.actor);
begin
 select s.payload into old_payload from f2_eval_private.session_current s where s.actor=new.actor and s.day=new.day;
 old_payload:=coalesce(old_payload,'{}'::jsonb);
 for k in
  select distinct p->>'orderId' o, p->>'lineId' l from jsonb_array_elements(new.payload->'plans') p
   where not exists(select 1 from jsonb_array_elements(coalesce(old_payload->'plans','[]'::jsonb)) prev where prev=p)
 loop
  select * into lim from f2_eval_private.order_limits t where t.actor=me and t.day=new.day and t.order_id=k.o and t.line_id=k.l and t.expires_at>clock_timestamp();
  if not found then raise exception 'EVAL_ORDER_UNVERIFIED' using errcode='23514'; end if;
  select sum((p->>'crates')::numeric) crates, sum(coalesce((p->>'male')::numeric,0)) male, sum(coalesce((p->>'female')::numeric,0)) female
    into used from jsonb_array_elements(new.payload->'plans') p where p->>'orderId'=k.o and p->>'lineId'=k.l;
  if used.crates>lim.crate_limit or (lim.male+lim.female>0 and (used.male>lim.male_crates or used.female>lim.female_crates
      or (lim.general>0 and used.crates-used.male-used.female>lim.general_crates))) then
   raise exception 'EVAL_ORDER_LIMIT' using errcode='23514'; end if;
 end loop;
 for k in
  select distinct c->>'orderId' o, c->>'lineId' l from jsonb_array_elements(coalesce(new.payload->'gridDistribution'->'cells','[]'::jsonb)) c
   where (select jsonb_agg(a order by a::text) from jsonb_array_elements(new.payload->'gridDistribution'->'cells') a where a->>'orderId'=c->>'orderId' and a->>'lineId'=c->>'lineId')
     is distinct from (select jsonb_agg(b order by b::text) from jsonb_array_elements(coalesce(old_payload->'gridDistribution'->'cells','[]'::jsonb)) b where b->>'orderId'=c->>'orderId' and b->>'lineId'=c->>'lineId')
 loop
  select * into lim from f2_eval_private.order_limits t where t.actor=me and t.day=new.day and t.order_id=k.o and t.line_id=k.l and t.expires_at>clock_timestamp();
  if not found then raise exception 'EVAL_ORDER_UNVERIFIED' using errcode='23514'; end if;
  if exists(select 1 from jsonb_array_elements(new.payload->'gridDistribution'->'cells') c where c->>'orderId'=k.o and c->>'lineId'=k.l
      group by c->>'part' having min((c->>'amount')::numeric)<0
       or sum((c->>'amount')::numeric)>case c->>'part' when 'male' then lim.male when 'female' then lim.female when 'quantity' then lim.general else 0 end) then
   raise exception 'EVAL_ORDER_LIMIT' using errcode='23514'; end if;
 end loop;
 return new;
end$$;

reset role;
revoke create on schema public from f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
do $$begin
 if exists(select 1 from pg_auth_members m join pg_roles r on r.oid=m.roleid join pg_roles u on u.oid=m.member
   where r.rolname='f2_eval_executor' and u.rolname=current_user and (m.set_option or m.inherit_option))
  or has_schema_privilege('f2_eval_executor','public','create') then raise exception 'EVAL_INSTALLER_ROLE_OPEN'; end if;
end$$;
commit;
