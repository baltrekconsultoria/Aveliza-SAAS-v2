-- Private output only. Invoke only after F48B preflight confirms this table exists.
-- Supply actor_id in the private psql session, not in a shared log or repository.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout='15s';
SELECT coalesce(jsonb_agg(jsonb_build_object('id',g.header_id,'day',g.delivery_date,
 'revoked',g.revoked_at IS NOT NULL,'expires',g.expires_at) ORDER BY g.delivery_date,g.header_id COLLATE "C"),'[]'::jsonb)
FROM p07_verified_scope.order_grants g JOIN public.profiles p ON p.id=g.profile_id
WHERE p.id=:'actor_id'::uuid AND p.is_active AND p.role::text='net09_viewer'
 AND g.delivery_date BETWEEN DATE '2026-11-01' AND DATE '2026-12-07';
COMMIT;
