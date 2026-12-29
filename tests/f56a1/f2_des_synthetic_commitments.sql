-- AVZ-INT-04: commitments to other orders, physical reservations and free balance. Synthetic only.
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
insert into public.results select '03_capture',public.t_save(2,public.des_avail_doc(jsonb_build_array(public.pes_capture('c1','a','T2-A')||jsonb_build_object('crates',3))));
reset role;reset session authorization;
create or replace function public.des_commit_list(who int) returns text language plpgsql as $$begin perform public.t_claims(who);return public.f2_eval_excess_sources('2026-12-01','a')::text;exception when others then return sqlerrm;end$$;
create or replace function public.des_commit_bind(who int,c text,s uuid) returns text language plpgsql as $$begin perform public.t_claims(who);return public.f2_eval_bind_synthetic_source('2026-12-01',c,s)::text;end$$;
grant execute on function public.des_commit_list(int),public.des_commit_bind(int,text,uuid) to authenticated;
create or replace function public.des_commit_free(want bigint,label text) returns void language plpgsql as $$declare got bigint;begin
 select (x->>'available')::bigint into got from jsonb_array_elements(public.des_commit_list(2)::jsonb) x where x->>'id'='e1000000-0000-4000-8000-000000000001';
 if coalesce(got,0)<>want then raise exception 'DES_COMMIT_%: available % want %',label,got,want;end if;end$$;
grant execute on function public.des_commit_free(bigint,text) to authenticated;
-- Bucket 1: 10 physical, 4 already reserved by others, 6 unreserved. Receipt 12.
set session authorization authenticator;set role authenticated;
select public.des_commit_free(6,'NO_COMMITMENT');
reset role;reset session authorization;
insert into f2_eval_private.des_source_commitments values('b1000000-0000-4000-8000-000000000001','other-order','g',4);
set session authorization authenticator;set role authenticated;
select public.des_commit_free(2,'OTHER_ORDER');
reset role;reset session authorization;
\set ON_ERROR_STOP off
-- Reserving 3 would leave 3 unreserved against 4 committed elsewhere.
set session authorization authenticator;set role authenticated;
select public.des_commit_bind(2,'c1','e1000000-0000-4000-8000-000000000001');
reset role;reset session authorization;
\set over :LAST_ERROR_MESSAGE
insert into f2_eval_private.des_source_commitments values('b1000000-0000-4000-8000-000000000001','too-much','x',3);
\set insert_over :LAST_ERROR_MESSAGE
insert into f2_eval_private.des_source_commitments values('b1000000-0000-4000-8000-000000000003','o','x',1);
\set productive :LAST_ERROR_MESSAGE
\set ON_ERROR_STOP on
select set_config('des.over',:'over',false),set_config('des.insert_over',:'insert_over',false),set_config('des.productive',:'productive',false);
do $$begin
 if current_setting('des.over')<>'DES_SOURCE_COMMITTED' or current_setting('des.insert_over')<>'DES_SOURCE_COMMITTED' or current_setting('des.productive')<>'DES_SOURCE_COMMITTED' then raise exception 'DES_COMMIT_REJECT % / % / %',current_setting('des.over'),current_setting('des.insert_over'),current_setting('des.productive');end if;
 if (select reserved_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000001')<>4 or exists(select 1 from f2_eval_private.des_synthetic_ordinary_sources) then raise exception 'DES_COMMIT_PARTIAL';end if;
end$$;
-- This line holds 3 of its own and another order 2: reserving its own 3 must not count them twice.
update f2_eval_private.des_source_commitments set quantity=2 where order_id='other-order';
insert into f2_eval_private.des_source_commitments values('b1000000-0000-4000-8000-000000000001','o','j',3);
set session authorization authenticator;set role authenticated;
select public.des_commit_free(1,'OWN_AND_OTHER');
reset role;reset session authorization;
set session authorization authenticator;set role authenticated;
select public.des_commit_bind(2,'c1','e1000000-0000-4000-8000-000000000001');
reset role;reset session authorization;
do $$begin
 if (select reserved_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000001')<>7 then raise exception 'DES_COMMIT_OWN_LINE';end if;
 if f2_eval_private.des_source_outstanding('b1000000-0000-4000-8000-000000000001')<>2 then raise exception 'DES_COMMIT_DOUBLE';end if;
end$$;
set session authorization authenticator;set role authenticated;
select public.des_commit_free(1,'AFTER_OWN_RESERVATION');
reset role;reset session authorization;
-- Annulment releases the physical reservation and the commitment of that line becomes outstanding again.
set session authorization authenticator;set role authenticated;
insert into public.results select '20_annul',public.t_save(2,public.des_avail_doc(jsonb_build_array(public.pes_capture('c1','a','T2-A')||jsonb_build_object('crates',3)),'[{"captureId":"c1","reason":"QA","at":"2026-12-01T12:00:00Z"}]'));
reset role;reset session authorization;
do $$begin
 if (select v from public.results where k='20_annul')<>'OK' then raise exception 'DES_COMMIT_ANNUL %',(select v from public.results where k='20_annul');end if;
 if (select reserved_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000001')<>4 or f2_eval_private.des_source_outstanding('b1000000-0000-4000-8000-000000000001')<>5 then raise exception 'DES_COMMIT_RELEASE';end if;
end$$;
set session authorization authenticator;set role authenticated;
select public.des_commit_free(1,'AFTER_ANNUL');
reset role;reset session authorization;
delete from f2_eval_private.des_source_commitments;
set session authorization authenticator;set role authenticated;
select public.des_commit_free(6,'CLEARED');
reset role;reset session authorization;
do $$begin raise notice 'DES_SOURCE_COMMITMENT_PASS';end$$;
