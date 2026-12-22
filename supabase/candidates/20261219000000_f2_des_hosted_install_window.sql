-- AVZ-INT-04: temporary install window for a managed, non-superuser `postgres`.
-- The private schema belongs to f2_eval_executor, so the candidates cannot even check prerequisites as `postgres`.
-- A dedicated NOLOGIN role carries the executor privileges only while installing; 20261222240000 drops it.
-- It is a separate membership row, so the candidates' own GRANT/REVOKE of executor options do not close it early.
-- Run as the same role that applies every other candidate. Not authorization to install.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='f2_des_install_window') then raise exception 'DES_WINDOW_ALREADY_OPEN';end if;
 if to_regclass('pg_catalog.pg_auth_members') is null or not exists(select 1 from pg_catalog.pg_auth_members m join pg_catalog.pg_roles r on r.oid=m.roleid join pg_catalog.pg_roles u on u.oid=m.member where r.rolname='f2_eval_executor' and u.rolname=current_user and m.admin_option) then raise exception 'DES_WINDOW_PREREQUISITE';end if;
end$$;
create role f2_des_install_window nologin inherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
do $$begin
 execute 'grant f2_eval_executor to f2_des_install_window with inherit true, set true';
 execute format('grant f2_des_install_window to %I with inherit true, set true',current_user);
end$$;
commit;
