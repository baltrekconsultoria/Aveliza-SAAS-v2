-- Synthetic T1 route reads for local QA only. T1 belongs to another system; these answer the same three read contracts the screens call.
\c - supabase_admin
create or replace function public.t1_ro_routes_by_date_v1(p_route_date date,p_limit integer,p_offset integer) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('items',case when p_route_date=date '__DAY__' and p_offset=0 then jsonb_build_array(jsonb_build_object('id','c1000000-0000-4000-8000-000000000001','code','QA-R1','date',p_route_date,'purchaseCode','QA-OC-1','vehicleId',null,'vehicleCode',null,'plate','QA-T1','status','completed','version',1)) else '[]'::jsonb end,
  'limit',p_limit,'offset',p_offset,'hasMore',false,'navigationLimitReached',false)$$;
create or replace function public.t1_ro_route_detail_v1(p_route_id uuid,p_line_limit integer) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',p_route_id,'code','QA-R1','status','completed','version',1,'purchaseCode','QA-OC-1','purchaseStatus','approved','supplier','Proveedor QA','vehicleId',null,'vehicleCode',null,'plate','QA-T1','trailer',null,
  'commercialVersion',1,'syncedCommercialVersion',1,'sourceCommercialVersion',1,'linesHasMore',false,'lines',jsonb_build_array(jsonb_build_object('id','c2000000-0000-4000-8000-000000000001','productCode','QA-POLLO','product','Pollo Brasa','assigned',20,'actual',20,'density',8)))$$;
create or replace function public.t1_ro_route_supply_v1(p_route_id uuid,p_line_limit integer) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('routeId',p_route_id,'purchaseOrderId','c3000000-0000-4000-8000-000000000001','routeDate','__DAY__','routeStatus','completed','routeVersion',1,'destinationId','9f014d6e-6291-42af-881d-5c583944a275',
  'lines',jsonb_build_array(jsonb_build_object('routeLineId','c2000000-0000-4000-8000-000000000001','purchaseOrderItemId','c4000000-0000-4000-8000-000000000001','assignedCrates',20,'actualCrates',20)),'linesHasMore',false)$$;
grant execute on function public.t1_ro_routes_by_date_v1(date,integer,integer),public.t1_ro_route_detail_v1(uuid,integer),public.t1_ro_route_supply_v1(uuid,integer) to authenticated;
notify pgrst,'reload schema';
