-- Disposable QA ONLY. Hosted role membership and session binding not certified.
BEGIN;
CREATE ROLE aveliza_t2_pilot_owner NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION;
CREATE ROLE aveliza_t2_pilot_rw NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB NOREPLICATION CONNECTION LIMIT 2;
GRANT USAGE ON SCHEMA t2_inventory_qa TO aveliza_t2_pilot_owner,aveliza_t2_pilot_rw;
GRANT SELECT ON ALL TABLES IN SCHEMA t2_inventory_qa TO aveliza_t2_pilot_owner;
-- SELECT FOR SHARE requires UPDATE privilege and an applicable UPDATE USING policy.
-- WITH CHECK(false) rejects every actual UPDATE of pilot configuration.
GRANT UPDATE ON t2_inventory_qa.pilot_control,t2_inventory_qa.pilot_actors,t2_inventory_qa.pilot_grants TO aveliza_t2_pilot_owner;
GRANT INSERT ON t2_inventory_qa.inventory_arrivals,t2_inventory_qa.inventory_receipts,t2_inventory_qa.inventory_reservations,t2_inventory_qa.inventory_reservation_lines,t2_inventory_qa.inventory_returns,t2_inventory_qa.inventory_operation_receipts,t2_inventory_qa.inventory_audit_events TO aveliza_t2_pilot_owner;
GRANT UPDATE ON t2_inventory_qa.inventory_buckets,t2_inventory_qa.inventory_demands,t2_inventory_qa.inventory_reservations,t2_inventory_qa.inventory_returns TO aveliza_t2_pilot_owner;
DO $policies$
DECLARE r record;
BEGIN
 FOR r IN SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname='t2_inventory_qa' LOOP
  EXECUTE format('CREATE POLICY a3_owner_select ON t2_inventory_qa.%I FOR SELECT TO aveliza_t2_pilot_owner USING (true)',r.tablename);
  IF r.tablename IN ('inventory_arrivals','inventory_receipts','inventory_reservations','inventory_reservation_lines','inventory_returns','inventory_operation_receipts','inventory_audit_events') THEN
   EXECUTE format('CREATE POLICY a3_owner_insert ON t2_inventory_qa.%I FOR INSERT TO aveliza_t2_pilot_owner WITH CHECK (true)',r.tablename);
  END IF;
  IF r.tablename IN ('pilot_control','pilot_actors','pilot_grants') THEN
   EXECUTE format('CREATE POLICY a3_owner_lock_only ON t2_inventory_qa.%I FOR UPDATE TO aveliza_t2_pilot_owner USING (true) WITH CHECK (false)',r.tablename);
  END IF;
  IF r.tablename IN ('inventory_buckets','inventory_demands','inventory_reservations','inventory_returns') THEN
   EXECUTE format('CREATE POLICY a3_owner_update ON t2_inventory_qa.%I FOR UPDATE TO aveliza_t2_pilot_owner USING (true) WITH CHECK (true)',r.tablename);
  END IF;
 END LOOP;
END $policies$;
-- Owner of function only; no ownership of tables, no BYPASSRLS.
GRANT CREATE ON SCHEMA t2_inventory_qa TO aveliza_t2_pilot_owner;
ALTER FUNCTION t2_inventory_qa.private_inventory_command(uuid,text,jsonb,uuid) OWNER TO aveliza_t2_pilot_owner;
REVOKE CREATE ON SCHEMA t2_inventory_qa FROM aveliza_t2_pilot_owner;
ALTER FUNCTION t2_inventory_qa.private_inventory_command(uuid,text,jsonb,uuid) SECURITY DEFINER;
REVOKE ALL ON FUNCTION t2_inventory_qa.private_inventory_command(uuid,text,jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
-- No EXECUTE to writer until authenticated actor/session binding is implemented.
COMMIT;
