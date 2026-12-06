\set ON_ERROR_STOP on
SET application_name='f31_second_revoker';
BEGIN;
SET SESSION AUTHORIZATION f30_scope_admin;
SELECT f30_lab.revoke_scope(:'day'::date,'31000000-0000-0000-0000-000000000001','resource','r');
COMMIT;
