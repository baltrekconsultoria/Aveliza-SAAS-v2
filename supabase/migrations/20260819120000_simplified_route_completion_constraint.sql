-- =============================================================================
-- Migration: simplified_route_completion_constraint
--
-- HOTFIX for 20260819110000_driver_route_completion_simplification.sql.
--
-- That migration widened the trigger-based public.route_state_shape_is_valid()
-- to accept a 'completed' Route with arrived_destination_at NULL, but missed
-- a second, independent guard: the table-level CHECK constraint
-- routes_completed_timestamps_check, which still required
-- arrived_destination_at IS NOT NULL AND completed_at = arrived_destination_at
-- for every 'completed' Route. finish_loading_and_depart, called from
-- 'at_farm' under the new simplified flow, sets status='completed' without
-- ever touching arrived_destination_at (by design - the Driver never
-- registers a destination arrival in that flow), so every such call failed
-- Cloud-side with 23514 check_violation. Confirmed on RT-000032: the whole
-- transaction rolled back cleanly (route status/version/route_lines
-- actuals/route_events/notifications/route_operation_requests all
-- untouched by the failed attempt - nothing to repair by hand).
--
-- Fix: replace routes_completed_timestamps_check so a 'completed' Route only
-- requires completed_at/completed_by (both NOT NULL); arrived_destination_at
-- is no longer required for 'completed' status, but is still required to be
-- NULL for every non-'completed' status (unchanged invariant: it may only
-- ever be set once a Route reaches 'completed', new-flow or historical).
-- Historical full-lifecycle Routes (arrived_destination_at = completed_at)
-- remain valid - this is a pure widening, verified against every existing
-- 'completed' row before applying.
--
-- routes_chronology_check/routes_actor_pairs_check/routes_status_check/
-- routes_terminal_exclusive_check reviewed and confirmed to need no change
-- (see the checkpoint's own section 6 analysis, independently re-verified
-- here): none of them constrain completed_at/completed_by/status='completed'
-- in a way that conflicts with arrived_destination_at being NULL.
-- =============================================================================

begin;

-- Sanity check before altering: every existing row must already satisfy the
-- new, strictly looser constraint. Aborts the whole migration (ROLLBACK) if
-- not, rather than silently altering data-inconsistent state.
do $$
declare v_violations bigint;
begin
  select count(*) into v_violations
    from public.routes
   where not (
     (status = 'completed' and completed_at is not null and completed_by is not null)
     or
     (status <> 'completed' and completed_at is null and completed_by is null and arrived_destination_at is null)
   );
  if v_violations > 0 then
    raise exception 'Aborting: % existing routes row(s) would violate the new routes_completed_timestamps_check', v_violations;
  end if;
end $$;

alter table public.routes drop constraint routes_completed_timestamps_check;
alter table public.routes add constraint routes_completed_timestamps_check
  check (
    (status = 'completed' and completed_at is not null and completed_by is not null)
    or
    (status <> 'completed' and completed_at is null and completed_by is null and arrived_destination_at is null)
  );

commit;
