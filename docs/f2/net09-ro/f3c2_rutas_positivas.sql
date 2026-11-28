-- Rutas y compras inventadas usando las tablas y triggers versionados completos.
\set ON_ERROR_STOP on
do $$ begin if current_database()<>'net09_ro_disposable' or current_setting('net09.local_test',true) is distinct from 'yes' or inet_server_addr() is distinct from '127.0.0.1'::inet then raise exception 'NET09_LOCAL_ONLY';end if;end $$;
begin;
insert into auth.users(id) values('00000000-0000-4000-8000-000000000008'),('00000000-0000-4000-8000-000000000009');
insert into auth.sessions(id,user_id) values('90000000-0000-4000-8000-000000000008','00000000-0000-4000-8000-000000000008'),('90000000-0000-4000-8000-000000000009','00000000-0000-4000-8000-000000000009');
update public.profiles set role='net09_viewer',is_active=true where id in ('00000000-0000-4000-8000-000000000008','00000000-0000-4000-8000-000000000009');
insert into public.suppliers(id,name) values('10000000-0000-4000-8000-000000000001','Proveedor sintético 1'),('10000000-0000-4000-8000-000000000002','Proveedor sintético 2');
insert into public.farms(id,supplier_id,name,zone) values('11000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Granja sintética 1','QA'),('11000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','Granja sintética 2','QA');
insert into public.products(id,name,description,weight_min_kg,weight_max_kg) values('12000000-0000-4000-8000-000000000001','Producto sintético','QA',1,5);
insert into public.purchase_orders(id,dispatch_date,supplier_id,supplier_code_snapshot,supplier_name_snapshot) select ('13000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'2031-02-03',id,code,name from public.suppliers s join generate_series(1,2) n on s.id=('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid;
insert into public.purchase_order_items(id,purchase_order_id,product_id,product_code_snapshot,product_name_snapshot,configured_min_weight_snapshot,configured_max_weight_snapshot,crates,birds_per_crate,requested_min_weight,requested_max_weight,price_per_kg,display_order) select ('14000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,('13000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,id,code,name,1,5,10,10,2,3,5,0 from public.products cross join generate_series(1,2) n where id='12000000-0000-4000-8000-000000000001';
insert into public.routes(id,purchase_order_id,farm_id,destination_snapshot,origin,route_date,departure_order,default_price_category,status) select ('15000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'13000000-0000-4000-8000-000000000001','11000000-0000-4000-8000-000000000001','Destino QA','Origen QA','2031-02-03',n,0,'scheduled' from generate_series(1,21) n;
insert into public.routes(id,purchase_order_id,farm_id,destination_snapshot,origin,route_date,departure_order,default_price_category,status) values('15000000-0000-4000-8000-000000000022','13000000-0000-4000-8000-000000000002','11000000-0000-4000-8000-000000000002','Destino QA','Origen QA','2031-02-03',22,0,'scheduled');
insert into public.route_lines(route_id,purchase_order_item_id,product_id,product_code_snapshot,product_name_snapshot,ordered_crates_snapshot,assigned_crates,birds_per_crate_snapshot,minimum_weight_kg_snapshot,maximum_weight_kg_snapshot,planned_average_weight_kg,price_per_kg_snapshot,price_category,display_order) values('15000000-0000-4000-8000-000000000001','14000000-0000-4000-8000-000000000001','12000000-0000-4000-8000-000000000001','placeholder','placeholder',0,5,1,0,0,2.5,0,0,0),('15000000-0000-4000-8000-000000000022','14000000-0000-4000-8000-000000000002','12000000-0000-4000-8000-000000000001','placeholder','placeholder',0,4,1,0,0,2.5,0,0,0);
insert into net09_t1_private.route_grants(profile_id,route_id,purchase_order_id) select '00000000-0000-4000-8000-000000000008',id,purchase_order_id from public.routes where route_date='2031-02-03' and departure_order<=21;
insert into net09_t1_private.route_grants(profile_id,route_id,purchase_order_id) values('00000000-0000-4000-8000-000000000009','15000000-0000-4000-8000-000000000022','13000000-0000-4000-8000-000000000002');
set local session authorization authenticator;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000008","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000008"}',true);
do $$ declare p jsonb;d jsonb;begin
 p:=public.t1_ro_routes_by_date_v1('2031-02-03',20,0);if jsonb_array_length(p->'items')<>20 or (p->>'hasMore')::boolean is not true then raise exception 'F3C2_FIRST_PAGE';end if;
 p:=public.t1_ro_routes_by_date_v1('2031-02-03',20,20);if jsonb_array_length(p->'items')<>1 or (p->>'hasMore')::boolean then raise exception 'F3C2_SECOND_PAGE';end if;
 d:=public.t1_ro_route_detail_v1('15000000-0000-4000-8000-000000000001',50);if jsonb_array_length(d->'lines')<>1 or (d->'lines'->0->>'assigned')::int<>5 or (d->'lines'->0->>'actual')::int<>0 or d ? 'price' then raise exception 'F3C2_DETAIL';end if;
 begin perform public.t1_ro_route_detail_v1('15000000-0000-4000-8000-000000000022',50);raise exception 'F3C2_CROSS_SCOPE';exception when sqlstate 'P0002' then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000009","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000009"}',true);
do $$ declare p jsonb;begin p:=public.t1_ro_routes_by_date_v1('2031-02-03',20,0);if jsonb_array_length(p->'items')<>1 then raise exception 'F3C2_SECOND_SCOPE';end if;begin perform public.t1_ro_route_detail_v1('15000000-0000-4000-8000-000000000001',50);raise exception 'F3C2_REVERSE_SCOPE';exception when sqlstate 'P0002' then null;end;end $$;
reset role;
reset session authorization;
update net09_t1_private.route_grants set revoked_at=now() where profile_id='00000000-0000-4000-8000-000000000008' and route_id='15000000-0000-4000-8000-000000000001';
update net09_t1_private.route_grants set expires_at=now()-interval '1 second' where profile_id='00000000-0000-4000-8000-000000000008' and route_id='15000000-0000-4000-8000-000000000002';
set local session authorization authenticator;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000008","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000008"}',true);
do $$ declare p jsonb;begin p:=public.t1_ro_routes_by_date_v1('2031-02-03',20,0);if jsonb_array_length(p->'items')<>19 then raise exception 'F3C2_REVOKED_OR_EXPIRED_VISIBLE';end if;begin perform public.t1_ro_route_detail_v1('15000000-0000-4000-8000-000000000001',50);raise exception 'F3C2_REVOKED_DETAIL';exception when sqlstate 'P0002' then null;end;begin perform public.t1_ro_route_detail_v1('15000000-0000-4000-8000-000000000002',50);raise exception 'F3C2_EXPIRED_DETAIL';exception when sqlstate 'P0002' then null;end;end $$;
rollback;
select 'F3C2 full-schema scoped routes PASS' as result;
