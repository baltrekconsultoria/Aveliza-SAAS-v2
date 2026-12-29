\set ON_ERROR_STOP on
-- Local admin impersonates synthetic connections; NOT JWT or gateway verification.
DO $$ DECLARE r text; BEGIN
 FOREACH r IN ARRAY ARRAY['f31_alice','f31_bob','f31_expired','f31_revoked'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r) THEN EXECUTE format('CREATE ROLE %I LOGIN IN ROLE f31_read_client',r); END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR NOT rolcanlogin)) OR NOT pg_has_role(r,'f31_read_client','member') THEN RAISE EXCEPTION 'unsafe fixture role %',r; END IF;
 END LOOP;
END $$;
INSERT INTO f31_private.identity_session VALUES
 ('f31_alice','00000000-0000-0000-0000-000000000001',now()+interval '1 day',NULL),
 ('f31_bob','00000000-0000-0000-0000-000000000002',now()+interval '1 day',NULL),
 ('f31_expired','00000000-0000-0000-0000-000000000003',now()-interval '1 second',NULL),
 ('f31_revoked','00000000-0000-0000-0000-000000000004',now()+interval '1 day',now());
INSERT INTO f31_private.scope VALUES
 ('00000000-0000-0000-0000-000000000001','a',now()+interval '1 day',NULL),
 ('00000000-0000-0000-0000-000000000002','b',now()+interval '1 day',NULL),
 ('00000000-0000-0000-0000-000000000003','a',now()+interval '1 day',NULL),
 ('00000000-0000-0000-0000-000000000004','a',now()+interval '1 day',NULL);
INSERT INTO f31_api.resource VALUES ('a','synthetic A'),('b','synthetic B');
SET SESSION AUTHORIZATION f31_alice;
DO $$ DECLARE n integer; denied boolean; BEGIN
 SELECT count(*) INTO n FROM f31_api.resource WHERE id='a'; IF n<>1 THEN RAISE EXCEPTION 'own scope unavailable'; END IF;
 SELECT count(*) INTO n FROM f31_api.resource WHERE id='b'; IF n<>0 THEN RAISE EXCEPTION 'cross actor disclosure'; END IF;
 PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002"}',true);
 IF f31_private.current_actor()<>'00000000-0000-0000-0000-000000000001'::uuid THEN RAISE EXCEPTION 'untrusted GUC changed actor'; END IF;
 SELECT count(*) INTO n FROM f31_api.resource WHERE id='b'; IF n<>0 THEN RAISE EXCEPTION 'GUC spoof bypassed RLS'; END IF;
 denied:=false; BEGIN PERFORM 1 FROM f31_private.identity_session; EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'identity table exposed'; END IF;
 denied:=false; BEGIN INSERT INTO f31_api.resource VALUES('c','unauthorized'); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'direct DML accepted'; END IF;
 denied:=false; BEGIN EXECUTE 'SET ROLE f31_bob'; EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'role impersonation accepted'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
SET SESSION AUTHORIZATION f31_bob;
DO $$ DECLARE n integer; BEGIN SELECT count(*) INTO n FROM f31_api.resource WHERE id='b'; IF n<>1 THEN RAISE EXCEPTION 'bob scope'; END IF; END $$;
RESET SESSION AUTHORIZATION;
SET SESSION AUTHORIZATION f31_expired;
DO $$ BEGIN IF f31_private.current_actor() IS NOT NULL OR EXISTS(SELECT 1 FROM f31_api.resource) THEN RAISE EXCEPTION 'expired session accepted'; END IF; END $$;
RESET SESSION AUTHORIZATION;
SET SESSION AUTHORIZATION f31_revoked;
DO $$ BEGIN IF f31_private.current_actor() IS NOT NULL OR EXISTS(SELECT 1 FROM f31_api.resource) THEN RAISE EXCEPTION 'revoked session accepted'; END IF; END $$;
RESET SESSION AUTHORIZATION;
UPDATE f31_private.scope SET revoked_at=clock_timestamp() WHERE resource_id='a';
SET SESSION AUTHORIZATION f31_alice;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM f31_api.resource) THEN RAISE EXCEPTION 'revoked scope accepted'; END IF; END $$;
RESET SESSION AUTHORIZATION;
SELECT 'f31 fixture assertions passed' AS result;
