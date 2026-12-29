-- INT-F03.7: BORRADOR PARA DATA, NO ES MIGRACIÓN NI SCRIPT DE INSTALACIÓN.
-- Barrera deliberada: ejecutar este archivo se detiene y no cambia el esquema.
do $$ begin raise exception 'PROPOSAL_ONLY: requiere diseño y autorización de Data'; end $$;

/*
PATRÓN DE SEGURIDAD A DEFINIR (no ejecutable):
- Verificar auth.uid() no nulo y no anónimo; perfil activo y pertenencia/autorización
  para cada ruta, usando el modelo efectivo decidido por Data.
- is_active_user() y current_user_role() aparecen en SQL versionado de list_routes_operational,
  pero no acreditan el alcance por organización ni autorizan su reutilización automática.
- Decidir SECURITY INVOKER con RLS o DEFINER auditado, search_path vacío,
  propietario/grants mínimos, revocar PUBLIC y anon. No añadir grants aquí.
- No envolver route_detail ni purchase_order_operational_detail: devuelven campos excesivos.

BOSQUEJO DE PROYECCIÓN LISTA: parámetros :route_date, :limit=20, :offset 0..180.
Los marcadores de autorización son obligatorios y Data debe implementar su predicado.

with limited as (
 select r.id, r.code, r.route_date, r.purchase_order_code_snapshot,
        r.fleet_unit_id, r.fleet_unit_code_snapshot, r.fleet_unit_plate_snapshot, r.status, r.version, r.departure_order, r.created_at
 from public.routes r
 where r.route_date = :route_date
   and <PREDICADO_DE_AUTORIZACION_POR_RUTA>
 order by r.departure_order asc, r.created_at desc, r.id desc
 limit :limit + 1 offset :offset
), numbered as (
 select limited.*, row_number() over
  (order by departure_order asc, created_at desc, id desc) as rn from limited
)
select jsonb_build_object(
 'items', coalesce(jsonb_agg(jsonb_build_object(
   'id',id,'code',code,'date',route_date,'purchaseCode',purchase_order_code_snapshot,
   'vehicleId',fleet_unit_id,'vehicleCode',fleet_unit_code_snapshot,'plate',fleet_unit_plate_snapshot,'status',status,'version',version)
   order by rn) filter (where rn <= :limit), '[]'::jsonb),
 'limit',:limit,'offset',:offset,'hasMore',coalesce(bool_or(rn > :limit),false),
 'navigationLimitReached',coalesce(bool_or(rn > :limit),false) and :offset=180)
from numbered;

BOSQUEJO DETALLE: ejecutar en una transacción de solo lectura, :route_id explícito,
:line_limit=50; denegar indistintamente inexistente/no autorizado. Aplicar autorización
antes de consultar cualquier línea. Data debe validar nombres y joins en esquema efectivo.

with authorized_route as (
 select r.id,r.code,r.status,r.version,r.purchase_order_id,r.purchase_order_code_snapshot,
        r.supplier_name_snapshot,r.fleet_unit_id,r.fleet_unit_code_snapshot,r.fleet_unit_plate_snapshot,r.trailer_plate_snapshot,
        r.source_commercial_version
 from public.routes r where r.id=:route_id and <PREDICADO_DE_AUTORIZACION_POR_RUTA>
), limited_lines as (
 select l.id,l.product_code_snapshot,l.product_name_snapshot,l.assigned_crates,
        l.actual_crates,l.birds_per_crate_snapshot,l.display_order
 from public.route_lines l join authorized_route r on r.id=l.route_id
 order by l.display_order,l.id limit :line_limit + 1
), numbered as (
 select limited_lines.*,row_number() over(order by display_order,id) as rn from limited_lines
), projected_lines as (
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',id,'productCode',product_code_snapshot,'product',product_name_snapshot,
   'assigned',assigned_crates,'actual',actual_crates,'density',birds_per_crate_snapshot)
   order by rn) filter(where rn<=:line_limit),'[]'::jsonb) as lines,
   coalesce(bool_or(rn>:line_limit),false) as has_more from numbered
)
select jsonb_build_object(
 'id',r.id,'code',r.code,'status',r.status,'version',r.version,
 'purchaseCode',r.purchase_order_code_snapshot,'purchaseStatus',o.operational_status,
 'supplier',r.supplier_name_snapshot,'vehicleId',r.fleet_unit_id,
 'vehicleCode',r.fleet_unit_code_snapshot,'plate',r.fleet_unit_plate_snapshot,
 'trailer',r.trailer_plate_snapshot,'commercialVersion',o.commercial_version,
 'syncedCommercialVersion',o.synced_commercial_version,
 'sourceCommercialVersion',r.source_commercial_version,
 'lines',p.lines,'linesHasMore',p.has_more)
from authorized_route r left join public.purchase_orders o on o.id=r.purchase_order_id
cross join projected_lines p;

Si falta compra o una autorización relacionada, Data debe decidir denegar o devolver
versiones/estado nulos; no inferir valores ni exponer datos por join no autorizado.
Definir wrapper, SQLSTATE y tipos exactos, transacciones, índices, timeout y pruebas.
*/
