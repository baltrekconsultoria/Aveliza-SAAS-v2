-- Closes the install window if the installation stops before 20261222240000, or after the rollbacks finish.
begin;
drop role if exists f2_des_install_window;
commit;
