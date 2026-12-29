-- Auditoría aislada: cuerpo de hosted_session_eligible obtenido por catálogo
-- de solo lectura; no despliega ni crea el piloto alojado.
\set ON_ERROR_STOP on
do $$ begin if current_database()<>'net09_ro_disposable' or current_setting('net09.local_test',true) is distinct from 'yes' or inet_server_addr() is distinct from '127.0.0.1'::inet then raise exception 'NET09_LOCAL_ONLY';end if;end $$;
begin;
create role aveliza_t2_pilot_rw nologin;
create schema t2_inventory_qa;
create function t2_inventory_qa.hosted_session_eligible(p_actor uuid,p_session uuid) returns boolean language sql security definer set search_path='' as $function$
 SELECT session_user='aveliza_t2_pilot_rw'
 AND p_actor IS NOT NULL AND p_session IS NOT NULL
 AND EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=p_session AND s.user_id=p_actor AND (s.not_after IS NULL OR s.not_after>clock_timestamp()))
 AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=p_actor AND p.is_active AND p.role::text='administrator')
$function$;
alter function t2_inventory_qa.hosted_session_eligible(uuid,uuid) owner to postgres;
do $$ begin if md5(pg_get_functiondef('t2_inventory_qa.hosted_session_eligible(uuid,uuid)'::regprocedure)) is distinct from '2eb76001a4c0afdf772c7b8c90fb540e' then raise exception 'F3C2_TRAINING_FUNCTION_DRIFT';end if;end $$;
grant usage on schema t2_inventory_qa to aveliza_t2_pilot_rw;
grant execute on function t2_inventory_qa.hosted_session_eligible(uuid,uuid) to aveliza_t2_pilot_rw;
insert into auth.users(id) values('00000000-0000-4000-8000-000000000011'),('00000000-0000-4000-8000-000000000012');
insert into auth.sessions(id,user_id) values('90000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000011'),('90000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000012');
update public.profiles set role='net09_viewer',is_active=true where id='00000000-0000-4000-8000-000000000011';
update public.profiles set role='administrator',is_active=true where id='00000000-0000-4000-8000-000000000012';
set local session authorization aveliza_t2_pilot_rw;
do $$ begin
 if t2_inventory_qa.hosted_session_eligible('00000000-0000-4000-8000-000000000011','90000000-0000-4000-8000-000000000011') then raise exception 'F3C2_TRAINING_NET09_ALLOWED';end if;
 if not t2_inventory_qa.hosted_session_eligible('00000000-0000-4000-8000-000000000012','90000000-0000-4000-8000-000000000012') then raise exception 'F3C2_TRAINING_ADMIN_REGRESSION';end if;
end $$;
rollback;
select 'F3C2 training live identity verifier PASS' as result;
