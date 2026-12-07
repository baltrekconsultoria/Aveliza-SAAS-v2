-- Execute AFTER installing the exact approved schema-only candidate.
-- Catalog queries and aggregate QA counts only; never seed or activate.
select ns.nspname,count(*) as tables,count(*) filter(where c.relrowsecurity and c.relforcerowsecurity) as force_rls,
 count(*) filter(where exists(select 1 from unnest(array['anon','authenticated','service_role']) x(role_name) where has_schema_privilege(x.role_name,ns.oid,'USAGE,CREATE') or has_table_privilege(x.role_name,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or has_any_column_privilege(x.role_name,c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))) as web_access
from pg_class c join pg_namespace ns on ns.oid=c.relnamespace where ns.nspname in ('persist06_cloud_identity','persist06_cloud_inventory','persist06_cloud_ops','persist06_cloud_gate') and c.relkind='r' group by ns.nspname order by ns.nspname;
select (select count(*) from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_namespace ns on ns.oid=c.relnamespace join pg_class t on t.oid=k.confrelid join pg_namespace nt on nt.oid=t.relnamespace where k.contype='f' and ns.nspname in ('persist06_cloud_identity','persist06_cloud_inventory','persist06_cloud_ops','persist06_cloud_gate') and nt.nspname not in ('persist06_cloud_identity','persist06_cloud_inventory','persist06_cloud_ops','persist06_cloud_gate')) as external_fks,
 (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('persist06_cloud_identity','persist06_cloud_inventory','persist06_cloud_ops','persist06_cloud_gate')) as new_functions,
 (select count(*) from pg_policy p join pg_class c on c.oid=p.polrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('persist06_cloud_identity','persist06_cloud_inventory','persist06_cloud_ops','persist06_cloud_gate')) as new_policies,
 (select count(*) from pg_roles where rolname in ('aveliza_p06_cloud_ro','aveliza_p06_cloud_reader','aveliza_p06_cloud_writer')) as runtime_roles,
 (select count(*) from persist06_cloud_gate.control where singleton and not enabled) as off_control,
 (select count(*) from persist06_cloud_gate.signing_key) as signing_keys,
 (select count(*) from persist06_cloud_gate.actor_bindings) as bindings,
 (select count(*) from persist06_cloud_gate.admissions) as admissions;
-- Run the metadata baseline query again and compare to immediately preceding fingerprint.
-- Verify exact hosted migration version and commit identical SQL to repo, then rerun advisors.
