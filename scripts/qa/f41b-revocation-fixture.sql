-- PG17 descartable, exclusivamente fixture; no es una migración ni reproduce Auth.
DO $$ BEGIN
 IF current_database()<>'aveliza_f41b_disposable' OR current_setting('port')<>'58643' THEN
  RAISE EXCEPTION 'F41B_WRONG_DATABASE';
 END IF;
END $$;
CREATE ROLE f41b_reader NOLOGIN NOBYPASSRLS;
CREATE SCHEMA f41b;
CREATE TABLE f41b.grants(actor text NOT NULL,route text NOT NULL,expires_at timestamptz NOT NULL,revoked_at timestamptz,PRIMARY KEY(actor,route));
ALTER TABLE f41b.grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE f41b.grants FORCE ROW LEVEL SECURITY;
CREATE POLICY f41b_scope ON f41b.grants FOR SELECT TO f41b_reader USING (
 actor=current_setting('f41b.actor',true) AND revoked_at IS NULL AND expires_at>statement_timestamp()
);
GRANT USAGE ON SCHEMA f41b TO f41b_reader;
GRANT SELECT ON f41b.grants TO f41b_reader;
INSERT INTO f41b.grants VALUES('actor_a','route_1',clock_timestamp()+interval '1 hour',NULL),('actor_b','route_2',clock_timestamp()+interval '1 hour',NULL);
