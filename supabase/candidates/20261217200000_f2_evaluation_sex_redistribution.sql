-- Evaluacion: en la grilla, la composicion macho/hembra de una linea puede redistribuirse y, previa confirmacion
-- registrada (original, modificado, diferencia, autor y fecha), alterar el total M+H pedido, al alza o a la baja
-- (decision funcional del 17/12: alertar, no impedir). La cantidad sin sexo, las unidades y la asignacion a camiones conservan sus topes.
-- Requiere 20261216250000. Sustituye solo la funcion de limites; no cambia permisos ni datos. NO INSTALADO.
-- La pantalla la usa con VITE_F2_SEX_REDISTRIBUTION=true. Ejecutar completo en una transaccion.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;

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

reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
do $$begin
 if exists(select 1 from pg_auth_members m join pg_roles r on r.oid=m.roleid join pg_roles u on u.oid=m.member
   where r.rolname='f2_eval_executor' and u.rolname=current_user and (m.set_option or m.inherit_option))
  then raise exception 'EVAL_INSTALLER_ROLE_OPEN'; end if;
end$$;
commit;
