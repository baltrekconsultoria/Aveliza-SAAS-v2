-- Funciones operativas T2 (pesador, Supervisor Logistico, nivel superior) sobre el rol existente net09_viewer.
-- Permite leer SOLO pedidos concedidos uno a uno; no abre el listado de ventas (sales_orders_read sigue igual).
-- No asigna funciones ni concede pedidos a nadie. Requiere 20261216250000. Ejecutar completo en una transaccion.
begin;
do $$
declare c text;
begin
 select conname into c from pg_constraint where conrelid='t2.operational_duties'::regclass and contype='c' and pg_get_constraintdef(oid) like '%AUXILIAR%';
 if c is null then raise exception 'T2_DUTY_CONSTRAINT_NOT_FOUND'; end if;
 execute format('alter table t2.operational_duties drop constraint %I',c);
end$$;
alter table t2.operational_duties add constraint operational_duties_duty_code_check
 check (duty_code in ('AUXILIAR','CHOFER','T2_PESADOR','T2_SUPERVISOR','T2_SUPERIOR'));

-- Lectura de pedidos concedidos: quien ya podia, o un operador net09_viewer activo con funcion T2 vigente.
create function persist07_sales_api.can_read_verified_orders() returns boolean
language plpgsql stable security definer set search_path='' as $$
declare claims jsonb; actor uuid; sid uuid;
begin
 if persist07_sales_api.can_read_orders() is true then return true; end if;
 if session_user<>'authenticator' or current_setting('role',true) is distinct from 'authenticated' then return false; end if;
 begin
  claims:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;
  if claims->>'role' is distinct from 'authenticated' or claims->>'aud' is distinct from 'authenticated'
     or claims->'is_anonymous' is distinct from 'false'::jsonb or (claims->>'exp')::numeric<=extract(epoch from statement_timestamp()) then return false; end if;
  actor:=(claims->>'sub')::uuid; sid:=(claims->>'session_id')::uuid;
 exception when others then return false; end;
 if actor is null or sid is null or claims->>'exp' is null then return false; end if;
 return exists(select 1 from auth.sessions s join public.profiles p on p.id=s.user_id
   join t2.operational_duties d on d.profile_id=p.id
  where s.id=sid and s.user_id=actor and (s.not_after is null or s.not_after>statement_timestamp())
    and p.is_active and p.role::text='net09_viewer' and d.duty_code in ('T2_PESADOR','T2_SUPERVISOR','T2_SUPERIOR')
    and d.revoked_at is null and (d.valid_until is null or d.valid_until>statement_timestamp()));
end$$;
revoke all on function persist07_sales_api.can_read_verified_orders() from public,anon,authenticated,service_role;

create or replace function public.p07_verified_order_scope_v1(p_delivery_date date,p_header_id text) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((coalesce(persist07_sales_api.can_read_verified_orders(),false)
  and p_delivery_date between date '2026-11-01' and date '2026-12-07'
  and p_header_id ~ '^[1-9][0-9]{0,9}$'
  and exists(select 1 from p07_verified_scope.order_grants g
    where g.profile_id=auth.uid() and g.header_id=p_header_id and g.delivery_date=p_delivery_date
      and g.revoked_at is null and g.expires_at>statement_timestamp())),false)
$$;

create or replace function public.p07_verified_order_granted_ids_v1(p_delivery_date date,p_after_header_id text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not coalesce(persist07_sales_api.can_read_verified_orders(),false) then raise exception 'P07_SCOPE_FORBIDDEN' using errcode='42501'; end if;
 if p_delivery_date is null or p_delivery_date not between date '2026-11-01' and date '2026-12-07' then raise exception 'P07_SCOPE_INVALID' using errcode='22023'; end if;
 if p_after_header_id is not null and p_after_header_id !~ '^[1-9][0-9]{0,9}$' then raise exception 'P07_SCOPE_INVALID' using errcode='22023'; end if;
 select jsonb_build_object('ids',coalesce(jsonb_agg(header_id order by header_id collate "C") filter (where rn<=100),'[]'::jsonb),'has_more',coalesce(bool_or(rn>100),false),'next_cursor',case when coalesce(bool_or(rn>100),false) then max(header_id collate "C") filter(where rn<=100) else null end) into result
 from (select g.header_id,row_number() over (order by g.header_id collate "C") rn from p07_verified_scope.order_grants g
       where g.profile_id=auth.uid() and g.delivery_date=p_delivery_date and g.revoked_at is null and g.expires_at>statement_timestamp() and (p_after_header_id is null or g.header_id collate "C">p_after_header_id collate "C")
       order by g.header_id collate "C" limit 101) x;
 return result;
end$$;

grant execute on function persist07_sales_api.can_read_verified_orders() to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
do $$
declare body text;
begin
 select pg_get_functiondef('f2_eval_private.require_scope(date)'::regprocedure) into body;
 if position('persist07_sales_api.can_read_orders()' in body)=0 then raise exception 'T2_REQUIRE_SCOPE_UNEXPECTED'; end if;
 execute replace(body,'persist07_sales_api.can_read_orders()','persist07_sales_api.can_read_verified_orders()');
end$$;
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
do $$begin
 if exists(select 1 from pg_auth_members m join pg_roles r on r.oid=m.roleid join pg_roles u on u.oid=m.member
   where r.rolname='f2_eval_executor' and u.rolname=current_user and (m.set_option or m.inherit_option)) then raise exception 'EVAL_INSTALLER_ROLE_OPEN'; end if;
end$$;
notify pgrst, 'reload schema';
commit;
