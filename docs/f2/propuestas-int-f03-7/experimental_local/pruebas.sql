-- INT-F03.7A.1: solo sesión de prototipo desechable. Requiere prototipo.sql antes.
\set ON_ERROR_STOP on
insert into qa_actor values ('00000000-0000-4000-8000-000000000001',true,true),('00000000-0000-4000-8000-000000000002',false,true),('00000000-0000-4000-8000-000000000003',true,false),('00000000-0000-4000-8000-000000000004',true,true);
insert into qa_order values ('10000000-0000-4000-8000-000000000001','PC-QA','scheduled',1,0,'FINANCIAL-PRIVATE'),('10000000-0000-4000-8000-000000000002','PC-OTHER','scheduled',9,9,'OTHER-SECRET'),('10000000-0000-4000-8000-000000000003','PC-NOVER','scheduled',null,null,null);
insert into qa_route
select md5('route-'||n)::uuid, case when n<=21 then date '2030-01-15' when n<=222 then date '2030-01-16' when n<=242 then date '2030-01-17' else date '2030-01-18' end,
 n, timestamptz '2030-01-01 00:00:00+00','R-QA-'||n,'scheduled',1,'10000000-0000-4000-8000-000000000001','Proveedor ficticio',case when n=1 then md5('vehicle-synthetic')::uuid else null end,case when n=1 then 'U-QA' else null end,null,null,1,'GEO-PRIVATE'
from generate_series(1,442) n;
update qa_route set order_id='10000000-0000-4000-8000-000000000003',source_version=null,version=null where id=md5('route-3')::uuid;
insert into qa_access select '00000000-0000-4000-8000-000000000001',id from qa_route;
insert into qa_route values (md5('outside')::uuid,date '2030-01-15',500,'2030-01-01 UTC','R-PRIVATE','scheduled',1,'10000000-0000-4000-8000-000000000002','PROVEEDOR-PRIVADO',null,null,null,null,1,'GEO-PRIVATE');
insert into qa_access values ('00000000-0000-4000-8000-000000000004',md5('outside')::uuid);
insert into qa_line select md5('line-'||n)::uuid,md5('route-1')::uuid,n,'P-QA','Producto ficticio',case when n=1 then 0 else 2 end,0,case when n=1 then 10.375 when n=2 then null else 0 end,999 from generate_series(1,51) n;
insert into qa_line values (md5('private-line')::uuid,md5('outside')::uuid,1,'PRIVATE','PRODUCTO-PRIVADO',7,0,2,1000);
create function pg_temp.must(p_condition boolean,p_label text) returns void language plpgsql as $$ begin if p_condition is not true then raise exception 'FAIL: %',p_label; end if; end $$;
create function pg_temp.must_fail(p_sql text,p_message text) returns void language plpgsql as $$
declare got text; begin begin execute p_sql; exception when others then get stacked diagnostics got=message_text; end; if got is distinct from p_message then raise exception 'FAIL expected %, got %',p_message,got; end if; end $$;
create temporary table qa_before as select
 (select md5(string_agg(to_jsonb(x)::text,'|' order by id)) from qa_actor x) actors,
 (select md5(string_agg(to_jsonb(x)::text,'|' order by id)) from qa_order x) orders,
 (select md5(string_agg(to_jsonb(x)::text,'|' order by id)) from qa_route x) routes,
 (select md5(string_agg(to_jsonb(x)::text,'|' order by actor_id,route_id)) from qa_access x) access,
 (select md5(string_agg(to_jsonb(x)::text,'|' order by id)) from qa_line x) lines;
select pg_temp.must_fail($q$select pg_temp.qa_list(null,'2030-01-15',20,0)$q$,'qa.denied');
select pg_temp.must_fail($q$select pg_temp.qa_detail(null,md5('route-1')::uuid,50)$q$,'qa.denied');
select pg_temp.must_fail($q$select pg_temp.qa_detail('00000000-0000-4000-8000-000000000004',md5('route-1')::uuid,50)$q$,'qa.not_found');
select pg_temp.must_fail($q$select pg_temp.qa_list('00000000-0000-4000-8000-000000000002','2030-01-15',20,0)$q$,'qa.denied');
select pg_temp.must_fail($q$select pg_temp.qa_list('00000000-0000-4000-8000-000000000003','2030-01-15',20,0)$q$,'qa.denied');
select pg_temp.must_fail($q$select pg_temp.qa_detail('00000000-0000-4000-8000-000000000001',md5('outside')::uuid,50)$q$,'qa.not_found');
select pg_temp.must_fail($q$select pg_temp.qa_detail('00000000-0000-4000-8000-000000000001',md5('missing')::uuid,50)$q$,'qa.not_found');
select pg_temp.must_fail($q$select pg_temp.qa_list('00000000-0000-4000-8000-000000000001',null,20,0)$q$,'qa.invalid');
select pg_temp.must_fail($q$select pg_temp.qa_list('00000000-0000-4000-8000-000000000001','2030-01-15',null,0)$q$,'qa.invalid');
select pg_temp.must_fail($q$select pg_temp.qa_list('00000000-0000-4000-8000-000000000001','2030-01-15',20,null)$q$,'qa.invalid');
select pg_temp.must_fail($q$select pg_temp.qa_list('00000000-0000-4000-8000-000000000001','2030-01-15',20,200)$q$,'qa.invalid');
select pg_temp.must_fail($q$select pg_temp.qa_list('00000000-0000-4000-8000-000000000001','2030-01-15',20,-20)$q$,'qa.invalid');
select pg_temp.must_fail($q$select pg_temp.qa_list('00000000-0000-4000-8000-000000000001','2030-01-15',20,19)$q$,'qa.invalid');
select pg_temp.must_fail($q$select pg_temp.qa_list('00000000-0000-4000-8000-000000000001','2030-01-15',19,0)$q$,'qa.invalid');
select pg_temp.must_fail($q$select pg_temp.qa_detail('00000000-0000-4000-8000-000000000001',null,50)$q$,'qa.invalid');
select pg_temp.must_fail($q$select pg_temp.qa_detail('00000000-0000-4000-8000-000000000001',md5('route-1')::uuid,null)$q$,'qa.invalid');
do $$
declare a uuid:='00000000-0000-4000-8000-000000000001'; p jsonb; d jsonb; expected text[];
begin
 p:=pg_temp.qa_list(a,'2030-01-17',20,0);perform pg_temp.must(jsonb_array_length(p->'items')=20 and (p->>'hasMore')::boolean=false,'20 rutas');
 p:=pg_temp.qa_list(a,'2030-01-15',20,0);perform pg_temp.must(jsonb_array_length(p->'items')=20 and (p->>'hasMore')::boolean=true and (p->>'navigationLimitReached')::boolean=false,'21 rutas');
 p:=pg_temp.qa_list(a,'2030-01-18',20,180);perform pg_temp.must(jsonb_array_length(p->'items')=20 and (p->>'hasMore')::boolean=false and (p->>'navigationLimitReached')::boolean=false,'offset 180 sin más');
 p:=pg_temp.qa_list(a,'2030-01-16',20,180);perform pg_temp.must(jsonb_array_length(p->'items')=20 and (p->>'hasMore')::boolean=true and (p->>'navigationLimitReached')::boolean=true,'offset 180 con más');
 p:=pg_temp.qa_list(a,'2030-01-15',20,20);perform pg_temp.must(jsonb_array_length(p->'items')=1 and (p->>'hasMore')::boolean=false,'última página');
 select array_agg(k order by k) into expected from jsonb_object_keys(p) k;perform pg_temp.must(expected=array['hasMore','items','limit','navigationLimitReached','offset'],'claves página');
 select array_agg(k order by k) into expected from jsonb_object_keys(p->'items'->0) k;perform pg_temp.must(expected=array['code','date','id','plate','purchaseCode','status','vehicleCode','vehicleId','version'],'claves ruta');
 d:=pg_temp.qa_detail(a,md5('route-3')::uuid,50);perform pg_temp.must(jsonb_array_length(d->'lines')=0 and not (d->>'linesHasMore')::boolean,'0 líneas');perform pg_temp.must(d->'commercialVersion'='null'::jsonb and d->'syncedCommercialVersion'='null'::jsonb and d->'sourceCommercialVersion'='null'::jsonb and d->'version'='null'::jsonb,'versiones nulas');
 d:=pg_temp.qa_detail(a,md5('route-1')::uuid,50);perform pg_temp.must(jsonb_array_length(d->'lines')=50 and (d->>'linesHasMore')::boolean=true,'51 líneas');
 perform pg_temp.must(d->'lines'->0->>'density'='10.375' and d->'lines'->0->>'assigned'='0' and d->'lines'->0->>'actual'='0' and d->'lines'->1->'density'='null'::jsonb,'decimal cero nulo');
 perform pg_temp.must(d->>'vehicleCode'='U-QA' and d->>'vehicleId'=md5('vehicle-synthetic')::uuid::text,'identidad unidad');
 perform pg_temp.must(d->>'commercialVersion'='1' and d->>'syncedCommercialVersion'='0' and d->>'sourceCommercialVersion'='1','versiones');
 perform pg_temp.must(d->>'purchaseCode'='PC-QA' and d::text not like '%PRIVADO%' and d::text not like '%PRIVATE%' and d::text not like '%SECRET%','join autorizado y proyección');
 select array_agg(k order by k) into expected from jsonb_object_keys(d) k;perform pg_temp.must(expected=array['code','commercialVersion','id','lines','linesHasMore','plate','purchaseCode','purchaseStatus','sourceCommercialVersion','status','supplier','syncedCommercialVersion','trailer','vehicleCode','vehicleId','version'],'claves detalle');
 select array_agg(k order by k) into expected from jsonb_object_keys(d->'lines'->0) k;perform pg_temp.must(expected=array['actual','assigned','density','id','product','productCode'],'claves línea');
 perform pg_temp.must((select bool_and(provolatile='s') from pg_proc where oid in ('pg_temp.qa_list(uuid,date,integer,integer)'::regprocedure,'pg_temp.qa_detail(uuid,uuid,integer)'::regprocedure)),'funciones STABLE');
end $$;
-- Un segundo recurso sintético con exactamente 50 líneas, para probar hasMore=false.
insert into qa_line select md5('line50-'||n)::uuid,md5('route-2')::uuid,n,'P-QA','Producto ficticio',1,0,1,null from generate_series(1,50) n;
select pg_temp.must(not (pg_temp.qa_detail('00000000-0000-4000-8000-000000000001',md5('route-2')::uuid,50)->>'linesHasMore')::boolean,'50 líneas');
delete from qa_line where route_id=md5('route-2')::uuid;
select pg_temp.must((select actors=(select md5(string_agg(to_jsonb(x)::text,'|' order by id)) from qa_actor x) and orders=(select md5(string_agg(to_jsonb(x)::text,'|' order by id)) from qa_order x) and routes=(select md5(string_agg(to_jsonb(x)::text,'|' order by id)) from qa_route x) and access=(select md5(string_agg(to_jsonb(x)::text,'|' order by actor_id,route_id)) from qa_access x) and lines=(select md5(string_agg(to_jsonb(x)::text,'|' order by id)) from qa_line x) from qa_before),'sin mutaciones de lectura');
select 'INT-F03.7A.1 SQL experimental PASS' as resultado;
rollback;
