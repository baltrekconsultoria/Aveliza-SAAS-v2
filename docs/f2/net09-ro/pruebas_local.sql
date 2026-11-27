-- Fixture y aserciones sintéticas: solo para la base desechable local.
\set ON_ERROR_STOP on
set role postgres;
update public.profiles set role='net09_viewer' where id in ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000007','00000000-0000-4000-8000-000000000008');
insert into net09_t1_private.route_grants(profile_id,route_id,purchase_order_id)
select '00000000-0000-4000-8000-000000000001',id,purchase_order_id from public.routes where code like 'R-QA-%';
insert into net09_t1_private.route_grants(profile_id,route_id,purchase_order_id) values
('00000000-0000-4000-8000-000000000002',md5('other')::uuid,'10000000-0000-4000-8000-000000000002'),
('00000000-0000-4000-8000-000000000001',md5('missing-order')::uuid,'10000000-0000-4000-8000-000000000001');
insert into net09_t1_private.route_grants(profile_id,route_id,purchase_order_id,revoked_at) values ('00000000-0000-4000-8000-000000000004',md5('route-1')::uuid,'10000000-0000-4000-8000-000000000001',now());
insert into net09_t1_private.route_grants(profile_id,route_id,purchase_order_id,expires_at) values ('00000000-0000-4000-8000-000000000004',md5('route-2')::uuid,'10000000-0000-4000-8000-000000000001',now()-interval '1 day');
reset role;
create temp table before_state as select (select md5(string_agg(to_jsonb(x)::text,'|' order by id)) from public.routes x) routes,(select md5(string_agg(to_jsonb(x)::text,'|' order by id)) from public.purchase_orders x) orders,(select md5(string_agg(to_jsonb(x)::text,'|' order by id)) from public.purchase_order_items x) items,(select md5(string_agg(to_jsonb(x)::text,'|' order by id)) from public.route_lines x) lines,(select md5(string_agg(to_jsonb(x)::text,'|' order by profile_id,route_id)) from net09_t1_private.route_grants x) grants;
-- Exact privilege checks and no role inheritance for callers.
do $$ begin
 if has_function_privilege('public','net09_t1_private.list_routes(date,integer,integer)','EXECUTE') or has_function_privilege('authenticated','net09_t1_private.assert_actor()','EXECUTE') or has_function_privilege('anon','net09_t1_private.route_detail(uuid,integer)','EXECUTE') or has_function_privilege('anon','public.t1_ro_routes_by_date_v1(date,integer,integer)','EXECUTE') or has_function_privilege('public','public.t1_ro_route_detail_v1(uuid,integer)','EXECUTE') or not has_function_privilege('authenticated','public.t1_ro_route_detail_v1(uuid,integer)','EXECUTE') then raise exception 'FAIL wrapper grants'; end if;
 if has_table_privilege('authenticated','net09_t1_private.route_grants','SELECT') or pg_has_role('authenticated','aveliza_net09_reader','MEMBER') or has_column_privilege('aveliza_net09_reader','public.purchase_orders','financial_amount','SELECT') or has_column_privilege('aveliza_net09_reader','public.route_lines','price_per_kg_snapshot','SELECT') then raise exception 'FAIL extra privilege'; end if;
 if (select rolsuper or rolbypassrls or rolcanlogin from pg_roles where rolname='aveliza_net09_reader') then raise exception 'FAIL privileged owner'; end if;
 if pg_has_role('postgres','aveliza_net09_reader','SET') or pg_has_role('postgres','aveliza_net09_reader','USAGE') then raise exception 'FAIL temporary membership';end if;
 if has_schema_privilege('aveliza_net09_reader','auth','USAGE') or has_schema_privilege('postgres','auth','USAGE WITH GRANT OPTION') or has_function_privilege('postgres','auth.uid()','EXECUTE WITH GRANT OPTION') or has_function_privilege('postgres','auth.jwt()','EXECUTE WITH GRANT OPTION') or has_function_privilege('authenticated','net09_t1_private.verified_actor()','EXECUTE') then raise exception 'FAIL managed auth ACL';end if;
 if not (select rolbypassrls from pg_roles where rolname='postgres') or not has_table_privilege('postgres','auth.sessions','SELECT WITH GRANT OPTION') then raise exception 'FAIL managed postgres shape';end if;
 if (select rolsuper from pg_roles where rolname='postgres') then raise exception 'FAIL postgres must be nosuperuser'; end if;
 if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('t1_ro_routes_by_date_v1','t1_ro_route_detail_v1') and not p.prosecdef and pg_get_userbyid(p.proowner)='postgres')<>2 then raise exception 'FAIL public wrappers ownership';end if;
 if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='net09_t1_private' and p.proname in ('list_routes','route_detail') and p.prosecdef and pg_get_userbyid(p.proowner)='aveliza_net09_reader')<>2 then raise exception 'FAIL private executor ownership';end if;
end $$;
set session authorization authenticator;
set role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000001"}',false);
do $$ declare p jsonb;d jsonb;ks text[];got text; begin
 p:=public.t1_ro_routes_by_date_v1('2030-01-15',20,0);
 if jsonb_array_length(p->'items')<>20 or (p->>'hasMore')::boolean is not true or p::text like '%R-OTHER%' then raise exception 'FAIL 21 scoped'; end if;
 select array_agg(k order by k) into ks from jsonb_object_keys(p) k;if ks<>array['hasMore','items','limit','navigationLimitReached','offset'] then raise exception 'FAIL page keys';end if;
 select array_agg(k order by k) into ks from jsonb_object_keys(p->'items'->0) k;if ks<>array['code','date','id','plate','purchaseCode','status','vehicleCode','vehicleId','version'] then raise exception 'FAIL summary keys';end if;
 if p->'items'->0->>'purchaseCode'<>'SNAPSHOT-ONE' then raise exception 'FAIL purchase snapshot';end if;
 p:=public.t1_ro_routes_by_date_v1('2030-01-17',20,0);if jsonb_array_length(p->'items')<>20 or (p->>'hasMore')::boolean is not false then raise exception 'FAIL 20 routes';end if;
 p:=public.t1_ro_routes_by_date_v1('2030-01-18',20,180);if jsonb_array_length(p->'items')<>20 or (p->>'hasMore')::boolean is not false or (p->>'navigationLimitReached')::boolean is not false then raise exception 'FAIL 200 routes';end if;
 p:=public.t1_ro_routes_by_date_v1('2030-01-16',20,180);if jsonb_array_length(p->'items')<>20 or (p->>'hasMore')::boolean is not true or (p->>'navigationLimitReached')::boolean is not true then raise exception 'FAIL 201 routes';end if;
 p:=public.t1_ro_routes_by_date_v1('2030-01-15',20,20);if jsonb_array_length(p->'items')<>1 or (p->>'hasMore')::boolean is not false then raise exception 'FAIL remaining';end if;
 d:=public.t1_ro_route_detail_v1(md5('route-4')::uuid,50);if d->'version'<>'null'::jsonb or d->'sourceCommercialVersion'<>'null'::jsonb or d->'commercialVersion'<>'null'::jsonb or jsonb_array_length(d->'lines')<>0 then raise exception 'FAIL null versions';end if;
 d:=public.t1_ro_route_detail_v1(md5('route-1')::uuid,50);
 if d->>'purchaseCode'<>'SNAPSHOT-ONE' or d->>'vehicleCode'<>'U-QA' or d->>'commercialVersion'<>'1' or d->>'syncedCommercialVersion'<>'0' or d->'lines'->0->>'density'<>'10.375' or d->'lines'->0->>'actual'<>'0' or d->'lines'->1->'density'<>'null'::jsonb or jsonb_array_length(d->'lines')<>50 or (d->>'linesHasMore')::boolean is not true then raise exception 'FAIL 51 detail';end if;
 select array_agg(k order by k) into ks from jsonb_object_keys(d) k;if ks<>array['code','commercialVersion','id','lines','linesHasMore','plate','purchaseCode','purchaseStatus','sourceCommercialVersion','status','supplier','syncedCommercialVersion','trailer','vehicleCode','vehicleId','version'] then raise exception 'FAIL detail keys';end if;
 select array_agg(k order by k) into ks from jsonb_object_keys(d->'lines'->0) k;if ks<>array['actual','assigned','density','id','product','productCode'] then raise exception 'FAIL line keys';end if;
 if d::text like '%PRIVATE%' or d::text like '%123.45%' then raise exception 'FAIL projection';end if;
 d:=public.t1_ro_route_detail_v1(md5('route-2')::uuid,50);if jsonb_array_length(d->'lines')<>50 or (d->>'linesHasMore')::boolean is not false then raise exception 'FAIL 50 lines';end if;
 begin perform public.t1_ro_route_detail_v1(md5('route-3')::uuid,50);raise exception 'FAIL bad relation accepted';exception when sqlstate 'P0002' then get stacked diagnostics got=message_text;if got<>'NET09_NOT_FOUND' then raise;end if;end;
 begin perform public.t1_ro_route_detail_v1(md5('other')::uuid,50);raise exception 'FAIL unauthorized';exception when sqlstate 'P0002' then get stacked diagnostics got=message_text;if got<>'NET09_NOT_FOUND' then raise;end if;end;
 begin perform public.t1_ro_route_detail_v1(md5('not-found')::uuid,50);raise exception 'FAIL missing';exception when sqlstate 'P0002' then get stacked diagnostics got=message_text;if got<>'NET09_NOT_FOUND' then raise;end if;end;
 begin perform public.t1_ro_route_detail_v1(md5('missing-order')::uuid,50);raise exception 'FAIL missing related order';exception when sqlstate 'P0002' then get stacked diagnostics got=message_text;if got<>'NET09_NOT_FOUND' then raise;end if;end;
 begin perform public.t1_ro_routes_by_date_v1(null,20,0);raise exception 'FAIL null date';exception when invalid_parameter_value then null;end;
 begin perform public.t1_ro_routes_by_date_v1('2030-01-15',20,null);raise exception 'FAIL null offset';exception when invalid_parameter_value then null;end;
 begin perform public.t1_ro_routes_by_date_v1('2030-01-15',20,19);raise exception 'FAIL non-aligned offset';exception when invalid_parameter_value then null;end;
 begin perform public.t1_ro_route_detail_v1(null,50);raise exception 'FAIL null route';exception when invalid_parameter_value then null;end;
 begin perform public.t1_ro_routes_by_date_v1('2030-01-15',null,0);raise exception 'FAIL null limit';exception when invalid_parameter_value then null;end;
 begin perform public.t1_ro_routes_by_date_v1('2030-01-15',20,200);raise exception 'FAIL offset';exception when invalid_parameter_value then null;end;
 begin perform public.t1_ro_route_detail_v1(md5('route-1')::uuid,51);raise exception 'FAIL line limit';exception when invalid_parameter_value then null;end;
 -- qa_viewer no puede leer las tablas directamente, pero la vía QA heredada sí revela datos de muestra.
 if exists(select 1 from public.routes) or public.is_active_user() or exists(select 1 from public.products) or exists(select 1 from public.suppliers) or exists(select 1 from public.farms) then raise exception 'FAIL legacy restrictions';end if;
 begin perform public.set_display_name('QA User');raise exception 'FAIL legacy write';exception when insufficient_privilege then null;end;
 begin perform public.warehouse_t2_qa_list_contexts();raise exception 'FAIL QA alternative';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000002"}',false);
do $$ declare p jsonb;begin p:=public.t1_ro_routes_by_date_v1('2030-01-15',20,0);if jsonb_array_length(p->'items')<>1 or p->'items'->0->>'code'<>'R-OTHER' then raise exception 'FAIL second scope';end if;begin perform public.t1_ro_route_detail_v1(md5('route-1')::uuid,50);raise exception 'FAIL cross scope';exception when sqlstate 'P0002' then null;end;end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated","is_anonymous":true,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000001"}',false);
do $$ begin begin perform public.t1_ro_routes_by_date_v1('2030-01-15',20,0);raise exception 'FAIL anonymous';exception when insufficient_privilege then null;end;end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated","exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000001"}',false);
do $$ begin begin perform public.t1_ro_routes_by_date_v1('2030-01-15',20,0);raise exception 'FAIL missing anonymous claim';exception when insufficient_privilege then null;end;end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":1,"session_id":"90000000-0000-4000-8000-000000000001"}',false);
do $$ begin begin perform public.t1_ro_routes_by_date_v1('2030-01-15',20,0);raise exception 'FAIL expired';exception when insufficient_privilege then null;end;end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000003"}',false);
do $$ begin begin perform public.t1_ro_routes_by_date_v1('2030-01-15',20,0);raise exception 'FAIL inactive';exception when insufficient_privilege then null;end;end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000004","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000004"}',false);
do $$ begin if jsonb_array_length(public.t1_ro_routes_by_date_v1('2030-01-15',20,0)->'items')<>0 then raise exception 'FAIL revoked';end if;begin perform public.t1_ro_route_detail_v1(md5('route-1')::uuid,50);raise exception 'FAIL revoked detail';exception when sqlstate 'P0002' then null;end;end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000007","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000007"}',false);
do $$ begin begin perform public.t1_ro_routes_by_date_v1('2030-01-15',20,0);raise exception 'FAIL expired session';exception when insufficient_privilege then null;end;end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000008","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000008"}',false);
do $$ begin begin perform public.t1_ro_routes_by_date_v1('2030-01-15',20,0);raise exception 'FAIL missing session';exception when insufficient_privilege then null;end;end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000006","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000006"}',false);
do $$ begin if public.warehouse_t2_qa_list_contexts()::text not like '%ACTUAL-TWO%' or not exists(select 1 from public.products) or not public.is_active_user() then raise exception 'FAIL QA viewer legacy';end if;begin perform public.t1_ro_routes_by_date_v1('2030-01-15',20,0);raise exception 'FAIL QA viewer NET09';exception when insufficient_privilege then null;end;end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000005","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000005"}',false);
do $$ begin if (select count(*) from public.routes)<400 or not exists(select 1 from public.purchase_orders where financial_amount=123.45) then raise exception 'FAIL existing administrator access changed';end if;begin perform public.t1_ro_routes_by_date_v1('2030-01-15',20,0);raise exception 'FAIL admin access';exception when insufficient_privilege then null;end;end $$;
reset role;
set role anon;
do $$ begin begin perform public.t1_ro_routes_by_date_v1('2030-01-15',20,0);raise exception 'FAIL anon execute';exception when insufficient_privilege then null;end;end $$;
reset role;
reset session authorization;
-- Un rol SQL directo no debe poder hacerse pasar por la sesión verificada de PostgREST.
set session authorization authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000001"}',false);
do $$ begin begin perform public.t1_ro_routes_by_date_v1('2030-01-15',20,0);raise exception 'FAIL direct claim spoof';exception when insufficient_privilege then null;end;end $$;
reset session authorization;
do $$ begin if not (select routes=(select md5(string_agg(to_jsonb(x)::text,'|' order by id)) from public.routes x) and orders=(select md5(string_agg(to_jsonb(x)::text,'|' order by id)) from public.purchase_orders x) and items=(select md5(string_agg(to_jsonb(x)::text,'|' order by id)) from public.purchase_order_items x) and lines=(select md5(string_agg(to_jsonb(x)::text,'|' order by id)) from public.route_lines x) and grants=(select md5(string_agg(to_jsonb(x)::text,'|' order by profile_id,route_id)) from net09_t1_private.route_grants x) from before_state) then raise exception 'FAIL write observed';end if;end $$;
select 'NET09 SQL local access and projection PASS' as result;
