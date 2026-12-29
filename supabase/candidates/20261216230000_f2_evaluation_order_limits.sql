-- Evaluacion: limites comerciales por pedido, linea y sexo validados en el servidor contra referencias
-- que solo escribe la funcion f2-order-limits (service_role) tras leer el pedido autorizado.
-- No crea habilitaciones, movimientos ni escrituras sobre T1 o SharePoint. Ejecutar completo en una transaccion.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;

create table f2_eval_private.order_limits(
 actor uuid not null, day date not null, order_id text not null, line_id text not null,
 quantity integer not null check(quantity>=0), male integer not null check(male>=0), female integer not null check(female>=0),
 general integer not null check(general>=0), general_crates integer not null check(general_crates>=0),
 male_crates integer not null check(male_crates>=0), female_crates integer not null check(female_crates>=0),
 crate_limit integer not null check(crate_limit>=0),recorded_at timestamptz not null default now(), expires_at timestamptz not null,
 primary key(actor,day,order_id,line_id)
);
alter table f2_eval_private.order_limits enable row level security;
revoke all on f2_eval_private.order_limits from public,anon,authenticated;

create function public.f2_eval_record_order_limits(p_actor uuid,p_day date,p_orders jsonb,p_lines jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare x jsonb; q integer; m integer; f integer; u text; name text; divisor integer; g integer; gc integer; mc integer; fc integer; n integer:=0; until timestamptz;
begin
 if p_actor is null or p_day is null or jsonb_typeof(p_lines) is distinct from 'array' or jsonb_typeof(p_orders) is distinct from 'array' or jsonb_array_length(p_orders)>40 or jsonb_array_length(p_lines)>800 then
  raise exception 'EVAL_INVALID_LIMITS' using errcode='22023'; end if;
 -- La referencia vale 10 minutos y nunca mas que la habilitacion de la jornada.
 select least(clock_timestamp()+interval '10 minutes',s.expires_at) into until from f2_eval_private.actor_scope s where s.actor=p_actor and s.day=p_day and s.revoked_at is null and s.expires_at>clock_timestamp();
 if until is null then raise exception 'EVAL_DENIED' using errcode='42501'; end if;
 -- Cada lectura sustituye por completo las lineas del pedido: una linea retirada deja de acreditarse.
 delete from f2_eval_private.order_limits t where t.actor=p_actor and t.day=p_day and t.order_id in (select jsonb_array_elements_text(p_orders));
 for x in select value from jsonb_array_elements(p_lines) loop
  if not p_orders ? coalesce(x->>'orderId','') or coalesce(x->>'orderId','')='' or coalesce(x->>'lineId','')=''
     or exists(select 1 from unnest(array['quantity','male','female']) k where coalesce(jsonb_typeof(x->k),'null') not in ('null','number')
       or (jsonb_typeof(x->k)='number' and ((x->>k)::numeric<0 or (x->>k)::numeric>1000000 or trunc((x->>k)::numeric)<>(x->>k)::numeric))) then
   continue; -- un valor invalido no acredita la linea
  end if;
  q:=coalesce((x->>'quantity')::numeric,0); m:=coalesce((x->>'male')::numeric,0); f:=coalesce((x->>'female')::numeric,0);
  u:=upper(trim(coalesce(x->>'unit',''))); name:=lower(coalesce(x->>'product','')||' '||coalesce(x->>'birdType',''));
  divisor:=case when name like '%gall%' and name like '%doble%' then 6 when name like '%gall%' and name like '%roja%' then 10 end;
  -- Cantidad general es independiente de Macho y Hembra y se conserva como llego. Con M/H solo se acredita como demanda
  -- cuando el producto es de gallinas o Brasa y no repite M+H; si su procedencia es ambigua se bloquea solo ese componente.
  g:=case when q>0 and (m+f=0 or (name ~ '(gallina|brasa|pechuga|pata)' and q<>m+f)) then q else 0 end;
  -- M/H solo se asigna en JABAS (UND no se convierte). Gallinas en unidades: equivalencia sobre el total de la linea.
  -- Sin equivalencia, una jaba contiene al menos una unidad. El tope de jabas siempre queda definido.
  mc:=case when u in ('JABA','JABAS') then m else 0 end; fc:=case when u in ('JABA','JABAS') then f else 0 end;
  gc:=case when u ~ '^(UND?S?|UNIDAD(ES)?)$' and divisor is not null then ceil(g::numeric/divisor)::integer else g end;
  insert into f2_eval_private.order_limits(actor,day,order_id,line_id,quantity,male,female,general,general_crates,male_crates,female_crates,crate_limit,expires_at)
   values(p_actor,p_day,x->>'orderId',x->>'lineId',q,m,f,g,gc,mc,fc,mc+fc+gc,until)
   on conflict(actor,day,order_id,line_id) do update set quantity=excluded.quantity,male=excluded.male,female=excluded.female,general=excluded.general,general_crates=excluded.general_crates,
    male_crates=excluded.male_crates,female_crates=excluded.female_crates,crate_limit=excluded.crate_limit,recorded_at=now(),expires_at=excluded.expires_at;
  n:=n+1;
 end loop;
 return n;
end$$;
revoke all on function public.f2_eval_record_order_limits(uuid,date,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.f2_eval_record_order_limits(uuid,date,jsonb,jsonb) to service_role;

-- Pedidos con referencia vigente: la funcion no vuelve a consultarlos en SharePoint.
create function public.f2_eval_fresh_order_limits(p_actor uuid,p_day date) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(distinct order_id),'[]'::jsonb) from f2_eval_private.order_limits
  where actor=p_actor and day=p_day and expires_at>clock_timestamp()+interval '1 minute'
$$;
revoke all on function public.f2_eval_fresh_order_limits(uuid,date) from public,anon,authenticated;
grant execute on function public.f2_eval_fresh_order_limits(uuid,date) to service_role;

-- Solo se exige sobre lo que cambia: las sesiones ya guardadas se conservan sin modificacion.
create function f2_eval_private.order_limits_trigger() returns trigger
language plpgsql set search_path='' as $$
declare old_payload jsonb; k record; lim f2_eval_private.order_limits%rowtype; used record;
begin
 -- El guardado usa insert ... on conflict: tambien en el disparo de insercion hay que mirar la fila vigente.
 select s.payload into old_payload from f2_eval_private.session_current s where s.actor=new.actor and s.day=new.day;
 old_payload:=coalesce(old_payload,'{}'::jsonb);
 for k in
  select distinct p->>'orderId' o, p->>'lineId' l from jsonb_array_elements(new.payload->'plans') p
   where not exists(select 1 from jsonb_array_elements(coalesce(old_payload->'plans','[]'::jsonb)) prev where prev=p)
 loop
  select * into lim from f2_eval_private.order_limits t where t.actor=new.actor and t.day=new.day and t.order_id=k.o and t.line_id=k.l and t.expires_at>clock_timestamp();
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
  select * into lim from f2_eval_private.order_limits t where t.actor=new.actor and t.day=new.day and t.order_id=k.o and t.line_id=k.l and t.expires_at>clock_timestamp();
  if not found then raise exception 'EVAL_ORDER_UNVERIFIED' using errcode='23514'; end if;
  if exists(select 1 from jsonb_array_elements(new.payload->'gridDistribution'->'cells') c where c->>'orderId'=k.o and c->>'lineId'=k.l
      group by c->>'part' having min((c->>'amount')::numeric)<0
       or sum((c->>'amount')::numeric)>case c->>'part' when 'male' then lim.male when 'female' then lim.female when 'quantity' then lim.general else 0 end) then
   raise exception 'EVAL_ORDER_LIMIT' using errcode='23514'; end if;
 end loop;
 return new;
end$$;
revoke all on function f2_eval_private.order_limits_trigger() from public,anon,authenticated;
create trigger f2_eval_order_limits before insert or update on f2_eval_private.session_current
 for each row execute function f2_eval_private.order_limits_trigger();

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
