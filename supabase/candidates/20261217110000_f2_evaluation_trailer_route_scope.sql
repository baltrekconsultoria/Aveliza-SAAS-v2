-- Evaluacion: en una jornada compartida, los registros por trailer solo los lee y guarda quien tiene la ruta T1.
-- Requiere 20261216250000. Misma funcion instalada con una sola linea mas (trailerEvents). Solo restringe: no concede
-- accesos, no modifica sesiones y no escribe en T1. Ejecutar completo en una transaccion.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;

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
  union select x->>'routeId', null from jsonb_array_elements(coalesce(p_payload->'trailerEvents','[]'::jsonb)) x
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

reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
do $$begin
 if exists(select 1 from pg_auth_members m join pg_roles r on r.oid=m.roleid join pg_roles u on u.oid=m.member
   where r.rolname='f2_eval_executor' and u.rolname=current_user and (m.set_option or m.inherit_option)) then raise exception 'EVAL_INSTALLER_ROLE_OPEN'; end if;
end$$;
commit;
