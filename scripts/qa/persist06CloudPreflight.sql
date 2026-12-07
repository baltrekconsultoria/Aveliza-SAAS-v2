-- Read-only catalog checks against the shared project; never enables A3.
-- No user identifiers, secrets, data rows or mutation commands.
select n.nspname as schema_name,count(*) as table_count,
 count(*) filter(where c.relrowsecurity and c.relforcerowsecurity) as force_rls_count,
 count(*) filter(where has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE')
 or has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE')
 or has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE')) as web_access_count
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where c.relkind='r' and n.nspname in ('t2','t2_inventory_qa','t2_p06_qa','persist06_qa','persist06_gate')
group by 1 order by 1;
select (select count(*) from t2_inventory_qa.pilot_control where enabled and expires_at>clock_timestamp()) as active_controls,
 (select count(*) from t2_inventory_qa.pilot_grants where expires_at>clock_timestamp()) as active_grants,
 (select count(*) from t2_inventory_qa.inventory_audit_events) as audit_events,
 (select rolcanlogin from pg_roles where rolname='aveliza_t2_pilot_rw') as pilot_login,
 to_regprocedure('t2.private_inventory_command(uuid,text,jsonb,uuid)') is not null as canonical_command_present,
 to_regprocedure('persist06_gate.invoke(uuid,uuid,text,text,uuid,text,bigint,text)') is not null as p06_gateway_present;
