-- Proposed fixture only; requires F30 schema in isolated PG17. Not a migration.
BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^f2_program_f30_qa([0-9]+)?$' OR current_setting('port') <> '58491' THEN
   RAISE EXCEPTION 'isolated F30 laboratory required';
 END IF;
END $$;
GRANT CREATE ON SCHEMA f30_lab TO f30_owner;
SET LOCAL ROLE f30_owner;
CREATE OR REPLACE FUNCTION f30_lab.read(d date, requested_revision integer DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=f30_lab.actor(); r integer; result jsonb; item jsonb;
BEGIN
 SELECT revision INTO r FROM f30_lab.days WHERE day=d FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'denied' USING ERRCODE='42501'; END IF;
 PERFORM f30_lab.check_scope(a,d,'day','program');
 SELECT snapshot INTO result FROM f30_lab.history WHERE day=d AND revision=coalesce(requested_revision,r);
 IF result IS NULL THEN RETURN NULL; END IF;
 -- Read access follows current scopes. Source revisions in the immutable snapshot
 -- remain historical evidence and are not used to re-enable writes or replay.
 IF result->>'day' IS DISTINCT FROM d::text OR jsonb_typeof(result->'distributions') IS DISTINCT FROM 'array' THEN
   RAISE EXCEPTION 'corrupt snapshot' USING ERRCODE='22023';
 END IF;
 FOR item IN SELECT * FROM jsonb_array_elements(result->'distributions') LOOP
   IF coalesce(item->>'demandId','')='' OR coalesce(item->>'resourceId','')='' THEN
     RAISE EXCEPTION 'corrupt snapshot scope' USING ERRCODE='22023';
   END IF;
   PERFORM f30_lab.check_scope(a,d,'demand',item->>'demandId');
   PERFORM f30_lab.check_scope(a,d,'resource',item->>'resourceId');
 END LOOP;
 RETURN result;
END $$;
RESET ROLE;
REVOKE CREATE ON SCHEMA f30_lab FROM f30_owner;
COMMIT;
