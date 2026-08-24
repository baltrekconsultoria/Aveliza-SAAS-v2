-- =============================================================================
-- Migration: driver_fleet_assignment_reactivation
--
-- Gestión de Flota: lets a finished driver_fleet_assignments row be
-- "reactivated" - recreating the same Chofer + Unidad + Carreta pairing as a
-- brand new open-ended row - without ever reopening or rewriting the
-- historical row itself (full audit trail preserved, matching the table's
-- existing "never delete, never reopen" comment).
--
-- 1. Schema: two new nullable columns on driver_fleet_assignments.
--    - reactivated_from_assignment_id uuid, self-referencing FK: which
--      historical row (if any) this row was reactivated from. Intentionally
--      NOT added to the existing column-level `grant insert`: only
--      reactivate_driver_fleet_assignment() (SECURITY DEFINER, runs as the
--      table owner) may set it, so a plain client INSERT can never fake a
--      reactivation lineage.
--    - end_reason text, CHECK-constrained to a small fixed set. Added to the
--      existing `grant update` column list so the plain "Finalizar
--      asignación" update path (driverFleetAssignmentsRepository.
--      endDriverFleetAssignment) can also record it directly, not just the
--      new RPC. Free-text elaboration reuses the existing `observations`
--      column - no separate end_notes column, per explicit instruction.
--
-- 2. RPC: public.reactivate_driver_fleet_assignment(p_payload jsonb).
--    Administrator/t1_programmer only (identical role check to this table's
--    existing RLS policies - no permission surface is widened). Single
--    atomic operation:
--      a) locks the historical row FOR UPDATE, requires end_date IS NOT NULL
--         (fleet_assignment.historical_still_active otherwise - it must
--         already be finished);
--      b) requires driver/fleet_unit status='active', trailer status='active'
--         if the historical row has one, carrier is_active=true;
--      c) finds and locks FOR UPDATE *every* currently-open
--         (end_date IS NULL) row that conflicts on driver_id, fleet_unit_id,
--         or trailer_id - never assumes there is at most one;
--      d) if any conflicts exist and p_finalize_conflicting is not true,
--         returns {status:'conflict', data:{conflicts:[...]}} with enough
--         resolved detail (driver/unit/trailer names, codes, plates) for the
--         frontend to render exactly who/what currently holds each resource,
--         without a second round-trip - mirrors the existing
--         status:'requires_confirmation' envelope create_route() already
--         uses for overallocation warnings. Nothing is closed in this branch;
--      e) if p_finalize_conflicting is true, closes every one of those
--         conflicting rows (end_date = the new assignment's start_date,
--         end_reason = p_end_reason, defaulting to 'temporary_replacement'
--         per instruction) and proceeds;
--      f) inserts the new row copying driver_id/carrier_id/fleet_unit_id/
--         trailer_id *only* from the locked historical row (never from
--         caller-supplied ids - the historical row is the single source of
--         truth for who/what gets reactivated), start_date = current_date
--         (no backdating support in this version - p_payload.start_date is
--         not accepted, parsed, or documented as input; every caller,
--         including direct RPC callers, always gets today's date),
--         end_date = null, reactivated_from_assignment_id = historical id.
--    Any failure aborts the whole function (implicit transaction) - no
--    resource is ever left mid-swap.
--
-- 3. Never touches public.routes (per-trip snapshots, already decoupled from
--    this table - see 20260813040445_fleet_driver_assignments.sql) and never
--    DELETEs or reopens (`end_date := NULL`) any driver_fleet_assignments row.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Schema
-- -----------------------------------------------------------------------------
alter table public.driver_fleet_assignments
  add column reactivated_from_assignment_id uuid,
  add column end_reason text;

alter table public.driver_fleet_assignments
  add constraint driver_fleet_assignments_reactivated_from_fkey
    foreign key (reactivated_from_assignment_id)
    references public.driver_fleet_assignments (id)
    on update restrict
    on delete restrict,
  add constraint driver_fleet_assignments_end_reason_check
    check (
      end_reason is null
      or end_reason in ('vacation', 'unit_change', 'temporary_replacement', 'assignment_ended', 'other')
    );

create index driver_fleet_assignments_reactivated_from_idx
  on public.driver_fleet_assignments (reactivated_from_assignment_id)
  where reactivated_from_assignment_id is not null;

comment on column public.driver_fleet_assignments.reactivated_from_assignment_id is
  'Historical driver_fleet_assignments row this row was recreated from via reactivate_driver_fleet_assignment(), if any. NULL for ordinary (non-reactivated) assignments. Only the RPC ever sets this - excluded from the plain client-facing column grants.';
comment on column public.driver_fleet_assignments.end_reason is
  'Optional reason recorded when this assignment was finalized (Finalizar asignación or as a resolved conflict during a reactivation). One of: vacation, unit_change, temporary_replacement, assignment_ended, other. NULL when not recorded (e.g. legacy rows, or never finalized).';

-- The plain UPDATE path (endDriverFleetAssignment) may now also set end_reason
-- directly, matching how it already sets end_date/observations.
grant update (
  trailer_id,
  end_date,
  end_reason,
  observations
) on table public.driver_fleet_assignments to authenticated;

-- -----------------------------------------------------------------------------
-- 2. RPC
-- -----------------------------------------------------------------------------
create function public.reactivate_driver_fleet_assignment(p_payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_historical_id uuid;
  v_start_date date;
  v_observations text;
  v_finalize_conflicting boolean;
  v_end_reason text;
  v_historical public.driver_fleet_assignments%rowtype;
  v_driver public.drivers%rowtype;
  v_unit public.fleet_units%rowtype;
  v_trailer public.trailers%rowtype;
  v_carrier public.carriers%rowtype;
  v_conflict record;
  v_conflicts jsonb := '[]'::jsonb;
  v_conflict_count integer := 0;
  v_finalized_ids uuid[] := '{}'::uuid[];
  v_new public.driver_fleet_assignments%rowtype;
begin
  if v_actor is null then
    raise exception using errcode = 'P0001', message = 'fleet_assignment.unauthorized';
  end if;
  if not public.is_active_user()
     or public.current_user_role() not in ('administrator'::public.app_role, 't1_programmer'::public.app_role) then
    raise exception using errcode = 'P0001', message = 'fleet_assignment.unauthorized';
  end if;

  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'fleet_assignment.invalid_payload';
  end if;

  if not p_payload ? 'historical_assignment_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'historical_assignment_id') <> 'string'
     or p_payload ->> 'historical_assignment_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'fleet_assignment.invalid_payload';
  end if;
  begin
    v_historical_id := (p_payload ->> 'historical_assignment_id')::uuid;
  exception when others then
    raise exception using errcode = 'P0001', message = 'fleet_assignment.invalid_payload';
  end;

  -- Reactivation always starts today. No backdating support in this
  -- version: p_payload.start_date is not read, parsed, or accepted as an
  -- override by any caller (including a direct RPC call) - the new
  -- assignment's start_date, and every auto-finalized conflict's end_date,
  -- are always current_date.
  v_start_date := current_date;

  if p_payload ? 'observations' and p_payload -> 'observations' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'observations') <> 'string' then
      raise exception using errcode = 'P0001', message = 'fleet_assignment.invalid_payload';
    end if;
    v_observations := nullif(pg_catalog.btrim(p_payload ->> 'observations'), '');
    if v_observations is not null and pg_catalog.length(v_observations) > 2000 then
      raise exception using errcode = 'P0001', message = 'fleet_assignment.invalid_payload';
    end if;
  end if;

  if p_payload ? 'finalize_conflicting' and pg_catalog.jsonb_typeof(p_payload -> 'finalize_conflicting') <> 'boolean' then
    raise exception using errcode = 'P0001', message = 'fleet_assignment.invalid_payload';
  end if;
  v_finalize_conflicting := coalesce((p_payload ->> 'finalize_conflicting')::boolean, false);

  if p_payload ? 'end_reason' and p_payload -> 'end_reason' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'end_reason') <> 'string'
       or (p_payload ->> 'end_reason') not in ('vacation', 'unit_change', 'temporary_replacement', 'assignment_ended', 'other') then
      raise exception using errcode = 'P0001', message = 'fleet_assignment.invalid_payload';
    end if;
    v_end_reason := p_payload ->> 'end_reason';
  else
    v_end_reason := 'temporary_replacement';
  end if;

  -- (a) Lock the historical row; it must already be finished.
  select * into v_historical from public.driver_fleet_assignments where id = v_historical_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'fleet_assignment.not_found';
  end if;
  if v_historical.end_date is null then
    raise exception using errcode = 'P0001', message = 'fleet_assignment.historical_still_active';
  end if;

  -- (b) Driver/Unidad/Carreta/Transportista must still be usable.
  select * into v_driver from public.drivers where id = v_historical.driver_id for key share;
  if not found or v_driver.status <> 'active' then
    raise exception using errcode = 'P0001', message = 'fleet_assignment.driver_inactive';
  end if;
  select * into v_unit from public.fleet_units where id = v_historical.fleet_unit_id for key share;
  if not found or v_unit.status <> 'active' then
    raise exception using errcode = 'P0001', message = 'fleet_assignment.unit_inactive';
  end if;
  if v_historical.trailer_id is not null then
    select * into v_trailer from public.trailers where id = v_historical.trailer_id for key share;
    if not found or v_trailer.status <> 'active' then
      raise exception using errcode = 'P0001', message = 'fleet_assignment.trailer_inactive';
    end if;
  end if;
  select * into v_carrier from public.carriers where id = v_historical.carrier_id for key share;
  if not found or not v_carrier.is_active then
    raise exception using errcode = 'P0001', message = 'fleet_assignment.carrier_inactive';
  end if;

  -- (c) Every currently-open row conflicting on driver_id, fleet_unit_id or
  -- trailer_id - not just the first one found.
  for v_conflict in
    select
      a.id,
      a.driver_id,
      a.fleet_unit_id,
      a.trailer_id,
      d.full_name as driver_name,
      d.code as driver_code,
      u.code as fleet_unit_code,
      u.plate as fleet_unit_plate,
      t.code as trailer_code,
      t.plate as trailer_plate,
      case
        when a.driver_id = v_historical.driver_id then 'driver'
        when a.fleet_unit_id = v_historical.fleet_unit_id then 'fleet_unit'
        else 'trailer'
      end as resource
    from public.driver_fleet_assignments a
    join public.drivers d on d.id = a.driver_id
    join public.fleet_units u on u.id = a.fleet_unit_id
    left join public.trailers t on t.id = a.trailer_id
    where a.end_date is null
      and a.id <> v_historical_id
      and (
        a.driver_id = v_historical.driver_id
        or a.fleet_unit_id = v_historical.fleet_unit_id
        or (v_historical.trailer_id is not null and a.trailer_id = v_historical.trailer_id)
      )
    order by a.id
    for update of a
  loop
    v_conflict_count := v_conflict_count + 1;
    v_conflicts := v_conflicts || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'resource', v_conflict.resource,
      'assignment_id', v_conflict.id,
      'driver_id', v_conflict.driver_id,
      'driver_name', v_conflict.driver_name,
      'driver_code', v_conflict.driver_code,
      'fleet_unit_id', v_conflict.fleet_unit_id,
      'fleet_unit_code', v_conflict.fleet_unit_code,
      'fleet_unit_plate', v_conflict.fleet_unit_plate,
      'trailer_id', v_conflict.trailer_id,
      'trailer_code', v_conflict.trailer_code,
      'trailer_plate', v_conflict.trailer_plate
    ));
    if v_finalize_conflicting then
      update public.driver_fleet_assignments
         set end_date = v_start_date,
             end_reason = v_end_reason
       where id = v_conflict.id;
      v_finalized_ids := pg_catalog.array_append(v_finalized_ids, v_conflict.id);
    end if;
  end loop;

  -- (d) Report every conflict at once; close nothing while not confirmed.
  if v_conflict_count > 0 and not v_finalize_conflicting then
    return pg_catalog.jsonb_build_object(
      'status', 'conflict',
      'data', pg_catalog.jsonb_build_object('conflicts', v_conflicts)
    );
  end if;

  -- (f) New row: driver/carrier/fleet_unit/trailer copied only from the
  -- locked historical row - never from caller-supplied ids.
  insert into public.driver_fleet_assignments (
    driver_id, carrier_id, fleet_unit_id, trailer_id,
    start_date, end_date, observations, reactivated_from_assignment_id
  ) values (
    v_historical.driver_id, v_historical.carrier_id, v_historical.fleet_unit_id, v_historical.trailer_id,
    v_start_date, null, v_observations, v_historical_id
  ) returning * into v_new;

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'assignment', pg_catalog.jsonb_build_object(
        'id', v_new.id,
        'driver_id', v_new.driver_id,
        'carrier_id', v_new.carrier_id,
        'fleet_unit_id', v_new.fleet_unit_id,
        'trailer_id', v_new.trailer_id,
        'start_date', v_new.start_date,
        'end_date', v_new.end_date,
        'observations', v_new.observations,
        'end_reason', v_new.end_reason,
        'reactivated_from_assignment_id', v_new.reactivated_from_assignment_id,
        'created_at', v_new.created_at,
        'updated_at', v_new.updated_at
      ),
      'finalized_conflicting_assignment_ids', to_jsonb(v_finalized_ids)
    )
  );
end;
$$;

alter function public.reactivate_driver_fleet_assignment(jsonb) owner to postgres;

comment on function public.reactivate_driver_fleet_assignment(jsonb) is
  'Administrator/t1_programmer only. Recreates a finished driver_fleet_assignments row (Chofer + Unidad + Carreta, copied only from the locked historical row) as a brand new open-ended row, atomically finalizing every currently-conflicting active assignment first when p_finalize_conflicting is true. The historical row is never reopened, rewritten or deleted. Returns {status:"conflict", data:{conflicts:[...]}} (closing nothing) when unresolved conflicts exist and p_finalize_conflicting is not true, or {status:"ok", data:{assignment:{...}, finalized_conflicting_assignment_ids:[...]}} on success.';

revoke execute on function public.reactivate_driver_fleet_assignment(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.reactivate_driver_fleet_assignment(jsonb) to authenticated;

commit;
