-- SOLO LECTURA. Ejecutar con la MISMA identidad, proyecto y transporte
-- previstos para la instalación; no obtiene filas comerciales ni cambia ACL.
-- Los valores son condiciones necesarias, no autorización ni certificación.
select current_user as effective_role, session_user as login_role,
       current_database() as database_name, clock_timestamp() as observed_at,
       r.rolsuper, r.rolcreaterole, r.rolbypassrls,
       has_database_privilege(current_user,current_database(),'CREATE') as can_create_schema,
       has_schema_privilege(current_user,'public','CREATE WITH GRANT OPTION') as public_create_grantable,
       has_schema_privilege(current_user,'public','USAGE WITH GRANT OPTION') as public_usage_grantable,
       has_schema_privilege(current_user,'persist07_sales_api','USAGE WITH GRANT OPTION') as p07_schema_usage_grantable,
       coalesce(has_function_privilege(current_user,to_regprocedure('public.p07_verified_order_scope_v1(date,text)'),'EXECUTE WITH GRANT OPTION'),false) as order_scope_execute_grantable,
       coalesce(has_function_privilege(current_user,to_regprocedure('persist07_sales_api.can_read_orders()'),'EXECUTE WITH GRANT OPTION'),false) as base_scope_execute_grantable,
       not exists(select 1 from pg_roles where rolname='f2_eval_executor') as role_name_available,
       to_regnamespace('f2_eval_private') is null as schema_name_available,
       to_regprocedure('public.f2_eval_session_load(date)') is null as load_name_available,
       to_regprocedure('public.f2_eval_session_save(date,bigint,uuid,jsonb)') is null as save_name_available,
       to_regprocedure('public.f2_eval_session_receipt(date,uuid)') is null as receipt_name_available
from pg_roles r where r.rolname=current_user;

-- Si falta un esquema, la consulta falla cerrada. Un resultado verdadero no
-- demuestra aprobación, políticas aplicables ni que todos los roles y objetos
-- tengan el mismo estado al iniciar la intervención. Revalidar en transacción.
