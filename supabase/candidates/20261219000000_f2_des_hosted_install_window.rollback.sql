-- Closes the install window if the installation stops before 20261222240000, or after the rollbacks finish.
-- 20261222140000 leaves the executor able to create in `public` until 20261222240000 takes it back.
begin;
do $$begin
 if exists(select 1 from pg_catalog.pg_roles where rolname='f2_eval_executor') then revoke create on schema public from f2_eval_executor;end if;
end$$;
drop role if exists f2_des_install_window;
commit;
