-- =============================================================================
-- Migration: revoke_cancel_annul_public_execute
--
-- Security follow-up from the ROUTE-REASSIGNMENT-CANCEL-ANNUL checkpoint.
-- cancel_route(jsonb) and annul_route(jsonb) were created fresh (CREATE
-- FUNCTION, not CREATE OR REPLACE of a pre-existing one) in
-- 20260902130000_route_cancel_and_annul.sql, which only granted EXECUTE to
-- authenticated and never explicitly revoked PostgreSQL's default PUBLIC
-- EXECUTE grant on newly created functions. Verified against Cloud
-- (information_schema.role_routine_grants) post-push: every other Route RPC
-- (update_route, create_route, start_route, complete_route,
-- preview_route_allocation, next_route_departure_order, ...) has EXECUTE
-- granted only to authenticated/postgres, never PUBLIC - these two were the
-- only ones carrying the extra PUBLIC grant.
--
-- Not an active vulnerability: both functions already reject any caller
-- that isn't authenticated (auth.uid() is null -> route.unauthenticated) and
-- isn't administrator/t1_programmer (-> route.forbidden), checked
-- server-side regardless of grants. This migration is a least-privilege
-- correction only, matching the established pattern for every other public
-- Route RPC - no business logic, no other object, no other change.
-- =============================================================================

begin;

revoke execute on function public.cancel_route(jsonb) from public;
revoke execute on function public.annul_route(jsonb) from public;

commit;
