-- REVIEW CANDIDATE: requires explicit intervention authorization.
-- BORRADOR NO CERTIFICADO, NO EJECUTAR. Requiere before-image privado de la
-- intervención aprobada como before_json: {actor,route_id,purchase_id,action,
-- prior_expiry,new_expiry}[]; revisión de concurrencia y autorización separada.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout='15s';
CREATE TEMP TABLE f45b_reverse ON COMMIT DROP AS
SELECT (x->>'actor')::uuid actor,(x->>'route_id')::uuid route_id,
 (x->>'purchase_id')::uuid purchase_id,x->>'action' action,
 (x->>'prior_expiry')::timestamptz prior_expiry,(x->>'new_expiry')::timestamptz new_expiry
FROM jsonb_array_elements(:'before_json'::jsonb) x;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM f45b_reverse) OR EXISTS(SELECT 1 FROM f45b_reverse WHERE actor IS NULL OR route_id IS NULL OR purchase_id IS NULL OR new_expiry IS NULL OR action NOT IN ('renew','create') OR action IS NULL)
 OR (SELECT count(*) FROM f45b_reverse)<>(SELECT count(DISTINCT (actor,route_id)) FROM f45b_reverse)
 THEN RAISE EXCEPTION 'F45B_INVALID_REVERSION'; END IF;
 PERFORM 1 FROM net09_t1_private.route_grants g JOIN f45b_reverse b ON g.profile_id=b.actor AND g.route_id=b.route_id FOR UPDATE OF g;
 IF EXISTS(SELECT 1 FROM f45b_reverse b LEFT JOIN net09_t1_private.route_grants g ON g.profile_id=b.actor AND g.route_id=b.route_id
 WHERE g.route_id IS NULL OR g.revoked_at IS NOT NULL OR g.purchase_order_id IS DISTINCT FROM b.purchase_id OR g.expires_at IS DISTINCT FROM b.new_expiry)
 THEN RAISE EXCEPTION 'F45B_SCOPE_CHANGED'; END IF;
END $$;
UPDATE net09_t1_private.route_grants g SET expires_at=b.prior_expiry
FROM f45b_reverse b WHERE b.action='renew' AND g.profile_id=b.actor AND g.route_id=b.route_id;
UPDATE net09_t1_private.route_grants g SET revoked_at=statement_timestamp()
FROM f45b_reverse b WHERE b.action='create' AND g.profile_id=b.actor AND g.route_id=b.route_id;
-- No COMMIT in draft. Validate aggregate results privately before approval.
COMMIT;
