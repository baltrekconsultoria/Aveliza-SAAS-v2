-- DB02-N G1 canonical forward SQL, generated as a migration by Supabase CLI.
-- Authorized exclusively as a reviewed migration during INT04-A1 on 2026-11-24.
-- Do not execute this source manually, edit historical DB02-M/N, or grant API roles.
-- The original migrations 20261120234559/20261120234927 stay immutable.
-- Already corrected live functions should remain NO-OP; a fresh local DB
-- with ORIGINAL functions should receive the reviewed one-time forward fix.
--
-- Does not GRANT roles, change T1 tables, or write customer records.
DO $forward$
DECLARE
  i record;
  function_oid oid;
  original_definition text;
  expected_definition text;
  old_count integer;
  post_count integer;
BEGIN
  FOR i IN
    SELECT * FROM (VALUES
      ('t2.private_subject_eligible(uuid,uuid,text)',
       'f867c2851477a96ea3c7b5276f95f1bb',
       '1b2d4753e95df49f72d2311934e4d0f2',
       'AND (a.end_date IS NULL OR a.end_date>=current_date)',
       'AND a.end_date IS NULL'),
      ('t2.private_permission_command(uuid,text,jsonb,uuid)',
       '6533369b5ad2ecaf659683518ad841dd',
       'b388a3e7a2ec4fd409988da5780a5b31',
       'AND (a.end_date IS NULL OR a.end_date>=current_date)',
       'AND a.end_date IS NULL'),
      ('t2.private_revoke_preview(uuid,uuid,text)',
       'c56b17a2d61973a6691d10682afe46dd',
       'a22845dbe651358221e5cda3ad668f86',
       'IF p_mode NOT IN (''LOAD_ONLY'',''SUBTREE'')',
       'IF p_mode IS NULL OR p_mode NOT IN (''LOAD_ONLY'',''SUBTREE'')')
    ) AS v(signature,old_md5,patched_md5,old_fragment,new_fragment)
  LOOP
    function_oid := to_regprocedure(i.signature);
    IF function_oid IS NULL THEN
      RAISE EXCEPTION 'INT04B_STOP_FUNCTION_MISSING %',i.signature;
    END IF;
    original_definition := pg_get_functiondef(function_oid);
    IF md5(original_definition) = i.patched_md5 THEN
      RAISE NOTICE 'INT04B_ALREADY_CORRECT %',i.signature;
      CONTINUE;
    END IF;
    IF md5(original_definition) <> i.old_md5 THEN
      RAISE EXCEPTION 'INT04B_STOP_UNEXPECTED_DRIFT % md5=%',i.signature,md5(original_definition);
    END IF;
    old_count := (length(original_definition)-length(replace(original_definition,i.old_fragment,'')))/
      length(i.old_fragment);
    IF old_count <> 1 THEN
      RAISE EXCEPTION 'INT04B_STOP_UNEXPECTED_MATCH_COUNT % count=%',i.signature,old_count;
    END IF;
    expected_definition := replace(original_definition,i.old_fragment,i.new_fragment);
    EXECUTE expected_definition;
    IF md5(pg_get_functiondef(function_oid)) <> i.patched_md5 THEN
      RAISE EXCEPTION 'INT04B_STOP_POST_HASH_DIFFERENCE %',i.signature;
    END IF;
    RAISE NOTICE 'INT04B_FORWARD_CORRECTED %',i.signature;
  END LOOP;

  IF EXISTS(
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON p.pronamespace=n.oid
    WHERE n.nspname='t2'
      AND p.proname IN ('private_subject_eligible','private_permission_command','private_revoke_preview')
      AND (p.prosecdef OR has_function_privilege('anon',p.oid,'EXECUTE')
        OR has_function_privilege('authenticated',p.oid,'EXECUTE')
        OR has_function_privilege('service_role',p.oid,'EXECUTE'))
  ) THEN
    RAISE EXCEPTION 'INT04B_STOP_PRIVILEGE_REGRESSION';
  END IF;
END $forward$;
