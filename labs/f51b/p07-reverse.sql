-- REVIEW CANDIDATE: requires explicit intervention authorization.
-- Draft only, never execute in hosted environment without separate approval.
-- before_json is a private before-image from the approved batch transaction.
-- Objects: actor, header_id, delivery_date, action, prior_expiry, new_expiry.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout='15s';
CREATE TEMP TABLE f49b_reverse ON COMMIT DROP AS
SELECT (x->>'actor')::uuid actor,x->>'header_id' header_id,(x->>'delivery_date')::date delivery_date,
 x->>'action' action,(x->>'prior_expiry')::timestamptz prior_expiry,(x->>'new_expiry')::timestamptz new_expiry
FROM jsonb_array_elements(:'before_json'::jsonb) x;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM f49b_reverse) OR EXISTS(SELECT 1 FROM f49b_reverse
   WHERE actor IS NULL OR header_id IS NULL OR header_id !~ '^[1-9][0-9]{0,9}$' OR delivery_date IS NULL
      OR new_expiry IS NULL OR action IS NULL OR action NOT IN ('create','renew')
      OR (action='renew' AND prior_expiry IS NULL) OR (action='create' AND prior_expiry IS NOT NULL))
   OR (SELECT count(*) FROM f49b_reverse)<>(SELECT count(DISTINCT (actor,header_id,delivery_date)) FROM f49b_reverse)
 THEN RAISE EXCEPTION 'F49B_INVALID_REVERSION'; END IF;
 PERFORM 1 FROM p07_verified_scope.order_grants g JOIN f49b_reverse b ON g.profile_id=b.actor AND g.header_id=b.header_id AND g.delivery_date=b.delivery_date FOR UPDATE OF g;
 IF EXISTS(SELECT 1 FROM f49b_reverse b LEFT JOIN p07_verified_scope.order_grants g ON g.profile_id=b.actor AND g.header_id=b.header_id AND g.delivery_date=b.delivery_date
 WHERE g.header_id IS NULL OR g.revoked_at IS NOT NULL OR g.expires_at IS DISTINCT FROM b.new_expiry)
 THEN RAISE EXCEPTION 'F49B_SCOPE_CHANGED'; END IF;
END $$;
UPDATE p07_verified_scope.order_grants g SET expires_at=b.prior_expiry FROM f49b_reverse b
 WHERE b.action='renew' AND g.profile_id=b.actor AND g.header_id=b.header_id AND g.delivery_date=b.delivery_date;
UPDATE p07_verified_scope.order_grants g SET revoked_at=statement_timestamp() FROM f49b_reverse b
 WHERE b.action='create' AND g.profile_id=b.actor AND g.header_id=b.header_id AND g.delivery_date=b.delivery_date;
-- Keep ROLLBACK until final intervention is independently reviewed and approved.
COMMIT;
