-- Disposable PostgreSQL fixture only. Never apply to Supabase.
BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^f2_identity_f31_qa([0-9]+)?$' OR current_setting('port')='58474' THEN RAISE EXCEPTION 'isolated F31 database required'; END IF;
END $$;
DO $$ DECLARE r text; BEGIN
 FOREACH r IN ARRAY ARRAY['f31_identity_owner','f31_read_client'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r) THEN EXECUTE format('CREATE ROLE %I NOLOGIN NOBYPASSRLS',r); END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolcanlogin)) THEN RAISE EXCEPTION 'unsafe existing role %',r; END IF;
  IF EXISTS(SELECT 1 FROM pg_auth_members m JOIN pg_roles member ON member.oid=m.member WHERE member.rolname=r) THEN RAISE EXCEPTION 'unexpected owner or client memberships %',r; END IF;
  IF r='f31_identity_owner' AND EXISTS(SELECT 1 FROM pg_auth_members m JOIN pg_roles granted ON granted.oid=m.roleid WHERE granted.rolname=r) THEN RAISE EXCEPTION 'identity owner must not have members'; END IF;
 END LOOP;
END $$;
CREATE SCHEMA f31_private;
CREATE SCHEMA f31_api;
REVOKE ALL ON SCHEMA f31_private,f31_api FROM PUBLIC;
GRANT USAGE ON SCHEMA f31_private TO f31_identity_owner,f31_read_client;
GRANT USAGE ON SCHEMA f31_api TO f31_read_client;
CREATE TABLE f31_private.identity_session(login name PRIMARY KEY, actor uuid UNIQUE NOT NULL, expires_at timestamptz NOT NULL, revoked_at timestamptz);
CREATE TABLE f31_private.scope(actor uuid NOT NULL, resource_id text NOT NULL, expires_at timestamptz NOT NULL, revoked_at timestamptz, PRIMARY KEY(actor,resource_id));
CREATE TABLE f31_api.resource(id text PRIMARY KEY, description text NOT NULL);
ALTER TABLE f31_private.identity_session ENABLE ROW LEVEL SECURITY;
ALTER TABLE f31_private.identity_session FORCE ROW LEVEL SECURITY;
ALTER TABLE f31_private.scope ENABLE ROW LEVEL SECURITY;
ALTER TABLE f31_private.scope FORCE ROW LEVEL SECURITY;
ALTER TABLE f31_api.resource ENABLE ROW LEVEL SECURITY;
ALTER TABLE f31_api.resource FORCE ROW LEVEL SECURITY;
CREATE POLICY fixture_identity_owner ON f31_private.identity_session FOR SELECT TO f31_identity_owner USING (true);
CREATE POLICY fixture_scope_owner ON f31_private.scope FOR SELECT TO f31_identity_owner USING (true);
GRANT SELECT ON f31_private.identity_session,f31_private.scope TO f31_identity_owner;
GRANT CREATE ON SCHEMA f31_private TO f31_identity_owner;
SET LOCAL ROLE f31_identity_owner;
CREATE FUNCTION f31_private.current_actor() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT actor FROM f31_private.identity_session WHERE login=session_user AND revoked_at IS NULL AND expires_at>statement_timestamp()
$$;
CREATE FUNCTION f31_private.can_read(p_resource text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM f31_private.scope s WHERE s.actor=f31_private.current_actor() AND s.resource_id=p_resource AND s.revoked_at IS NULL AND s.expires_at>statement_timestamp())
$$;
RESET ROLE;
REVOKE CREATE ON SCHEMA f31_private FROM f31_identity_owner;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA f31_private FROM PUBLIC;
GRANT EXECUTE ON FUNCTION f31_private.current_actor(),f31_private.can_read(text) TO f31_read_client;
CREATE POLICY scoped_read ON f31_api.resource FOR SELECT TO f31_read_client USING ((SELECT f31_private.can_read(id)));
GRANT SELECT ON f31_api.resource TO f31_read_client;
REVOKE ALL ON f31_private.identity_session,f31_private.scope FROM PUBLIC,f31_read_client;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON f31_api.resource FROM PUBLIC,f31_read_client;
COMMIT;
