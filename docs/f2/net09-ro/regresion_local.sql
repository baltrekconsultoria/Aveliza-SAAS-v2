-- Regresión del cuerpo QA versionado tras retirar NET-09, en fixture aislada.
\set ON_ERROR_STOP on
set session authorization authenticator;
set role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000006","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000006"}',false);
do $$ begin
 if public.warehouse_t2_qa_list_contexts()::text not like '%ACTUAL-TWO%' then raise exception 'FAIL QA legacy after rollback';end if;
 if to_regprocedure('public.t1_ro_routes_by_date_v1(date,integer,integer)') is not null then raise exception 'FAIL wrapper remains';end if;
end $$;
reset role;
reset session authorization;
select 'NET09 legacy function after rollback PASS' as result;
