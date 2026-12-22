-- One capture spans ordinary and excess portions; both are reserved and annulled independently.
\set ON_ERROR_STOP on
truncate f2_eval_private.session_current,f2_eval_private.session_history,f2_eval_private.receipts,public.results;
delete from f2_eval_private.des_synthetic_ordinary_sources;delete from f2_eval_private.des_excess_claims;
update t2.inventory_buckets set physical_qty=10,reserved_qty=4 where id='b1000000-0000-4000-8000-000000000001';
set session authorization authenticator;set role authenticated;
insert into public.results select '01_plan',public.t_save(2,public.doc(array[public.plan('a','j','T2-A',3,2,1)],'{}','["T2-A"]')||jsonb_build_object('trailerVehicles',jsonb_build_object('T2-A','t2:90000000-0000-4000-8000-000000000001')));
insert into public.results select '02_confirm',public.t_save(2,public.des_avail_doc('[]'));
insert into public.results select '03_capture',public.t_save(2,public.des_avail_doc(jsonb_build_array(public.pes_capture('split1','a','T2-A')||jsonb_build_object('crates',2))));
insert into public.results select '04_split',public.t_save(2,public.des_avail_doc(jsonb_build_array(public.pes_capture('split1','a','T2-A')||jsonb_build_object('crates',2),public.pes_capture('split2','a','T2-A')||jsonb_build_object('crates',2,'excessReason','QA','excessSourceId','e1000000-0000-4000-8000-000000000001'))));
insert into public.results select '05_bind_split',public.des_test_bind(2,'split2','e1000000-0000-4000-8000-000000000001');
insert into public.results select '06_bind_base',public.des_test_bind(2,'split1','e1000000-0000-4000-8000-000000000001');
reset role;reset session authorization;
do $$begin
 if (select v::jsonb->>'quantity' from public.results where k='05_bind_split')<>'1' or (select v::jsonb->>'quantity' from public.results where k='06_bind_base')<>'2' or (select quantity from f2_eval_private.des_excess_claims where capture_id='split2')<>1 or (select reserved_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000001')<>8 then raise exception 'DES_TEST_SPLIT_RESERVE %',(select string_agg(k||'='||v,' ') from public.results);end if;
end$$;
set session authorization authenticator;set role authenticated;
insert into public.results select '07_annul',public.des_test_annul(2,'split2');
reset role;reset session authorization;
do $$begin if (select v from public.results where k='07_annul')<>'OK' or (select status from f2_eval_private.des_excess_claims where capture_id='split2')<>'released' or (select status from f2_eval_private.des_synthetic_ordinary_sources where capture_id='split2')<>'released' or (select reserved_qty from t2.inventory_buckets where id='b1000000-0000-4000-8000-000000000001')<>6 then raise exception 'DES_TEST_SPLIT_RELEASE %',(select v from public.results where k='07_annul');end if;raise notice 'DES_ORDINARY_SPLIT_PASS';end$$;
