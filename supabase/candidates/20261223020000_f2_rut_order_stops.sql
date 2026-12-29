-- AVZ-RUT-02A: proyeccion de paradas por pedido; no fusiona por nombre.
-- Datos de evaluacion. No habilita sincronizacion ni inventario productivo.
begin;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
alter function public.f2_rut_route(date) rename to f2_rut_route_source;
revoke all on function public.f2_rut_route_source(date) from public,anon,authenticated,service_role;
create function public.f2_rut_route(p_day date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare base jsonb; r jsonb; o record; l record; stops jsonb; products jsonb; routes jsonb:='[]'::jsonb; captures jsonb; tickets jsonb; customer text;
begin
 base:=public.f2_rut_route_source(p_day);
 for r in select value from jsonb_array_elements(base->'routes') loop
  -- Only the historical T2 vehicle and the site that authorized this closure are admissible.
  if coalesce(r->'closure'->'association'->>'vehicleId','') !~* '^t2:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   or coalesce(r->'closure'->'association'->>'siteId','')='' or r->'closure'->'association'->>'siteId' is distinct from r->'authorization'->>'siteId' then continue;end if;
  stops:='[]'::jsonb;
  for o in
   select t.order_id,min(t.ord) position from (
    select p->>'orderId' order_id,ord from jsonb_array_elements(r->'plans') with ordinality z(p,ord)
    union all select c->>'orderId',1000000+ord from jsonb_array_elements(r->'captures') with ordinality z(c,ord)
   ) t where coalesce(t.order_id,'')<>'' group by t.order_id order by min(t.ord),t.order_id
  loop
   if not exists(select 1 from jsonb_array_elements(r->'captures') c where c->>'orderId'=o.order_id) then continue;end if;
   products:='[]'::jsonb;
   select case when count(distinct nullif(c->>'customer',''))=1 then min(nullif(c->>'customer','')) end into customer from jsonb_array_elements(r->'captures') c where c->>'orderId'=o.order_id;
   for l in select c->>'lineId' line_id,min(ord) position from jsonb_array_elements(r->'captures') with ordinality z(c,ord)
    where c->>'orderId'=o.order_id and coalesce(c->>'lineId','')<>'' group by c->>'lineId' order by min(ord),c->>'lineId'
   loop
    select jsonb_agg(c order by ord) into captures from jsonb_array_elements(r->'captures') with ordinality z(c,ord)
     where c->>'orderId'=o.order_id and c->>'lineId'=l.line_id;
    products:=products||jsonb_build_array(jsonb_build_object(
     'orderId',o.order_id,'originLineId',l.line_id,
     'productCode',(select case when count(distinct nullif(c->>'productCode',''))=0 then l.line_id when count(distinct nullif(c->>'productCode',''))=1 then min(nullif(c->>'productCode','')) end from jsonb_array_elements(captures) c),
     'productCodeSource',(select case when count(distinct nullif(c->>'productCode',''))=0 then 'line-reference' when count(distinct nullif(c->>'productCode',''))=1 then 'capture' else 'ambiguous' end from jsonb_array_elements(captures) c),
     'captures',captures,
     'assignedCrates',(select sum((p->>'assigned')::numeric) from jsonb_array_elements(r->'closure'->'lines') p where p->>'orderId'=o.order_id and p->>'lineId'=l.line_id and jsonb_typeof(p->'assigned')='number'),
     'loaded',jsonb_build_object(
      'crates',(select case when count(*)=count(*) filter(where jsonb_typeof(c->'crates')='number') then sum((c->>'crates')::numeric) end from jsonb_array_elements(captures) c),
      'kg',(select case when count(*)=count(*) filter(where jsonb_typeof(c->'net')='number') then sum((c->>'net')::numeric) end from jsonb_array_elements(captures) c),
      'birds',(select case when count(*)=count(*) filter(where jsonb_typeof(c->'units')='number' and c->>'unitsSource' in ('registered','calculated')) then sum((c->>'units')::numeric) end from jsonb_array_elements(captures) c))));
   end loop;
   select coalesce(jsonb_agg(t),'[]'::jsonb) into tickets from jsonb_array_elements(r->'tickets') t
    where exists(select 1 from jsonb_array_elements(r->'captures') c where c->>'orderId'=o.order_id and (t->'captureIds') ? (c->>'id'));
   stops:=stops||jsonb_build_array(jsonb_build_object('stopId','order:'||o.order_id,'identitySource','order','orderId',o.order_id,'customer',customer,'products',products,'tickets',tickets));
  end loop;
  routes:=routes||jsonb_build_array(r||jsonb_build_object('stops',stops,'customerIdentity','order-reference'));
 end loop;
 return base||jsonb_build_object('routes',routes,'integrationReady',false);
end$$;
revoke all on function public.f2_rut_route(date) from public,anon,authenticated,service_role;
grant execute on function public.f2_rut_route(date) to authenticated;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
commit;