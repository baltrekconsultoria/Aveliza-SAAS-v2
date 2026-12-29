-- INT-F03.7A.1: prototipo EFÍMERO, no migración ni implementación Supabase.
-- Solo tablas y funciones temporales; todo se elimina con ROLLBACK en pruebas.sql.
-- La identidad p_actor y las tablas ACL son un modelo inventado y falsificable.
-- No copiar estas funciones ni grants al proyecto real.
\set ON_ERROR_STOP on
begin;
do $$ begin
 if current_database() <> 'intf037a1_ephemeral'
    or current_setting('intf037a1.disposable',true) is distinct from 'yes'
    or inet_server_addr() is distinct from '127.0.0.1'::inet then
   raise exception 'EXPERIMENTAL_ONLY: database, marker or loopback mismatch';
 end if;
end $$;
create temporary table qa_actor(id uuid primary key, active boolean not null, may_read boolean not null);
create temporary table qa_order(id uuid primary key, code text not null, status text, commercial_version integer, synced_version integer, secret_financial text);
create temporary table qa_route(id uuid primary key, route_date date not null, departure_order integer not null, created_at timestamptz not null, code text not null, status text not null, version integer, order_id uuid references qa_order(id), supplier text not null, vehicle_id uuid, vehicle_code text, plate text, trailer text, source_version integer, secret_geo text);
create temporary table qa_access(actor_id uuid references qa_actor(id),route_id uuid references qa_route(id),primary key(actor_id,route_id));
create temporary table qa_line(id uuid primary key,route_id uuid references qa_route(id),display_order integer not null,product_code text not null,product text not null,assigned integer not null,actual integer not null default 0,density numeric(8,3),secret_price numeric);
create index on qa_route(route_date,departure_order,created_at,id);
create index on qa_line(route_id,display_order,id);

create function pg_temp.qa_auth(p_actor uuid) returns void language plpgsql stable as $$
begin
 if p_actor is null or not exists(select 1 from qa_actor a where a.id=p_actor and a.active and a.may_read) then
   raise exception using errcode='P0001',message='qa.denied';
 end if;
end $$;

create function pg_temp.qa_list(p_actor uuid,p_date date,p_limit integer,p_offset integer) returns jsonb language plpgsql stable as $$
declare result jsonb;
begin
 perform pg_temp.qa_auth(p_actor);
 if p_date is null or p_limit is distinct from 20 or p_offset is null or p_offset<0 or p_offset>180 or p_offset%20<>0 then
   raise exception using errcode='P0001',message='qa.invalid';
 end if;
 with limited as (
  select r.id,r.code,r.route_date,r.order_id,r.vehicle_id,r.vehicle_code,r.plate,r.status,r.version,r.departure_order,r.created_at
  from qa_route r join qa_access a on a.route_id=r.id and a.actor_id=p_actor
  where r.route_date=p_date order by r.departure_order,r.created_at desc,r.id desc limit p_limit+1 offset p_offset
 ), numbered as (
  select l.*,row_number() over(order by l.departure_order,l.created_at desc,l.id desc) as rn from limited l
 )
 select jsonb_build_object('items',coalesce(jsonb_agg(jsonb_build_object('id',n.id,'code',n.code,'date',n.route_date,'purchaseCode',o.code,'vehicleId',n.vehicle_id,'vehicleCode',n.vehicle_code,'plate',n.plate,'status',n.status,'version',n.version) order by n.rn) filter(where n.rn<=p_limit),'[]'::jsonb),'limit',p_limit,'offset',p_offset,'hasMore',coalesce(bool_or(n.rn>p_limit),false),'navigationLimitReached',coalesce(bool_or(n.rn>p_limit),false) and p_offset=180)
 into result from numbered n left join qa_order o on o.id=n.order_id;
 return result;
end $$;

create function pg_temp.qa_detail(p_actor uuid,p_route uuid,p_limit integer) returns jsonb language plpgsql stable as $$
declare result jsonb;
begin
 perform pg_temp.qa_auth(p_actor);
 if p_route is null or p_limit is distinct from 50 then raise exception using errcode='P0001',message='qa.invalid'; end if;
 if not exists(select 1 from qa_route r join qa_access a on a.route_id=r.id and a.actor_id=p_actor where r.id=p_route) then
  raise exception using errcode='P0001',message='qa.not_found';
 end if;
 with authorized as (
  select r.id,r.code,r.status,r.version,r.order_id,r.supplier,r.vehicle_id,r.vehicle_code,r.plate,r.trailer,r.source_version
  from qa_route r join qa_access a on a.route_id=r.id and a.actor_id=p_actor where r.id=p_route
 ), limited as (
  select l.id,l.product_code,l.product,l.assigned,l.actual,l.density,l.display_order
  from qa_line l join authorized r on r.id=l.route_id order by l.display_order,l.id limit p_limit+1
 ), numbered as (
  select limited.*,row_number() over(order by display_order,id) rn from limited
 ), projected as (
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'productCode',product_code,'product',product,'assigned',assigned,'actual',actual,'density',density) order by rn) filter(where rn<=p_limit),'[]'::jsonb) lines,coalesce(bool_or(rn>p_limit),false) more from numbered
 )
 select jsonb_build_object('id',r.id,'code',r.code,'status',r.status,'version',r.version,'purchaseCode',o.code,'purchaseStatus',o.status,'supplier',r.supplier,'vehicleId',r.vehicle_id,'vehicleCode',r.vehicle_code,'plate',r.plate,'trailer',r.trailer,'commercialVersion',o.commercial_version,'syncedCommercialVersion',o.synced_version,'sourceCommercialVersion',r.source_version,'lines',p.lines,'linesHasMore',p.more)
 into result from authorized r left join qa_order o on o.id=r.order_id cross join projected p;
 return result;
end $$;
