-- Synthetic-only: linked origin and alternate received source; route reader is a local test stub.
\set ON_ERROR_STOP on
truncate f2_eval_private.session_current,f2_eval_private.session_history,f2_eval_private.receipts,public.results;
delete from f2_eval_private.des_excess_claims;
update t2.inventory_buckets set reserved_qty=case when id='b1000000-0000-4000-8000-000000000001' then 4 else 0 end where scope_id='SYNTHETIC_QA';
update f2_eval_private.des_excess_sources set plan_origin_id='or1' where id='e1000000-0000-4000-8000-000000000001';
delete from net09_t1_private.route_grants where route_id='a3000000-0000-4000-8000-000000000001';
delete from public.route_lines where route_id='a3000000-0000-4000-8000-000000000001';
delete from public.routes where id='a3000000-0000-4000-8000-000000000001';
insert into public.routes(id,purchase_order_id,supplier_name_snapshot) values('a3000000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000001','QA');
insert into public.route_lines(id,route_id) values('a5000000-0000-4000-8000-000000000001','a3000000-0000-4000-8000-000000000001');
insert into net09_t1_private.route_grants(profile_id,route_id,purchase_order_id) values('70000000-0000-4000-8000-000000000002','a3000000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000001');
create or replace function net09_t1_private.route_supply(p_route_id uuid,p_line_limit integer) returns jsonb language sql stable security definer set search_path='' as $$ select jsonb_build_object('destinationId','9f014d6e-6291-42af-881d-5c583944a275','routeStatus','scheduled','routeVersion',1,'lines',jsonb_build_array(jsonb_build_object('routeLineId','a5000000-0000-4000-8000-000000000001'))) $$;
create or replace function public.des_origin_doc(cs jsonb) returns jsonb language sql as $$select public.doc(array[public.plan('a','j','T2-A',3,2,1)],array['T2-A'],'["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001'),'captures',cs,'origins',jsonb_build_array(jsonb_build_object('id','or1','assignmentId','a','rowId','a5000000-0000-4000-8000-000000000001','routeId','a3000000-0000-4000-8000-000000000001','route','QA','supplier','QA','product','PRODUCT-QA','crates',3,'male',2,'female',1,'routeVersion',1)))$$;
grant execute on function public.des_origin_doc(jsonb) to authenticated;
set session authorization authenticator;set role authenticated;
insert into public.results select '01_plan',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',3,2,1)],'{}','["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001')));
insert into public.results select '02_confirm',public.t_save(2,public.des_origin_doc('[]'));
insert into public.results select '03_base',public.t_save(2,public.des_origin_doc(jsonb_build_array(public.pes_capture('c1','a','T2-A')||jsonb_build_object('crates',3,'originId','or1'))));
insert into public.results select '04_same_origin',public.t_save(2,public.des_origin_doc(jsonb_build_array(public.pes_capture('c1','a','T2-A')||jsonb_build_object('crates',3,'originId','or1'),public.pes_capture('c2','a','T2-A')||jsonb_build_object('crates',2,'originId','or1','excessReason','suficiente','excessSourceId','e1000000-0000-4000-8000-000000000001'))));
insert into public.results select '05_wrong_origin',public.t_save(2,public.des_origin_doc(jsonb_build_array(public.pes_capture('c1','a','T2-A')||jsonb_build_object('crates',3,'originId','or1'),public.pes_capture('c2','a','T2-A')||jsonb_build_object('crates',2,'originId','or1','excessReason','suficiente','excessSourceId','e1000000-0000-4000-8000-000000000001'),public.pes_capture('c3','a','T2-A')||jsonb_build_object('originId','or1','excessReason','otro','excessSourceId','e1000000-0000-4000-8000-000000000002'))));
insert into public.results select '06_alternate',public.t_save(2,public.des_origin_doc(jsonb_build_array(public.pes_capture('c1','a','T2-A')||jsonb_build_object('crates',3,'originId','or1'),public.pes_capture('c2','a','T2-A')||jsonb_build_object('crates',2,'originId','or1','excessReason','suficiente','excessSourceId','e1000000-0000-4000-8000-000000000001'),public.pes_capture('c3','a','T2-A')||jsonb_build_object('crates',2,'excessReason','otro','excessSourceId','e1000000-0000-4000-8000-000000000002'))));
insert into public.results select '07_reload_save',public.t_save(2,public.des_origin_doc(jsonb_build_array(public.pes_capture('c1','a','T2-A')||jsonb_build_object('crates',3,'originId','or1'),public.pes_capture('c2','a','T2-A')||jsonb_build_object('crates',2,'originId','or1','excessReason','suficiente','excessSourceId','e1000000-0000-4000-8000-000000000001'),public.pes_capture('c3','a','T2-A')||jsonb_build_object('crates',2,'excessReason','otro','excessSourceId','e1000000-0000-4000-8000-000000000002'))));
reset role;reset session authorization;
do $$declare got text;begin select string_agg(k||'='||v,' ' order by k) into got from public.results;
 if got<>'01_plan=OK 02_confirm=OK 03_base=OK 04_same_origin=OK 05_wrong_origin=DES_EXCESS_AVAILABILITY_UNVERIFIED 06_alternate=OK 07_reload_save=OK' then raise exception 'DES_ORIGIN_AVAILABILITY %',got;end if;
 if (select count(*) from f2_eval_private.des_excess_claims where status='reserved')<>2 then raise exception 'DES_ORIGIN_DUPLICATE_RESERVATION';end if;
 raise notice 'DES_ORIGIN_AVAILABILITY_PASS';end$$;
