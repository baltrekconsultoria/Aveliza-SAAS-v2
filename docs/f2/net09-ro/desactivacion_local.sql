-- Ensayo de desactivación; adaptar y autorizar expresamente antes de cualquier uso alojado.
begin;
do $$ begin
 if current_user <> 'postgres' or current_database() <> 'net09_ro_disposable'
    or current_setting('net09.local_test',true) is distinct from 'yes'
    or inet_server_addr() is distinct from '127.0.0.1'::inet then raise exception 'NET09_LOCAL_ONLY'; end if;
end $$;
revoke execute on function public.t1_ro_routes_by_date_v1(date,integer,integer) from authenticated;
revoke execute on function public.t1_ro_route_detail_v1(uuid,integer) from authenticated;
grant aveliza_net09_reader to current_user with set true, inherit false;
set local role aveliza_net09_reader;
revoke execute on function net09_t1_private.list_routes(date,integer,integer) from authenticated;
revoke execute on function net09_t1_private.route_detail(uuid,integer) from authenticated;
set local role postgres;
grant aveliza_net09_reader to current_user with set false, inherit false;
do $$ begin
 if has_function_privilege('authenticated','public.t1_ro_routes_by_date_v1(date,integer,integer)','EXECUTE')
 or has_function_privilege('authenticated','public.t1_ro_route_detail_v1(uuid,integer)','EXECUTE')
 or has_function_privilege('authenticated','net09_t1_private.list_routes(date,integer,integer)','EXECUTE')
 or has_function_privilege('authenticated','net09_t1_private.route_detail(uuid,integer)','EXECUTE')
 or not exists(select 1 from net09_t1_private.route_grants)
 then raise exception 'NET09_DEACTIVATION_FAILED'; end if;
end $$;
commit;
