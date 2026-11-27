-- Verifica la restricción de enum, sin dejar un valor de prueba persistente.
\set ON_ERROR_STOP on
begin;
set local role postgres;
alter type public.app_role add value 'net09_test_uncommitted';
do $$ begin
 begin perform 'net09_test_uncommitted'::public.app_role;raise exception 'F3A_ENUM_UNSAFE_CAST_ACCEPTED';
 exception when unsafe_new_enum_value_usage then null;end;
end $$;
rollback;
select 'NET09 enum transaction guard PASS' as result;
