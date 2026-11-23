-- DB-02-L | Safe, READ-ONLY preflight for Aveliza's CURRENT Supabase.
-- No SELECT from customer rows. Only PostgreSQL catalog and counts from QA.
-- DO NOT interpret this as a backup or real JWT/RLS test.
SELECT jsonb_build_object(
  'database',current_database(),
  'server_version',current_setting('server_version'),
  'profiles_exists',to_regclass('public.profiles') IS NOT NULL,
  'drivers_exists',to_regclass('public.drivers') IS NOT NULL,
  'driver_assignments_exist',to_regclass('public.driver_fleet_assignments') IS NOT NULL,
  't2_operational_schema_exists',to_regnamespace('t2') IS NOT NULL,
  't2_private_qa_schema_exists',to_regnamespace('t2_p06_qa') IS NOT NULL,
  'existing_app_roles',(SELECT jsonb_agg(e.enumlabel ORDER BY e.enumsortorder)
     FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid
       JOIN pg_namespace n ON n.oid=t.typnamespace
     WHERE n.nspname='public' AND t.typname='app_role'),
  'qa_force_rls_table_count',(SELECT count(*) FROM pg_class c
       JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='t2_p06_qa' AND c.relkind='r'
        AND c.relrowsecurity AND c.relforcerowsecurity),
  'qa_rls_policy_count',(SELECT count(*) FROM pg_policies
      WHERE schemaname='t2_p06_qa'),
  'qa_public_execute_count',(SELECT count(*) FROM pg_proc p
       JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='t2_p06_qa'
        AND (has_function_privilege('anon',p.oid,'EXECUTE')
          OR has_function_privilege('authenticated',p.oid,'EXECUTE'))),
  'qa_privileged_definer_count',(SELECT count(*) FROM pg_proc p
       JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='t2_p06_qa' AND p.prosecdef)
) AS db02l_preflight;
