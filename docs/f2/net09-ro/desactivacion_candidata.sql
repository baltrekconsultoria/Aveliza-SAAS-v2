-- REVISIÓN: no ejecutar sin autorización; conserva aislamiento y concesiones.
begin;
do $$ begin
 if current_user <> 'postgres' or current_database() <> 'postgres' or to_regclass('net09_t1_private.route_grants') is null or to_regprocedure('public.t1_ro_routes_by_date_v1(date,integer,integer)') is null or to_regprocedure('public.t1_ro_route_detail_v1(uuid,integer)') is null then raise exception 'NET09_SWITCH_PRECONDITION';end if;
end $$;
revoke execute on function public.t1_ro_routes_by_date_v1(date,integer,integer) from authenticated;
revoke execute on function public.t1_ro_route_detail_v1(uuid,integer) from authenticated;
grant aveliza_net09_reader to current_user with set true, inherit false;
set local role aveliza_net09_reader;
revoke execute on function net09_t1_private.list_routes(date,integer,integer) from authenticated;
revoke execute on function net09_t1_private.route_detail(uuid,integer) from authenticated;
set local role postgres;
grant aveliza_net09_reader to current_user with set false, inherit false;
do $$ begin if has_function_privilege('authenticated','public.t1_ro_routes_by_date_v1(date,integer,integer)','EXECUTE') or has_function_privilege('authenticated','public.t1_ro_route_detail_v1(uuid,integer)','EXECUTE') or has_function_privilege('authenticated','net09_t1_private.list_routes(date,integer,integer)','EXECUTE') or has_function_privilege('authenticated','net09_t1_private.route_detail(uuid,integer)','EXECUTE') then raise exception 'NET09_DISABLE_FAILED';end if;end $$;
commit;
