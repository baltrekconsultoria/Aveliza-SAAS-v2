-- Evaluacion: confirmacion definitiva por camion T2 protegida en el servidor y saldo en unidades de origen
-- (gallinas y pavos). Requiere 20261216250000 y 20261217200000. No cambia permisos de usuarios ni datos.
-- No crea movimientos ni escribe en T1 o SharePoint. NO INSTALADO. Ejecutar completo en una transaccion.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;

-- Divisor con el que se convirtio la linea; nulo si va en jabas o no tiene equivalencia confirmada.
alter table f2_eval_private.order_limits add column divisor smallint check(divisor in (2,6,10));

create or replace function public.f2_eval_record_order_limits(p_actor uuid,p_day date,p_orders jsonb,p_lines jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare x jsonb; q integer; m integer; f integer; u text; name text; d integer; g integer; gc integer; mc integer; fc integer; n integer:=0; until timestamptz;
begin
 if p_actor is null or p_day is null or jsonb_typeof(p_lines) is distinct from 'array' or jsonb_typeof(p_orders) is distinct from 'array' or jsonb_array_length(p_orders)>40 or jsonb_array_length(p_lines)>800 then
  raise exception 'EVAL_INVALID_LIMITS' using errcode='22023'; end if;
 select least(clock_timestamp()+interval '10 minutes',s.expires_at) into until from f2_eval_private.actor_scope s where s.actor=p_actor and s.day=p_day and s.revoked_at is null and s.expires_at>clock_timestamp();
 if until is null then raise exception 'EVAL_DENIED' using errcode='42501'; end if;
 delete from f2_eval_private.order_limits t where t.actor=p_actor and t.day=p_day and t.order_id in (select jsonb_array_elements_text(p_orders));
 for x in select value from jsonb_array_elements(p_lines) loop
  if not p_orders ? coalesce(x->>'orderId','') or coalesce(x->>'orderId','')='' or coalesce(x->>'lineId','')=''
     or exists(select 1 from unnest(array['quantity','male','female']) k where coalesce(jsonb_typeof(x->k),'null') not in ('null','number')
       or (jsonb_typeof(x->k)='number' and ((x->>k)::numeric<0 or (x->>k)::numeric>1000000 or trunc((x->>k)::numeric)<>(x->>k)::numeric))) then
   continue; -- un valor invalido no acredita la linea
  end if;
  q:=coalesce((x->>'quantity')::numeric,0); m:=coalesce((x->>'male')::numeric,0); f:=coalesce((x->>'female')::numeric,0);
  u:=upper(trim(coalesce(x->>'unit','')));
  -- El proveedor tambien identifica Gallina y Pavo (lo envia f2-order-limits).
  -- Los pedidos en KG salen del stock de brasa: quedan sin equivalencia y no admiten jabas.
  name:=lower(coalesce(x->>'product','')||' '||coalesce(x->>'birdType','')||' '||coalesce(x->>'supplier',''));
  d:=case when u !~ '^(UND?S?|UNIDAD(ES)?)$' then null when name like '%pavo%' then 2
          when name like '%gall%' and name like '%doble%' then 6 when name like '%gall%' and name like '%roja%' then 10 end;
  g:=case when q>0 and (m+f=0 or (name ~ '(gallina|brasa|pechuga|pata)' and q<>m+f)) then q else 0 end;
  mc:=0; fc:=0; gc:=g;
  if u in ('JABA','JABAS') then mc:=m; fc:=f;
  elsif d=2 then
   mc:=ceil(m::numeric/2)::integer; fc:=ceil(f::numeric/2)::integer; gc:=ceil(g::numeric/2)::integer; -- cada sexo redondea por separado
  elsif d is not null then
   if m+f=0 then gc:=ceil(g::numeric/d)::integer; else d:=null; gc:=0; end if; -- gallina con M/H: pendiente
  else
   gc:=0; -- unidad sin equivalencia definida: la linea no admite jabas
  end if;
  insert into f2_eval_private.order_limits(actor,day,order_id,line_id,quantity,male,female,general,general_crates,male_crates,female_crates,crate_limit,expires_at,divisor)
   values(p_actor,p_day,x->>'orderId',x->>'lineId',q,m,f,g,gc,mc,fc,mc+fc+gc,until,d)
   on conflict(actor,day,order_id,line_id) do update set quantity=excluded.quantity,male=excluded.male,female=excluded.female,general=excluded.general,general_crates=excluded.general_crates,
    male_crates=excluded.male_crates,female_crates=excluded.female_crates,crate_limit=excluded.crate_limit,recorded_at=now(),expires_at=excluded.expires_at,divisor=excluded.divisor;
  n:=n+1;
 end loop;
 return n;
end$$;

-- Unidades de origen de un plan; sin ese detalle se leen desde sus jabas.
create function f2_eval_private.plan_units(p jsonb,d integer,out m numeric,out h numeric,out s numeric)
language sql immutable set search_path='' as $$
 select coalesce((p->'units'->>'m')::numeric,coalesce((p->>'male')::numeric,0)*d),
        coalesce((p->'units'->>'h')::numeric,coalesce((p->>'female')::numeric,0)*d),
        coalesce((p->'units'->>'s')::numeric,((p->>'crates')::numeric-coalesce((p->>'male')::numeric,0)-coalesce((p->>'female')::numeric,0))*d)
$$;

create or replace function f2_eval_private.order_limits_trigger() returns trigger
language plpgsql set search_path='' as $$
declare old_payload jsonb; k record; mh numeric; lim f2_eval_private.order_limits%rowtype; used record;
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
  -- Gallinas y pavos con detalle en unidades: el saldo se controla en unidades y cada camion ocupa sus jabas completas.
  if lim.divisor is not null and not exists(select 1 from jsonb_array_elements(new.payload->'plans') p
      where p->>'orderId'=k.o and p->>'lineId'=k.l and jsonb_typeof(p->'units') is distinct from 'object') then
   if exists(select 1 from jsonb_array_elements(new.payload->'plans') p where p->>'orderId'=k.o and p->>'lineId'=k.l and (
       exists(select 1 from unnest(array['m','h','s']) part where jsonb_typeof(p->'units'->part) is distinct from 'number'
         or (p->'units'->>part)::numeric<0 or trunc((p->'units'->>part)::numeric)<>(p->'units'->>part)::numeric)
       or (p->>'crates')::numeric is distinct from ceil((p->'units'->>'m')::numeric/lim.divisor)+ceil((p->'units'->>'h')::numeric/lim.divisor)+ceil((p->'units'->>'s')::numeric/lim.divisor)
       or coalesce((p->>'male')::numeric,0)<>ceil((p->'units'->>'m')::numeric/lim.divisor)
       or coalesce((p->>'female')::numeric,0)<>ceil((p->'units'->>'h')::numeric/lim.divisor))) then
    raise exception 'EVAL_ORDER_UNITS' using errcode='23514'; end if;
   select sum((p->'units'->>'m')::numeric) m, sum((p->'units'->>'h')::numeric) h, sum((p->'units'->>'s')::numeric) s
     into used from jsonb_array_elements(new.payload->'plans') p where p->>'orderId'=k.o and p->>'lineId'=k.l;
   if used.m>lim.male or used.h>lim.female or used.s>lim.general then raise exception 'EVAL_ORDER_LIMIT' using errcode='23514'; end if;
   continue;
  end if;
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
       or (c->>'part' is distinct from 'male' and c->>'part' is distinct from 'female'
           and sum((c->>'amount')::numeric)>case c->>'part' when 'quantity' then lim.general else 0 end))
     then
   raise exception 'EVAL_ORDER_LIMIT' using errcode='23514'; end if;
  select coalesce(sum((c->>'amount')::numeric),0) into mh from jsonb_array_elements(new.payload->'gridDistribution'->'cells') c
   where c->>'orderId'=k.o and c->>'lineId'=k.l and c->>'part' in ('male','female');
  if mh<>lim.male+lim.female and not exists(
    select 1 from jsonb_array_elements(case when jsonb_typeof(new.payload->'gridDistribution'->'confirmed')='array' then new.payload->'gridDistribution'->'confirmed' else '[]'::jsonb end) a
     where a->>'orderId'=k.o and a->>'lineId'=k.l and jsonb_typeof(a->'original')='number' and jsonb_typeof(a->'modified')='number' and jsonb_typeof(a->'difference')='number'
       and (a->>'original')::numeric=lim.male+lim.female and (a->>'modified')::numeric=mh and (a->>'difference')::numeric=mh-lim.male-lim.female
       and jsonb_typeof(a->'by')='string' and btrim(a->>'by')<>'' and jsonb_typeof(a->'at')='string' and btrim(a->>'at')<>'') then
   raise exception 'EVAL_ORDER_UNCONFIRMED' using errcode='23514'; end if;
 end loop;
 return new;
end$$;

create function f2_eval_private.confirmed_trucks(p jsonb) returns setof text
language sql immutable set search_path='' as $$
 select distinct h->>'reason' from jsonb_array_elements(coalesce(p->'history','[]'::jsonb)) h
  where h->>'action'='Confirmación de camión' and coalesce(h->>'reason','')<>''
$$;

-- El camion es compartido: se identifica por jornada y nombre entre las sesiones de todos los operadores (hoy opera
-- una sola sede; con una segunda sede la clave debe incluirla). Un camion confirmado no cambia (asignaciones, orden de
-- entrega ni orden de salida), ningun otro operador puede confirmarlo ni cargarlo, y lo confirmado en la jornada no
-- puede superar lo pedido. La capacidad solo se alerta en pantalla. El historial ya es inmutable en el guardado.
create function f2_eval_private.truck_confirmation_trigger() returns trigger
language plpgsql set search_path='' as $$
declare old_payload jsonb; truck text; k record; lim f2_eval_private.order_limits%rowtype; used record;
 me uuid:=coalesce((nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid,new.actor);
begin
 select s.payload into old_payload from f2_eval_private.session_current s where s.actor=new.actor and s.day=new.day;
 old_payload:=coalesce(old_payload,'{}'::jsonb);
 for truck in select f2_eval_private.confirmed_trucks(old_payload) loop
  if not exists(select 1 from f2_eval_private.confirmed_trucks(new.payload) c where c=truck)
     or (select jsonb_agg(p order by i) from jsonb_array_elements(new.payload->'plans') with ordinality x(p,i) where p->>'trailer'=truck)
        is distinct from (select jsonb_agg(p order by i) from jsonb_array_elements(old_payload->'plans') with ordinality x(p,i) where p->>'trailer'=truck)
     or (select min(i) from jsonb_array_elements_text(new.payload->'trailers') with ordinality x(t,i) where t=truck)
        is distinct from (select min(i) from jsonb_array_elements_text(old_payload->'trailers') with ordinality x(t,i) where t=truck) then
   raise exception 'EVAL_TRUCK_CONFIRMED' using errcode='23514'; end if;
 end loop;
 -- Quien carga o confirma se atiende de uno en uno por jornada; el siguiente ve lo que guardo el anterior.
 if exists(select 1 from jsonb_array_elements(new.payload->'plans') p where not exists(select 1 from jsonb_array_elements(coalesce(old_payload->'plans','[]'::jsonb)) prev where prev=p))
    or exists(select f2_eval_private.confirmed_trucks(new.payload) except select f2_eval_private.confirmed_trucks(old_payload)) then
  perform pg_advisory_xact_lock(hashtextextended('f2_eval_confirm:'||new.day::text,0));
 else return new; end if;
 -- Nadie carga (asignacion nueva o cambiada) un camion que otro operador ya confirmo; retirar si esta permitido.
 if exists(select 1 from jsonb_array_elements(new.payload->'plans') p
    where not exists(select 1 from jsonb_array_elements(coalesce(old_payload->'plans','[]'::jsonb)) prev where prev=p)
      and exists(select 1 from f2_eval_private.session_current s, lateral f2_eval_private.confirmed_trucks(s.payload) c(t)
        where s.day=new.day and s.actor<>new.actor and c.t=p->>'trailer')) then
  raise exception 'EVAL_TRUCK_TAKEN' using errcode='23514'; end if;
 for truck in select f2_eval_private.confirmed_trucks(new.payload) except select f2_eval_private.confirmed_trucks(old_payload) loop
  if not (new.payload->'trailers') ? truck or not exists(select 1 from jsonb_array_elements(new.payload->'plans') p where p->>'trailer'=truck) then
   raise exception 'EVAL_TRUCK_EMPTY' using errcode='23514'; end if;
  if exists(select 1 from f2_eval_private.session_current s, lateral f2_eval_private.confirmed_trucks(s.payload) c(t)
     where s.day=new.day and s.actor<>new.actor and c.t=truck) then
   raise exception 'EVAL_TRUCK_TAKEN' using errcode='23514'; end if;
  -- Lo que otro operador tiene en el mismo camion quedaria fuera de la confirmacion: debe retirarse antes.
  if exists(select 1 from f2_eval_private.session_current s, lateral jsonb_array_elements(s.payload->'plans') p
     where s.day=new.day and s.actor<>new.actor and p->>'trailer'=truck) then
   raise exception 'EVAL_TRUCK_SHARED' using errcode='23514'; end if;
 end loop;
 for k in
  select distinct p->>'orderId' o, p->>'lineId' l from jsonb_array_elements(new.payload->'plans') p
   where p->>'trailer' in (select f2_eval_private.confirmed_trucks(new.payload) except select f2_eval_private.confirmed_trucks(old_payload))
 loop
  select * into lim from f2_eval_private.order_limits t where t.actor=me and t.day=new.day and t.order_id=k.o and t.line_id=k.l and t.expires_at>clock_timestamp();
  if not found then raise exception 'EVAL_ORDER_UNVERIFIED' using errcode='23514'; end if;
  with sessions as (
   select new.payload payload
   union all select s.payload from f2_eval_private.session_current s where s.day=new.day and s.actor<>new.actor
  ), confirmed as (
   select p from sessions s, lateral jsonb_array_elements(s.payload->'plans') p
    where p->>'orderId'=k.o and p->>'lineId'=k.l and p->>'trailer' in (select f2_eval_private.confirmed_trucks(s.payload))
  )
  select sum((p->>'crates')::numeric) crates, sum(coalesce((p->>'male')::numeric,0)) male, sum(coalesce((p->>'female')::numeric,0)) female,
         sum(u.m) um, sum(u.h) uh, sum(u.s) us, bool_and(coalesce(jsonb_typeof(p->'units')='object',false)) with_units
    into used from confirmed, lateral f2_eval_private.plan_units(p,coalesce(lim.divisor,1)) u;
  if (case when lim.divisor is not null and used.with_units then used.um>lim.male or used.uh>lim.female or used.us>lim.general
          else used.crates>lim.crate_limit or (lim.male+lim.female>0 and (used.male>lim.male_crates or used.female>lim.female_crates
               or (lim.general>0 and used.crates-used.male-used.female>lim.general_crates))) end) then
   raise exception 'EVAL_CONFIRM_BALANCE' using errcode='23514'; end if;
 end loop;
 return new;
end$$;
revoke all on function f2_eval_private.plan_units(jsonb,integer),f2_eval_private.confirmed_trucks(jsonb),f2_eval_private.truck_confirmation_trigger() from public,anon,authenticated;
create trigger f2_eval_z_truck_confirmation before insert or update on f2_eval_private.session_current
 for each row execute function f2_eval_private.truck_confirmation_trigger();

-- Lo que las sesiones de otros operadores tienen en cada camion de la jornada: nombre, jabas y si esta confirmado.
-- Misma verificacion de acceso que la lectura de la sesion; no devuelve pedidos, clientes ni operadores.
create function public.f2_eval_truck_status(p_day date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid;
begin
 a:=f2_eval_private.require_scope(p_day);
 return coalesce((select jsonb_agg(jsonb_build_object('truck',t.truck,'crates',t.crates,'confirmed',t.confirmed) order by t.truck) from (
   select p->>'trailer' truck, sum((p->>'crates')::numeric) crates, bool_or(p->>'trailer' in (select f2_eval_private.confirmed_trucks(s.payload))) confirmed
     from f2_eval_private.session_current s, lateral jsonb_array_elements(s.payload->'plans') p
    where s.day=p_day and s.actor<>a group by 1) t),'[]'::jsonb);
end$$;
revoke all on function public.f2_eval_truck_status(date) from public,anon;
grant execute on function public.f2_eval_truck_status(date) to authenticated;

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
