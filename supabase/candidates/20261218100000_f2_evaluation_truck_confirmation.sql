-- Evaluacion: confirmacion definitiva por camion T2 protegida en el servidor y saldo en unidades de origen
-- (gallinas, pavos y pollo en unidades con la densidad de la compra). Requiere 20261216250000, 20261217200000
-- y las tablas de sedes. No cambia permisos de usuarios ni datos. No crea movimientos ni escribe en T1 o
-- SharePoint. NO INSTALADO. Ejecutar completo en una transaccion.
begin;

-- Lecturas minimas de maestros y compras para el rol de evaluacion. Las crea el instalador (que ya puede leer las
-- tablas); ningun usuario puede ejecutarlas directamente.
create function public.f2_eval_actor_site(p_actor uuid) returns uuid
language plpgsql stable security definer set search_path='' as $$
declare found_site uuid;
begin
 select u.site_id into found_site from public.site_users u where u.profile_id=p_actor;
 if found then return found_site; end if;
 -- Sin asignacion y con una sola sede activa, esa es la sede; con varias no se supone ninguna.
 if (select count(*) from public.sites where is_active)=1 then select id into found_site from public.sites where is_active; end if;
 return found_site;
end$$;

create function public.f2_eval_vehicle_active(p_vehicle text) returns boolean
language plpgsql stable security definer set search_path='' as $$
begin
 return exists(select 1 from public.fleet_units where id::text=p_vehicle and status='active' and vehicle_type='truck');
end$$;

-- Camiones activos del maestro T1 con su capacidad (cero si no esta informada). Solo id, placa y capacidad.
create function public.f2_eval_vehicle_list() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 return coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'plate',u.plate,'capacity',coalesce(u.capacity_crates,0)) order by u.plate)
   from public.fleet_units u where u.status='active' and u.vehicle_type='truck'),'[]'::jsonb);
end$$;

-- Aves por jaba de pollo de las compras del dia para ese proveedor, por sexo (compras 'Pollo Macho' y 'Pollo Hembra';
-- la presentacion del pedido no interviene y Pollo Brasa es otra categoria). Si falta la compra de un sexo pedido no se
-- devuelve ninguna; varias densidades distintas se devuelven todas.
create function public.f2_eval_purchase_densities(p_day date,p_supplier text,p_male boolean,p_female boolean) returns smallint[]
language plpgsql stable security definer set search_path='' as $$
declare s text:=translate(lower(btrim(regexp_replace(coalesce(p_supplier,''),'\s+',' ','g'))),'áéíóúü','aeiouu'); result smallint[];
begin
 if s='' or not (coalesce(p_male,false) or coalesce(p_female,false)) then return array[]::smallint[]; end if;
 select case when (coalesce(p_male,false) and not coalesce(bool_or(x.sex='pollo macho'),false))
               or (coalesce(p_female,false) and not coalesce(bool_or(x.sex='pollo hembra'),false)) then array[]::smallint[]
        else coalesce(array_agg(distinct x.birds order by x.birds),array[]::smallint[]) end
   into result
   from (select lower(btrim(regexp_replace(i.product_name_snapshot,'\s+',' ','g'))) sex, i.birds_per_crate birds
     from public.purchase_orders o join public.purchase_order_items i on i.purchase_order_id=o.id
    where o.dispatch_date=p_day and o.operational_status<>'cancelled' and i.birds_per_crate between 1 and 15
      and translate(lower(btrim(regexp_replace(o.supplier_name_snapshot,'\s+',' ','g'))),'áéíóúü','aeiouu')=s) x
  where (coalesce(p_male,false) and x.sex='pollo macho') or (coalesce(p_female,false) and x.sex='pollo hembra');
 return result;
end$$;
revoke all on function public.f2_eval_actor_site(uuid),public.f2_eval_vehicle_active(text),public.f2_eval_vehicle_list(),public.f2_eval_purchase_densities(date,text,boolean,boolean) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_actor_site(uuid),public.f2_eval_vehicle_active(text),public.f2_eval_vehicle_list(),public.f2_eval_purchase_densities(date,text,boolean,boolean) to f2_eval_executor;

do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;

-- Divisor con el que se convirtio la linea; nulo si va en jabas o no tiene equivalencia confirmada.
alter table f2_eval_private.order_limits add column divisor smallint check(divisor between 1 and 15);
-- Densidades de compra del pollo, calculadas con el proveedor leido del pedido verificado; nulo en las demas lineas.
alter table f2_eval_private.order_limits add column densities smallint[];

create or replace function public.f2_eval_record_order_limits(p_actor uuid,p_day date,p_orders jsonb,p_lines jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare x jsonb; q integer; m integer; f integer; u text; name text; d integer; g integer; gc integer; mc integer; fc integer; n integer:=0; until timestamptz;
 ds smallint[]; per_bird boolean;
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
  -- El ave 'Roja' o 'Doble' es gallina aunque ningun campo lo diga (misma clasificacion que compras y Power BI).
  d:=case when u !~ '^(UND?S?|UNIDAD(ES)?)$' then null when name like '%pavo%' then 2
          when lower(btrim(coalesce(x->>'birdType','')))='doble' or (name like '%gall%' and name like '%doble%') then 6
          when lower(btrim(coalesce(x->>'birdType','')))='roja' or (name like '%gall%' and name like '%roja%') then 10 end;
  -- Pollo en unidades: densidad de la compra del dia (proveedor y sexo pedido). Sin compra, sin sexo o con varias
  -- densidades no se elige ninguna y la linea no admite jabas. La densidad nunca llega del navegador.
  per_bird:=false; ds:=null;
  if d is null and u ~ '^(UND?S?|UNIDAD(ES)?)$' and name !~ '(gall|pavo)' and lower(btrim(coalesce(x->>'birdType','')))='pollo' then
   ds:=public.f2_eval_purchase_densities(p_day,x->>'supplier',m>0,f>0);
   if cardinality(ds)=1 then d:=ds[1]; per_bird:=true; end if;
  end if;
  g:=case when q>0 and (m+f=0 or (name ~ '(gallina|brasa|pechuga|pata)' and q<>m+f)) then q else 0 end;
  mc:=0; fc:=0; gc:=g;
  if u in ('JABA','JABAS') then mc:=m; fc:=f;
  elsif d=2 or per_bird then
   mc:=ceil(m::numeric/d)::integer; fc:=ceil(f::numeric/d)::integer; gc:=ceil(g::numeric/d)::integer; -- cada sexo redondea por separado
  elsif d is not null then
   if m+f=0 then gc:=ceil(g::numeric/d)::integer; else d:=null; gc:=0; end if; -- gallina con M/H: pendiente
  else
   gc:=0; -- unidad sin equivalencia definida: la linea no admite jabas
  end if;
  insert into f2_eval_private.order_limits(actor,day,order_id,line_id,quantity,male,female,general,general_crates,male_crates,female_crates,crate_limit,expires_at,divisor,densities)
   values(p_actor,p_day,x->>'orderId',x->>'lineId',q,m,f,g,gc,mc,fc,mc+fc+gc,until,d,ds)
   on conflict(actor,day,order_id,line_id) do update set quantity=excluded.quantity,male=excluded.male,female=excluded.female,general=excluded.general,general_crates=excluded.general_crates,
    male_crates=excluded.male_crates,female_crates=excluded.female_crates,crate_limit=excluded.crate_limit,recorded_at=now(),expires_at=excluded.expires_at,divisor=excluded.divisor,densities=excluded.densities;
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
  -- Linea con equivalencia: el saldo se controla en unidades de origen y cada camion ocupa sus jabas completas.
  -- Toda asignacion nueva o modificada declara sus unidades; las guardadas antes sin ellas cuentan como sus jabas
  -- llenas. Omitirlas nunca pasa al control por jabas.
  if lim.divisor is not null then
   if exists(select 1 from jsonb_array_elements(new.payload->'plans') p where p->>'orderId'=k.o and p->>'lineId'=k.l and (
       case when jsonb_typeof(p->'units')='object' then
        exists(select 1 from unnest(array['m','h','s']) part where jsonb_typeof(p->'units'->part) is distinct from 'number'
          or (p->'units'->>part)::numeric<0 or trunc((p->'units'->>part)::numeric)<>(p->'units'->>part)::numeric)
        or (p->>'crates')::numeric is distinct from ceil((p->'units'->>'m')::numeric/lim.divisor)+ceil((p->'units'->>'h')::numeric/lim.divisor)+ceil((p->'units'->>'s')::numeric/lim.divisor)
        or coalesce((p->>'male')::numeric,0)<>ceil((p->'units'->>'m')::numeric/lim.divisor)
        or coalesce((p->>'female')::numeric,0)<>ceil((p->'units'->>'h')::numeric/lim.divisor)
       else not exists(select 1 from jsonb_array_elements(coalesce(old_payload->'plans','[]'::jsonb)) prev where prev=p) end)) then
    raise exception 'EVAL_ORDER_UNITS' using errcode='23514'; end if;
   select sum(q.m) m, sum(q.h) h, sum(q.s) s into used from jsonb_array_elements(new.payload->'plans') p,
     lateral f2_eval_private.plan_units(p,lim.divisor) q where p->>'orderId'=k.o and p->>'lineId'=k.l;
   if (case when lim.male+lim.female>0 then used.m>lim.male or used.h>lim.female or used.s>lim.general
            else used.m+used.h+used.s>lim.general end) then raise exception 'EVAL_ORDER_LIMIT' using errcode='23514'; end if;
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

-- Confirman el operador o el supervisor de la jornada (day_members o supervisor_scope). La habilitacion de acceso
-- (actor_scope) por si sola no basta.
create function f2_eval_private.confirm_allowed(p_actor uuid,p_day date) returns boolean
language sql stable set search_path='' as $$
 select exists(select 1 from f2_eval_private.day_members m where m.actor=p_actor and m.day=p_day and m.revoked_at is null and m.expires_at>clock_timestamp())
     or exists(select 1 from f2_eval_private.supervisor_scope s where s.actor=p_actor and s.day=p_day and s.revoked_at is null and s.expires_at>clock_timestamp())
$$;

-- Mismo camion en dos sesiones: mismo vehiculo del maestro o, como resguardo, la misma referencia.
create function f2_eval_private.same_truck(a jsonb,an text,b jsonb,bn text) returns boolean
language sql immutable set search_path='' as $$
 select an=bn or coalesce(a->'trailerVehicles'->>an=b->'trailerVehicles'->>bn,false)
$$;

-- El camion es compartido: jornada, sede (la del titular de la sesion) y vehiculo del maestro (fleet_units.id) en
-- trailerVehicles; los camiones ficticios o sin vehiculo se identifican por su referencia. Un camion confirmado no
-- cambia (asignaciones, orden de entrega, orden de salida ni vehiculo), ninguna otra sesion de la sede puede
-- confirmarlo ni cargarlo, y lo confirmado en la jornada no puede superar lo pedido. La capacidad solo se alerta en
-- pantalla. El historial ya es inmutable en el guardado.
create function f2_eval_private.truck_confirmation_trigger() returns trigger
language plpgsql set search_path='' as $$
declare old_payload jsonb; truck text; k record; lim f2_eval_private.order_limits%rowtype; used record; v record;
 me uuid:=coalesce((nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid,new.actor);
 site uuid:=public.f2_eval_actor_site(new.actor);
begin
 select s.payload into old_payload from f2_eval_private.session_current s where s.actor=new.actor and s.day=new.day;
 old_payload:=coalesce(old_payload,'{}'::jsonb);
 for truck in select f2_eval_private.confirmed_trucks(old_payload) loop
  if not exists(select 1 from f2_eval_private.confirmed_trucks(new.payload) c where c=truck)
     or (select jsonb_agg(p order by i) from jsonb_array_elements(new.payload->'plans') with ordinality x(p,i) where p->>'trailer'=truck)
        is distinct from (select jsonb_agg(p order by i) from jsonb_array_elements(old_payload->'plans') with ordinality x(p,i) where p->>'trailer'=truck)
     or (new.payload->'trailerVehicles'->>truck) is distinct from (old_payload->'trailerVehicles'->>truck)
     or (select min(i) from jsonb_array_elements_text(new.payload->'trailers') with ordinality x(t,i) where t=truck)
        is distinct from (select min(i) from jsonb_array_elements_text(old_payload->'trailers') with ordinality x(t,i) where t=truck) then
   raise exception 'EVAL_TRUCK_CONFIRMED' using errcode='23514'; end if;
 end loop;
 -- Un vehiculo nuevo o cambiado debe ser un camion activo del maestro y no repetirse en la sesion.
 if new.payload ? 'trailerVehicles' then
  if jsonb_typeof(new.payload->'trailerVehicles')<>'object'
     or (select count(*)<>count(distinct e.value) from jsonb_each_text(new.payload->'trailerVehicles') e) then
   raise exception 'EVAL_VEHICLE_DUPLICATE' using errcode='23514'; end if;
  for v in select e.key,e.value from jsonb_each_text(new.payload->'trailerVehicles') e loop
   if (old_payload->'trailerVehicles'->>v.key) is distinct from v.value and not public.f2_eval_vehicle_active(v.value) then
    raise exception 'EVAL_VEHICLE_UNKNOWN' using errcode='23514'; end if;
  end loop;
 end if;
 -- Quien carga o confirma se atiende de uno en uno por jornada; el siguiente ve lo que guardo el anterior.
 if exists(select 1 from jsonb_array_elements(new.payload->'plans') p where not exists(select 1 from jsonb_array_elements(coalesce(old_payload->'plans','[]'::jsonb)) prev where prev=p))
    or exists(select f2_eval_private.confirmed_trucks(new.payload) except select f2_eval_private.confirmed_trucks(old_payload)) then
  perform pg_advisory_xact_lock(hashtextextended('f2_eval_confirm:'||new.day::text,0));
 else return new; end if;
 -- Nadie carga (asignacion nueva o cambiada) un camion que otro operador ya confirmo; retirar si esta permitido.
 if exists(select 1 from jsonb_array_elements(new.payload->'plans') p
    where not exists(select 1 from jsonb_array_elements(coalesce(old_payload->'plans','[]'::jsonb)) prev where prev=p)
      and exists(select 1 from f2_eval_private.session_current s, lateral f2_eval_private.confirmed_trucks(s.payload) c(t)
        where s.day=new.day and s.actor<>new.actor and public.f2_eval_actor_site(s.actor) is not distinct from site
          and f2_eval_private.same_truck(new.payload,p->>'trailer',s.payload,c.t))) then
  raise exception 'EVAL_TRUCK_TAKEN' using errcode='23514'; end if;
 for truck in select f2_eval_private.confirmed_trucks(new.payload) except select f2_eval_private.confirmed_trucks(old_payload) loop
  -- Operador o supervisor de la jornada, de la misma sede que la sesion.
  if site is null or public.f2_eval_actor_site(me) is distinct from site or not f2_eval_private.confirm_allowed(me,new.day) then
   raise exception 'EVAL_CONFIRM_DENIED' using errcode='23514'; end if;
  if not (new.payload->'trailers') ? truck or not exists(select 1 from jsonb_array_elements(new.payload->'plans') p where p->>'trailer'=truck) then
   raise exception 'EVAL_TRUCK_EMPTY' using errcode='23514'; end if;
  if exists(select 1 from f2_eval_private.session_current s, lateral f2_eval_private.confirmed_trucks(s.payload) c(t)
     where s.day=new.day and s.actor<>new.actor and public.f2_eval_actor_site(s.actor) is not distinct from site
       and f2_eval_private.same_truck(new.payload,truck,s.payload,c.t)) then
   raise exception 'EVAL_TRUCK_TAKEN' using errcode='23514'; end if;
  -- Carga de otra sesion individual en el mismo camion: quedaria fuera de la confirmacion. Los operadores de una
  -- jornada compartida (day_members) trabajan en una sola sesion y su carga se confirma completa.
  if exists(select 1 from f2_eval_private.session_current s, lateral jsonb_array_elements(s.payload->'plans') p
     where s.day=new.day and s.actor<>new.actor and public.f2_eval_actor_site(s.actor) is not distinct from site
       and f2_eval_private.same_truck(new.payload,truck,s.payload,p->>'trailer')) then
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
         sum(u.m) um, sum(u.h) uh, sum(u.s) us
    into used from confirmed, lateral f2_eval_private.plan_units(p,coalesce(lim.divisor,1)) u;
  if (case when lim.divisor is not null and lim.male+lim.female>0 then used.um>lim.male or used.uh>lim.female or used.us>lim.general
          when lim.divisor is not null then used.um+used.uh+used.us>lim.general
          else used.crates>lim.crate_limit or (lim.male+lim.female>0 and (used.male>lim.male_crates or used.female>lim.female_crates
               or (lim.general>0 and used.crates-used.male-used.female>lim.general_crates))) end) then
   raise exception 'EVAL_CONFIRM_BALANCE' using errcode='23514'; end if;
 end loop;
 return new;
end$$;
revoke all on function f2_eval_private.plan_units(jsonb,integer),f2_eval_private.confirmed_trucks(jsonb),f2_eval_private.confirm_allowed(uuid,date),f2_eval_private.same_truck(jsonb,text,jsonb,text),f2_eval_private.truck_confirmation_trigger() from public,anon,authenticated;
create trigger f2_eval_z_truck_confirmation before insert or update on f2_eval_private.session_current
 for each row execute function f2_eval_private.truck_confirmation_trigger();

-- Lo que las otras sesiones de la misma sede tienen en cada camion de la jornada (referencia, vehiculo, jabas y si
-- esta confirmado) y si quien consulta puede confirmar. Misma verificacion de acceso que la lectura de la sesion y la
-- misma sede; no devuelve pedidos, clientes ni operadores.
create function public.f2_eval_truck_status(p_day date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid; me uuid; site uuid;
begin
 a:=f2_eval_private.require_scope(p_day);
 me:=(current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid;
 site:=public.f2_eval_actor_site(a);
 if site is null or public.f2_eval_actor_site(me) is distinct from site then raise exception 'EVAL_DENIED' using errcode='42501'; end if;
 return jsonb_build_object('canConfirm',f2_eval_private.confirm_allowed(me,p_day),'trucks',coalesce((select jsonb_agg(jsonb_build_object('truck',t.truck,'vehicle',t.vehicle,'crates',t.crates,'confirmed',t.confirmed) order by t.truck) from (
   select p->>'trailer' truck, max(s.payload->'trailerVehicles'->>(p->>'trailer')) vehicle, sum((p->>'crates')::numeric) crates,
          bool_or(p->>'trailer' in (select f2_eval_private.confirmed_trucks(s.payload))) confirmed
     from f2_eval_private.session_current s, lateral jsonb_array_elements(s.payload->'plans') p
    where s.day=p_day and s.actor<>a and public.f2_eval_actor_site(s.actor)=site group by 1) t),'[]'::jsonb));
end$$;
-- Aves por jaba de compra de las lineas de pollo de los pedidos pedidos por identificador. El proveedor no lo envia la
-- pantalla: se usa lo calculado al registrar las referencias con el pedido verificado (f2-order-limits), solo para
-- quien las registro, mientras siguen vigentes y conserva la autorizacion del pedido. No devuelve cantidades,
-- proveedor, precios ni compras.
create function public.f2_eval_line_densities(p_day date,p_orders jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid;
begin
 perform f2_eval_private.require_scope(p_day);
 a:=(current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid;
 if jsonb_typeof(p_orders) is distinct from 'array' or jsonb_array_length(p_orders)>800 then raise exception 'EVAL_INVALID_LIMITS' using errcode='22023'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('orderId',t.order_id,'lineId',t.line_id,'densities',to_jsonb(t.densities)))
   from f2_eval_private.order_limits t
  where t.actor=a and t.day=p_day and t.expires_at>clock_timestamp() and t.densities is not null and p_orders ? t.order_id
    and public.p07_verified_order_scope_v1(p_day,t.order_id) is true),'[]'::jsonb);
end$$;
-- Vehiculos disponibles para T2: solo operador o supervisor de la jornada, con sede. No concede lectura del maestro.
create function public.f2_eval_vehicles(p_day date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid; me uuid; site uuid;
begin
 a:=f2_eval_private.require_scope(p_day);
 me:=(current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid;
 site:=public.f2_eval_actor_site(a);
 if site is null or public.f2_eval_actor_site(me) is distinct from site or not f2_eval_private.confirm_allowed(me,p_day) then
  raise exception 'EVAL_DENIED' using errcode='42501'; end if;
 return public.f2_eval_vehicle_list();
end$$;
revoke all on function public.f2_eval_truck_status(date),public.f2_eval_line_densities(date,jsonb),public.f2_eval_vehicles(date) from public,anon,service_role;
grant execute on function public.f2_eval_truck_status(date),public.f2_eval_line_densities(date,jsonb),public.f2_eval_vehicles(date) to authenticated;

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
