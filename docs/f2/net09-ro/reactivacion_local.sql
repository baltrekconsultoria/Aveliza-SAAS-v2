-- Solo ensayo de recuperación en base desechable; no autoriza reactivar alojamiento.
\set ON_ERROR_STOP on
reset role;
set session authorization authenticator;
set role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000001"}',false);
do $$ begin
 begin perform public.t1_ro_routes_by_date_v1('2030-01-15',20,0);raise exception 'NET09_WRAPPER_NOT_DISABLED';exception when insufficient_privilege then null;end;
 begin perform net09_t1_private.list_routes('2030-01-15',20,0);raise exception 'NET09_PRIVATE_NOT_DISABLED';exception when insufficient_privilege then null;end;
end $$;
reset role;
reset session authorization;
set role postgres;
begin;
do $$ begin if current_user<>'postgres' or current_database()<>'net09_ro_disposable' or current_setting('net09.local_test',true) is distinct from 'yes' or inet_server_addr() is distinct from '127.0.0.1'::inet then raise exception 'NET09_LOCAL_ONLY';end if;end $$;
grant execute on function public.t1_ro_routes_by_date_v1(date,integer,integer),public.t1_ro_route_detail_v1(uuid,integer) to authenticated;
grant aveliza_net09_reader to current_user with set true, inherit false;
set local role aveliza_net09_reader;
grant execute on function net09_t1_private.list_routes(date,integer,integer),net09_t1_private.route_detail(uuid,integer) to authenticated;
set local role postgres;
grant aveliza_net09_reader to current_user with set false, inherit false;
commit;
reset role;
set session authorization authenticator;
set role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000001"}',false);
do $$ begin if jsonb_array_length(public.t1_ro_routes_by_date_v1('2030-01-15',20,0)->'items')<>20 then raise exception 'NET09_RECOVERY_FAILED';end if;end $$;
reset role;
reset session authorization;
select 'NET09 disable and recovery PASS' as result;
