-- Reversion de 20261218100000: retira la proteccion por camion y restaura las funciones de 20261216230000 y 20261217200000.
-- No borra sesiones; las confirmaciones quedan en el historial sin proteccion.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;
drop trigger f2_eval_z_truck_confirmation on f2_eval_private.session_current;
drop function f2_eval_private.truck_confirmation_trigger();
drop function public.f2_eval_truck_status(date);
drop function public.f2_eval_line_densities(date,jsonb);
drop function public.f2_eval_vehicles(date);
drop function f2_eval_private.confirm_allowed(uuid,date);
drop function f2_eval_private.same_truck(jsonb,text,jsonb,text);

create or replace function public.f2_eval_record_order_limits(p_actor uuid,p_day date,p_orders jsonb,p_lines jsonb) returns integer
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
  -- M y H comparten un tope; cualquier otra parte mantiene el suyo.
  if exists(select 1 from jsonb_array_elements(new.payload->'gridDistribution'->'cells') c where c->>'orderId'=k.o and c->>'lineId'=k.l
      group by c->>'part' having min((c->>'amount')::numeric)<0
       or (c->>'part' is distinct from 'male' and c->>'part' is distinct from 'female'
           and sum((c->>'amount')::numeric)>case c->>'part' when 'quantity' then lim.general else 0 end))
     then
   raise exception 'EVAL_ORDER_LIMIT' using errcode='23514'; end if;
  -- M+H distinto del total pedido, por aumento o por disminucion (decision funcional 17/12: alertar, no impedir): solo con
  -- una confirmacion registrada que conserve el original, el valor modificado y la diferencia, con autor y fecha.
  -- El pedido comercial no se modifica.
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

drop function f2_eval_private.confirmed_trucks(jsonb);
drop function f2_eval_private.plan_units(jsonb,integer);
alter table f2_eval_private.order_limits drop column divisor;
alter table f2_eval_private.order_limits drop column densities;
reset role;
drop function public.f2_eval_actor_site(uuid);
drop function public.f2_eval_vehicle_active(text);
drop function public.f2_eval_vehicle_list();
drop function public.f2_eval_purchase_densities(date,text,boolean,boolean);
revoke create on schema public from f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
notify pgrst, 'reload schema';
commit;
