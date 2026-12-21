-- Synthetic legacy snapshot, with no confirmed truck, on the existing disposable fixture.
\set ON_ERROR_STOP on
reset role; reset session authorization;
truncate f2_eval_private.session_current, f2_eval_private.session_history, f2_eval_private.receipts, public.results;
alter table f2_eval_private.session_current disable trigger user;
insert into f2_eval_private.session_current(actor,day,revision,payload)
values('70000000-0000-4000-8000-000000000002','2026-12-01',1,
 public.doc(array[public.plan('a','j','PES',3,2,1)],'{}','["PES"]')||
 jsonb_build_object('captures',jsonb_build_array(public.pes_capture('old','a','PES'))));
alter table f2_eval_private.session_current enable trigger user;
set session authorization authenticator;set role authenticated;
insert into public.results select '01_legacy_sin_cambios',public.t_save(2,public.doc(array[public.plan('a','j','PES',3,2,1)],'{}','["PES"]')||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('old','a','PES'))));
insert into public.results select '02_nueva_sin_confirmar',public.t_save(2,public.doc(array[public.plan('a','j','PES',3,2,1)],'{}','["PES"]')||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('old','a','PES'),public.pes_capture('new','a','PES'))));
insert into public.results select '03_alterar_historica',public.t_save(2,public.doc(array[public.plan('a','j','PES',3,2,1)],'{}','["PES"]')||jsonb_build_object('captures',jsonb_build_array(public.pes_capture('old','a','OTRO'))));
reset role;reset session authorization;
do $$declare got text;begin
 select string_agg(k||'='||v,' ' order by k collate "C") into got from public.results;
 if got is distinct from '01_legacy_sin_cambios=OK 02_nueva_sin_confirmar=EVAL_CAPTURE_NOT_CONFIRMED 03_alterar_historica=EVAL_CAPTURE_IMMUTABLE' then raise exception 'PES_LEGACY_FAIL %',got;end if;
 raise notice 'PES_LEGACY_PASS %',got;
end$$;
