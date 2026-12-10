-- REVIEW CANDIDATE: requires explicit intervention authorization.
-- BORRADOR NO CERTIFICADO. NO EJECUTAR. Requiere revisión y autorización del
-- conjunto exacto, ejecutor, entorno y vigencia. No modifica concesiones revocadas.
-- Plantilla psql, variables sin valores deliberadamente: actor_id, expires_at,
-- pairs_json (array de {route_id,purchase_order_id,action,expected_expires_at}).
-- action: 'renew' (expected_expires_at exacta, JSON null permitido) o 'create'.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout = '15s';
CREATE TEMP TABLE f45b_input ON COMMIT DROP AS
SELECT :'actor_id'::uuid AS actor, :'expires_at'::timestamptz AS expiry,
       :'pairs_json'::jsonb AS pairs;
CREATE TEMP TABLE f45b_pairs ON COMMIT DROP AS
SELECT (j->>'route_id')::uuid AS route_id, (j->>'purchase_order_id')::uuid AS purchase_id,
       j->>'action' AS action, (j->>'expected_expires_at')::timestamptz AS expected_expiry
FROM f45b_input, jsonb_array_elements(pairs) j;
DO $$
DECLARE i record; n integer;
BEGIN
 SELECT * INTO STRICT i FROM f45b_input;
 IF i.actor IS NULL OR i.expiry IS NULL OR i.expiry<=statement_timestamp()
    OR i.expiry>statement_timestamp()+interval '24 hours'
    OR jsonb_typeof(i.pairs)<>'array' THEN RAISE EXCEPTION 'F45B_INVALID_INPUT'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(i.pairs) j WHERE jsonb_typeof(j)<>'object' OR NOT (j ?& ARRAY['route_id','purchase_order_id','action']) OR (j->>'action'='renew' AND NOT (j ? 'expected_expires_at'))) THEN RAISE EXCEPTION 'F45B_INVALID_INPUT'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=i.actor AND p.is_active AND p.role::text='net09_viewer') THEN RAISE EXCEPTION 'F45B_INVALID_PROFILE'; END IF;
 SELECT count(*) INTO n FROM f45b_pairs;
 IF n=0 OR EXISTS (SELECT 1 FROM f45b_pairs WHERE route_id IS NULL OR purchase_id IS NULL OR action NOT IN ('renew','create') OR action IS NULL)
 OR n<>(SELECT count(DISTINCT route_id) FROM f45b_pairs) THEN RAISE EXCEPTION 'F45B_INVALID_PAIRS'; END IF;
 -- Locks serialize edits of existing grants and routes within this transaction.
 PERFORM 1 FROM public.routes r JOIN f45b_pairs x ON x.route_id=r.id FOR UPDATE OF r;
 PERFORM 1 FROM net09_t1_private.route_grants g JOIN f45b_pairs x ON x.route_id=g.route_id WHERE g.profile_id=i.actor FOR UPDATE OF g;
 IF EXISTS (SELECT 1 FROM f45b_pairs x LEFT JOIN public.routes r ON r.id=x.route_id
   LEFT JOIN net09_t1_private.route_grants g ON g.profile_id=i.actor AND g.route_id=x.route_id
   WHERE r.id IS NULL OR r.purchase_order_id IS DISTINCT FROM x.purchase_id
      OR r.route_date IS NULL OR r.route_date NOT BETWEEN DATE '2026-11-01' AND DATE '2026-12-07'
      OR (x.action='create' AND g.route_id IS NOT NULL)
      OR (x.action='renew' AND (g.route_id IS NULL OR g.revoked_at IS NOT NULL
          OR g.purchase_order_id IS DISTINCT FROM x.purchase_id OR g.expires_at IS DISTINCT FROM x.expected_expiry)))
 THEN RAISE EXCEPTION 'F45B_SCOPE_CHANGED'; END IF;
END $$;
-- Capture a private before-image for reversal; never put it in chat or Git.
CREATE TEMP TABLE f45b_before ON COMMIT DROP AS
SELECT i.actor,x.route_id,x.purchase_id,x.action,g.expires_at AS prior_expiry,i.expiry AS new_expiry
FROM f45b_input i CROSS JOIN f45b_pairs x LEFT JOIN net09_t1_private.route_grants g ON g.profile_id=i.actor AND g.route_id=x.route_id;
UPDATE net09_t1_private.route_grants g SET expires_at=b.new_expiry
FROM f45b_before b WHERE b.action='renew' AND g.profile_id=b.actor AND g.route_id=b.route_id AND g.revoked_at IS NULL AND g.expires_at IS NOT DISTINCT FROM b.prior_expiry;
INSERT INTO net09_t1_private.route_grants(profile_id,route_id,purchase_order_id,expires_at)
SELECT actor,route_id,purchase_id,new_expiry FROM f45b_before WHERE action='create';
DO $$ BEGIN
 IF (SELECT count(*) FROM f45b_before)<>(SELECT count(*) FROM f45b_before b JOIN net09_t1_private.route_grants g ON g.profile_id=b.actor AND g.route_id=b.route_id AND g.purchase_order_id=b.purchase_id AND g.expires_at=b.new_expiry AND g.revoked_at IS NULL)
 THEN RAISE EXCEPTION 'F45B_POSTCHECK_FAILED'; END IF;
END $$;
-- Before COMMIT export f45b_before to the approved private audit channel.
-- This is a draft: COMMIT intentionally absent; psql disconnect rolls back.
\pset format unaligned
\pset tuples_only on
\o :before_path
SELECT coalesce(jsonb_agg(to_jsonb(b)), '[]'::jsonb) FROM f45b_before b;
\o
COMMIT;
