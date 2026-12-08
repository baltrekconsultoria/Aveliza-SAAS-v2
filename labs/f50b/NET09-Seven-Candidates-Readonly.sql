-- Private output only. Historical selection, not permission to renew.
-- The responsible reviewer must approve this exact set and window separately.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout='15s';
WITH candidate AS MATERIALIZED (
 SELECT g.route_id,g.purchase_order_id,g.expires_at,g.revoked_at,r.purchase_order_id AS actual_purchase
 FROM net09_t1_private.route_grants g JOIN public.profiles p ON p.id=g.profile_id
 JOIN public.routes r ON r.id=g.route_id
 WHERE p.id=:'actor_id'::uuid AND p.is_active AND p.role::text='net09_viewer'
   AND r.route_date=DATE '2026-12-01'
), audit AS (
 SELECT count(*) AS n,count(*) FILTER(WHERE revoked_at IS NULL AND actual_purchase=purchase_order_id
   AND expires_at='2026-12-02 23:00:00+00'::timestamptz) AS eligible,
   md5(string_agg(route_id::text||':'||purchase_order_id::text,',' ORDER BY route_id::text)) AS fingerprint
 FROM candidate
)
SELECT jsonb_build_object('count',a.n,'eligible',a.eligible,'fingerprint',a.fingerprint,
 'pairs',CASE WHEN a.n=7 AND a.eligible=7 AND a.fingerprint='60a685599244d260b3386264164fdef4' THEN
   (SELECT jsonb_agg(jsonb_build_object('route_id',route_id,'purchase_order_id',purchase_order_id,
     'action','renew','expected_expires_at',expires_at) ORDER BY route_id::text) FROM candidate)
 ELSE NULL END)
FROM audit a;
COMMIT;
