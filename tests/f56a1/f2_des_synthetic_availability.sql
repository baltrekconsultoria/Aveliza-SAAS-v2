-- SYNTHETIC-ONLY source/receipt/availability tests. Never run against a shared database.
\set ON_ERROR_STOP on
truncate f2_eval_private.session_current,f2_eval_private.session_history,f2_eval_private.receipts,public.results;
delete from f2_eval_private.des_close_requests where owner='70000000-0000-4000-8000-000000000002';
update f2_eval_private.actor_scope set revoked_at=null,expires_at=now()+interval '1 hour';
update f2_eval_private.day_members set revoked_at=null,expires_at=now()+interval '1 hour';
update f2_eval_private.order_limits set expires_at=now()+interval '1 hour';
insert into t2.inventory_buckets(id,scope_id,location_id,zone,lot_ref,product_ref,unit,physical_qty,reserved_qty) values
 ('b1000000-0000-4000-8000-000000000001','SYNTHETIC_QA','QA','STOCK','synthetic-1','PRODUCT-QA','JABAS',10,4),
 ('b1000000-0000-4000-8000-000000000002','SYNTHETIC_QA','QA','STOCK','synthetic-2','PRODUCT-QA','JABAS',5,0),
 ('b1000000-0000-4000-8000-000000000003','f2','QA','STOCK','production-blocked','PRODUCT-QA','JABAS',100,0);
insert into t2.inventory_arrivals(arrival_ref,bucket_id,lot_ref,created_by) values
 ('arrival-1','b1000000-0000-4000-8000-000000000001','synthetic-1','70000000-0000-4000-8000-000000000002'),
 ('arrival-2','b1000000-0000-4000-8000-000000000002','synthetic-2','70000000-0000-4000-8000-000000000002'),
 ('arrival-3','b1000000-0000-4000-8000-000000000003','production-blocked','70000000-0000-4000-8000-000000000002');
insert into t2.inventory_receipts(business_key,arrival_ref,bucket_id,quantity,received_by,request_key) values
 ('receipt-1','arrival-1','b1000000-0000-4000-8000-000000000001',12,'70000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000001'),
 ('receipt-2','arrival-2','b1000000-0000-4000-8000-000000000002',5,'70000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000002'),
 ('receipt-3','arrival-3','b1000000-0000-4000-8000-000000000003',100,'70000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000003');
insert into f2_eval_private.des_excess_sources(id,owner,day,site_id,assignment_id,origin_ref,bucket_id,receipt_key,product_ref) values
 ('e1000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000002','2026-12-01','5a000000-0000-4000-8000-000000000001','a','RECEPTION-QA-1','b1000000-0000-4000-8000-000000000001','receipt-1','PRODUCT-QA'),
 ('e1000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000002','2026-12-01','5a000000-0000-4000-8000-000000000001','a','RECEPTION-QA-2','b1000000-0000-4000-8000-000000000002','receipt-2','PRODUCT-QA'),
 ('e1000000-0000-4000-8000-000000000003','70000000-0000-4000-8000-000000000002','2026-12-01','5a000000-0000-4000-8000-000000000001','a','NOT-ACTIVATED','b1000000-0000-4000-8000-000000000003','receipt-3','PRODUCT-QA');
create or replace function public.des_avail_doc(cs jsonb,ann jsonb default '[]'::jsonb) returns jsonb language sql as $$select public.doc(array[public.plan('a','j','T2-A',3,2,1)],array['T2-A'],'["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001'),'captures',cs,'annulments',ann)$$;
grant execute on function public.des_avail_doc(jsonb,jsonb) to authenticated;
set session authorization authenticator;set role authenticated;
insert into public.results select '01_plan',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',3,2,1)],'{}','["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001')));
insert into public.results select '02_confirm',public.t_save(2,public.des_avail_doc('[]'));
begin;select public.t_claims(2);
do $$declare r jsonb;begin r:=public.f2_eval_excess_sources('2026-12-01','a');if jsonb_array_length(r)<>2 or exists(select 1 from jsonb_array_elements(r) x where x->>'originRef'='NOT-ACTIVATED') then raise exception 'DES_SOURCE_READ_SCOPE %',r;end if;end$$;commit;
insert into public.results select '03_base',public.t_save(2,public.des_avail_doc(jsonb_build_array(public.pes_capture('c1','a','T2-A')||jsonb_build_object('crates',3))));
insert into public.results select '04_no_source',public.t_save(2,public.des_avail_doc(jsonb_build_array(public.pes_capture('c1','a','T2-A')||jsonb_build_object('crates',3),public.pes_capture('c2','a','T2-A')||jsonb_build_object('crates',4,'excessReason','extra'))));
insert into public.results select '05_source1',public.t_save(2,public.des_avail_doc(jsonb_build_array(public.pes_capture('c1','a','T2-A')||jsonb_build_object('crates',3),public.pes_capture('c2','a','T2-A')||jsonb_build_object('crates',4,'excessReason','extra','excessSourceId','e1000000-0000-4000-8000-000000000001'))));
insert into public.results select '05b_replay',public.t_save(2,public.des_avail_doc(jsonb_build_array(public.pes_capture('c1','a','T2-A')||jsonb_build_object('crates',3),public.pes_capture('c2','a','T2-A')||jsonb_build_object('crates',4,'excessReason','extra','excessSourceId','e1000000-0000-4000-8000-000000000001'))));
insert into public.results select '06_insufficient',public.t_save(2,public.des_avail_doc(jsonb_build_array(public.pes_capture('c1','a','T2-A')||jsonb_build_object('crates',3),public.pes_capture('c2','a','T2-A')||jsonb_build_object('crates',4,'excessReason','extra','excessSourceId','e1000000-0000-4000-8000-000000000001'),public.pes_capture('c3','a','T2-A')||jsonb_build_object('crates',3,'excessReason','extra','excessSourceId','e1000000-0000-4000-8000-000000000001'))));
insert into public.results select '07_alternative',public.t_save(2,public.des_avail_doc(jsonb_build_array(public.pes_capture('c1','a','T2-A')||jsonb_build_object('crates',3),public.pes_capture('c2','a','T2-A')||jsonb_build_object('crates',4,'excessReason','extra','excessSourceId','e1000000-0000-4000-8000-000000000001'),public.pes_capture('c3','a','T2-A')||jsonb_build_object('crates',3,'excessReason','extra','excessSourceId','e1000000-0000-4000-8000-000000000002'))));
insert into public.results select '08_no_productive',public.t_save(2,public.des_avail_doc(jsonb_build_array(public.pes_capture('c1','a','T2-A')||jsonb_build_object('crates',3),public.pes_capture('c2','a','T2-A')||jsonb_build_object('crates',4,'excessReason','extra','excessSourceId','e1000000-0000-4000-8000-000000000001'),public.pes_capture('c3','a','T2-A')||jsonb_build_object('crates',3,'excessReason','extra','excessSourceId','e1000000-0000-4000-8000-000000000002'),public.pes_capture('c4','a','T2-A')||jsonb_build_object('excessReason','extra','excessSourceId','e1000000-0000-4000-8000-000000000003'))));
insert into public.results select '09_annul',public.t_save(2,public.des_avail_doc(jsonb_build_array(public.pes_capture('c1','a','T2-A')||jsonb_build_object('crates',3),public.pes_capture('c2','a','T2-A')||jsonb_build_object('crates',4,'excessReason','extra','excessSourceId','e1000000-0000-4000-8000-000000000001'),public.pes_capture('c3','a','T2-A')||jsonb_build_object('crates',3,'excessReason','extra','excessSourceId','e1000000-0000-4000-8000-000000000002')),jsonb_build_array(jsonb_build_object('captureId','c2','reason','lectura errónea','at','2026-12-01T12:00:00Z'))));
reset role;reset session authorization;
do $$declare got text;begin
 select string_agg(k||'='||v,' ' order by k) into got from public.results;
 if got<>'01_plan=OK 02_confirm=OK 03_base=OK 04_no_source=DES_EXCESS_AVAILABILITY_UNVERIFIED 05_source1=OK 05b_replay=OK 06_insufficient=DES_EXCESS_AVAILABILITY_UNVERIFIED 07_alternative=OK 08_no_productive=DES_EXCESS_AVAILABILITY_UNVERIFIED 09_annul=OK' then raise exception 'DES_AVAILABILITY_SETUP %',got;end if;
 if (select reserved_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000001')<>4 or (select reserved_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000002')<>3 then raise exception 'DES_AVAILABILITY_BALANCE';end if;
 if (select status from f2_eval_private.des_excess_claims where capture_id='c2')<>'released' or (select status from f2_eval_private.des_excess_claims where capture_id='c3')<>'reserved' then raise exception 'DES_AVAILABILITY_RELEASE';end if;
 raise notice 'DES_SYNTHETIC_AVAILABILITY_PASS';
end$$;
