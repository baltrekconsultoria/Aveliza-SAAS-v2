-- Lectura T1: agrega chofer (nombre registrado en la ruta) y categoria de precio (1-4, sin importes) a las rutas ya autorizadas.
-- Publicar antes la version web que acepta estos campos. No crea habilitaciones ni escribe en T1. Ejecutar completo en una transaccion.
begin;
grant select (price_category) on public.route_lines to aveliza_net09_reader;
grant select (driver_name_snapshot) on public.routes to aveliza_net09_reader;
do $$begin execute format('grant aveliza_net09_reader to %I with inherit false, set true',current_user);end$$;
grant create on schema net09_t1_private to aveliza_net09_reader;
set role aveliza_net09_reader;
create or replace function net09_t1_private.route_detail(p_route_id uuid, p_line_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $function$
declare actor uuid; result jsonb; invalid_line boolean;
begin
 actor:=net09_t1_private.assert_actor();
 if p_route_id is null or p_line_limit is distinct from 50 then raise exception 'NET09_INVALID' using errcode='22023'; end if;
 if not exists(select 1 from public.routes r join net09_t1_private.route_grants g on g.route_id=r.id and g.purchase_order_id=r.purchase_order_id and g.profile_id=actor join public.purchase_orders o on o.id=r.purchase_order_id where r.id=p_route_id and g.revoked_at is null and (g.expires_at is null or g.expires_at>statement_timestamp())) then raise exception 'NET09_NOT_FOUND' using errcode='P0002'; end if;
 -- Examina solo las 51 líneas de la respuesta; cualquier cruce ambiguo deniega el detalle.
 with selected as (select l.purchase_order_item_id from public.route_lines l where l.route_id=p_route_id order by l.display_order,l.id limit p_line_limit+1)
 select exists(select 1 from selected l left join public.purchase_order_items i on i.id=l.purchase_order_item_id join public.routes r on r.id=p_route_id where i.id is null or i.purchase_order_id<>r.purchase_order_id) into invalid_line;
 if invalid_line then raise exception 'NET09_NOT_FOUND' using errcode='P0002'; end if;
 with selected as (select l.id,l.display_order,l.product_code_snapshot,l.product_name_snapshot,l.assigned_crates,l.actual_crates,l.birds_per_crate_snapshot,l.price_category from public.route_lines l where l.route_id=p_route_id order by l.display_order,l.id limit p_line_limit+1),
 ranked as (select *,row_number() over(order by display_order,id) rn from selected),
 projected as (select coalesce(jsonb_agg(jsonb_build_object('id',id,'productCode',product_code_snapshot,'product',product_name_snapshot,'assigned',assigned_crates,'actual',actual_crates,'density',birds_per_crate_snapshot,'priceCategory',price_category) order by rn) filter(where rn<=p_line_limit),'[]'::jsonb) lines,coalesce(bool_or(rn>p_line_limit),false) more from ranked)
 select jsonb_build_object('id',r.id,'code',r.code,'status',r.status,'version',r.version,'purchaseCode',r.purchase_order_code_snapshot,'purchaseStatus',o.operational_status,'supplier',r.supplier_name_snapshot,'vehicleId',r.fleet_unit_id,'vehicleCode',r.fleet_unit_code_snapshot,'plate',r.fleet_unit_plate_snapshot,'trailer',r.trailer_plate_snapshot,'commercialVersion',o.commercial_version,'syncedCommercialVersion',o.synced_commercial_version,'sourceCommercialVersion',r.source_commercial_version,'lines',p.lines,'linesHasMore',p.more,'driver',r.driver_name_snapshot)
 into result from public.routes r join net09_t1_private.route_grants g on g.route_id=r.id and g.purchase_order_id=r.purchase_order_id and g.profile_id=actor join public.purchase_orders o on o.id=r.purchase_order_id cross join projected p where r.id=p_route_id and g.revoked_at is null and (g.expires_at is null or g.expires_at>statement_timestamp());
 if result is null then raise exception 'NET09_NOT_FOUND' using errcode='P0002'; end if;
 return result;
end $function$;
reset role;
revoke create on schema net09_t1_private from aveliza_net09_reader;
commit;
