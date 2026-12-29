-- Run after the existing f2_truck_confirmation.sql fixture on its disposable database.
\set ON_ERROR_STOP on
\ir ../../supabase/candidates/20261219100000_f2_evaluation_confirmed_capture.sql
truncate f2_eval_private.session_current, f2_eval_private.session_history, f2_eval_private.receipts, public.results;
-- Synthetic fixture references may have expired while other checks ran.
update f2_eval_private.order_limits set expires_at=now()+interval '1 hour';
update f2_eval_private.actor_scope set expires_at=now()+interval '1 hour';
update f2_eval_private.day_members set expires_at=now()+interval '1 hour';
update f2_eval_private.supervisor_scope set expires_at=now()+interval '1 hour';
create function public.pes_capture(id text,assignment text,truck text,order_id text default 'o',line_id text default 'j') returns jsonb
language sql as $$ select jsonb_build_object('id',id,'assignmentId',assignment,'trailer',truck,'orderId',order_id,'lineId',line_id,'crates',1,'source','simulator') $$;
grant execute on function public.pes_capture(text,text,text,text,text) to authenticated;
create function public.pes_load(who int) returns text language plpgsql as $$begin perform public.t_claims(who);return public.f2_eval_session_load('2026-12-01')->'payload'->'captures'->0->>'id';end$$;
grant execute on function public.pes_load(int) to authenticated;
set session authorization authenticator; set role authenticated;
-- Actor 2 owns a shared day with actor 7; confirmation and capture must be separate saves.
insert into public.results select '01_borrador',public.t_save(2,public.doc(array[public.plan('a','j','PES',3,2,1)],'{}','["PES"]'));
insert into public.results select '02_no_confirmado',public.t_save(2,public.doc(array[public.plan('a','j','PES',3,2,1)],'{}','["PES"]')||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('c1','a','PES'))));
insert into public.results select '03_misma_transaccion',public.t_save(2,public.doc(array[public.plan('a','j','PES',3,2,1)],array['PES'],'["PES"]')||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('c1','a','PES'))));
insert into public.results select '04_confirma',public.t_save(2,public.doc(array[public.plan('a','j','PES',3,2,1)],array['PES'],'["PES"]'));
insert into public.results select '05_camion_distinto',public.t_save(2,public.doc(array[public.plan('a','j','PES',3,2,1)],array['PES'],'["PES"]')||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('c1','a','OTRO'))));
insert into public.results select '06_linea_distinta',public.t_save(2,public.doc(array[public.plan('a','j','PES',3,2,1)],array['PES'],'["PES"]')||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('c1','a','PES','o','g'))));
insert into public.results select '06b_pedido_distinto',public.t_save(2,public.doc(array[public.plan('a','j','PES',3,2,1)],array['PES'],'["PES"]')||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('c1','a','PES','otro','j'))));
insert into public.results select '07_inexistente',public.t_save(2,public.doc(array[public.plan('a','j','PES',3,2,1)],array['PES'],'["PES"]')||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('c1','none','PES'))));
insert into public.results select '08_otro_operador',public.t_save(7,public.doc(array[public.plan('a','j','PES',3,2,1)],array['PES'],'["PES"]')||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('c1','a','PES'))));
insert into public.results select '09_cambio_plan',public.t_save(7,public.doc(array[public.plan('a','j','PES',2,1,1)],array['PES'],'["PES"]')||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('c1','a','PES'))));
insert into public.results select '10_recarga',public.pes_load(7);
insert into public.results select '11_otra_sede',public.t_save(5,public.doc(array[public.plan('a','j','PES',3,2,1)],array['PES'],'["PES"]')||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('c1','a','PES'))));
reset role; reset session authorization;
update f2_eval_private.day_members set revoked_at=now() where actor='70000000-0000-4000-8000-000000000007' and day='2026-12-01';
set session authorization authenticator; set role authenticated;
insert into public.results select '12_revocado',public.t_save(7,public.doc(array[public.plan('a','j','PES',3,2,1)],array['PES'],'["PES"]')||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('c1','a','PES'))));
insert into public.results select '13_otra_jornada',public.t_save(8,public.doc(array[public.plan('a','j','PES',3,2,1)],array['PES'],'["PES"]')||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('c1','a','PES'))));
reset role; reset session authorization;
update f2_eval_private.day_members set revoked_at=null where actor='70000000-0000-4000-8000-000000000007' and day='2026-12-01';
do $$declare got text; begin
 select string_agg(k||'='||v,' ' order by k collate "C") into got from public.results;
 if got is distinct from '01_borrador=OK 02_no_confirmado=EVAL_CAPTURE_NOT_CONFIRMED 03_misma_transaccion=EVAL_CAPTURE_NOT_CONFIRMED 04_confirma=OK 05_camion_distinto=EVAL_CAPTURE_NOT_CONFIRMED 06_linea_distinta=EVAL_CAPTURE_LINK 06b_pedido_distinto=EVAL_DENIED 07_inexistente=EVAL_CAPTURE_LINK 08_otro_operador=OK 09_cambio_plan=EVAL_CAPTURED_PLAN_LOCKED 10_recarga=c1 11_otra_sede=EVAL_CAPTURE_DENIED 12_revocado=EVAL_CAPTURE_DENIED 13_otra_jornada=EVAL_DENIED' then raise exception 'PES_CAPTURE_FAIL %',got; end if;
 raise notice 'PES_CAPTURE_PASS %',got;
end$$;
