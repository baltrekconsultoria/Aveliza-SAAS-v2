-- REVIEW CANDIDATE: requires explicit intervention authorization.
-- DRAFT, NOT CERTIFIED. No hosted execution. The manifest must come from an
-- independently authorized source; this script cannot determine entitlement.
-- MD5 detects accidental manifest mismatch only; it is NOT a signature or
-- authorization, and does not cover actor, actions or expiration.
-- psql variables actor_id, expiry, approved_md5, manifest_json. Each manifest
-- object: {header_id,delivery_date,action:'create'|'renew',expected_expires_at}.
-- Do not put private IDs or secrets in shell arguments, logs, Git or CI.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout='15s';
CREATE TEMP TABLE f48b_cfg ON COMMIT DROP AS
SELECT :'actor_id'::uuid actor,:'expiry'::timestamptz expiry,:'approved_md5'::text fingerprint,:'manifest_json'::jsonb manifest;
CREATE TEMP TABLE f48b_manifest ON COMMIT DROP AS
SELECT j->>'header_id' header_id,(j->>'delivery_date')::date delivery_date,j->>'action' action,
 (j->>'expected_expires_at')::timestamptz expected_expiry,j ? 'expected_expires_at' has_expected
FROM f48b_cfg,jsonb_array_elements(manifest) j;
DO $$ DECLARE c record;n integer; actual text; BEGIN
 SELECT * INTO STRICT c FROM f48b_cfg;
 IF c.actor IS NULL OR c.expiry IS NULL OR c.expiry<=statement_timestamp() OR c.expiry>statement_timestamp()+interval '24 hours' OR c.fingerprint !~ '^[0-9a-f]{32}$' THEN RAISE EXCEPTION 'F48B_INVALID'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=c.actor AND p.is_active AND p.role::text='net09_viewer') THEN RAISE EXCEPTION 'F48B_PROFILE'; END IF;
 SELECT count(*),md5(string_agg(delivery_date::text||':'||header_id,',' ORDER BY delivery_date,header_id COLLATE "C")) INTO n,actual FROM f48b_manifest;
 IF n<1 OR n>5000 OR n<>(SELECT count(DISTINCT (delivery_date,header_id)) FROM f48b_manifest) OR actual IS DISTINCT FROM c.fingerprint OR EXISTS(SELECT 1 FROM f48b_manifest WHERE header_id IS NULL OR header_id !~ '^[1-9][0-9]{0,9}$' OR delivery_date IS NULL OR delivery_date NOT BETWEEN DATE '2026-11-01' AND DATE '2026-12-07' OR action IS NULL OR action NOT IN ('create','renew') OR (action='renew' AND NOT has_expected)) THEN RAISE EXCEPTION 'F48B_MANIFEST'; END IF;
 PERFORM 1 FROM p07_verified_scope.order_grants g JOIN f48b_manifest m ON g.header_id=m.header_id AND g.delivery_date=m.delivery_date WHERE g.profile_id=c.actor FOR UPDATE OF g;
 IF EXISTS(SELECT 1 FROM f48b_manifest m LEFT JOIN p07_verified_scope.order_grants g ON g.profile_id=c.actor AND g.header_id=m.header_id AND g.delivery_date=m.delivery_date WHERE (m.action='create' AND g.header_id IS NOT NULL) OR (m.action='renew' AND (g.header_id IS NULL OR g.revoked_at IS NOT NULL OR g.expires_at IS DISTINCT FROM m.expected_expiry))) THEN RAISE EXCEPTION 'F48B_SCOPE_CHANGED'; END IF;
END $$;
CREATE TEMP TABLE f48b_before ON COMMIT DROP AS
SELECT c.actor,m.header_id,m.delivery_date,m.action,g.expires_at prior_expiry,c.expiry new_expiry
FROM f48b_cfg c CROSS JOIN f48b_manifest m LEFT JOIN p07_verified_scope.order_grants g ON g.profile_id=c.actor AND g.header_id=m.header_id AND g.delivery_date=m.delivery_date;
UPDATE p07_verified_scope.order_grants g SET expires_at=b.new_expiry FROM f48b_before b WHERE b.action='renew' AND g.profile_id=b.actor AND g.header_id=b.header_id AND g.delivery_date=b.delivery_date AND g.revoked_at IS NULL AND g.expires_at IS NOT DISTINCT FROM b.prior_expiry;
INSERT INTO p07_verified_scope.order_grants(profile_id,header_id,delivery_date,expires_at) SELECT actor,header_id,delivery_date,new_expiry FROM f48b_before WHERE action='create';
DO $$ BEGIN IF (SELECT count(*) FROM f48b_before)<>(SELECT count(*) FROM f48b_before b JOIN p07_verified_scope.order_grants g ON g.profile_id=b.actor AND g.header_id=b.header_id AND g.delivery_date=b.delivery_date AND g.expires_at=b.new_expiry AND g.revoked_at IS NULL) THEN RAISE EXCEPTION 'F48B_POSTCHECK'; END IF; END $$;
-- Export f48b_before privately after review; no COMMIT in this draft.
\pset format unaligned
\pset tuples_only on
\o :before_path
SELECT coalesce(jsonb_agg(to_jsonb(b)), '[]'::jsonb) FROM f48b_before b;
\o
COMMIT;
