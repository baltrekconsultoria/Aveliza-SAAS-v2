import { useMemo } from "react";
import type { CatalogRepositoryError } from "../catalog/catalogRepositorySupport";
import type { FleetUnitVehicleType } from "../../types/fleetCloud";
import { useCarriers } from "../carriers/useCarriers";
import { useDrivers } from "../drivers/useDrivers";
import { useFleetUnits } from "../fleetUnits/useFleetUnits";
import { useTrailers } from "../trailers/useTrailers";
import { useDriverFleetAssignments } from "./useDriverFleetAssignments";

export interface EligibleDriverAssignment {
  assignmentId: string;
  driverId: string;
  driverCode: string;
  driverName: string;
  carrierId: string;
  carrierName: string;
  fleetUnitId: string;
  fleetUnitCode: string;
  fleetUnitPlate: string;
  vehicleType: FleetUnitVehicleType;
  fleetUnitCapacityCrates: number | null;
  fleetUnitMaxPayloadKg: number | null;
  // Optional for a truck (may run without a trailer), always present for a
  // tractor (a tractor without an active trailer never becomes eligible —
  // see the filter below).
  trailerId: string | null;
  trailerCode: string | null;
  trailerPlate: string | null;
  trailerCapacityCrates: number | null;
  trailerMaxPayloadKg: number | null;
  startDate: string;
}

export interface UseEligibleDriverAssignmentsResult {
  assignments: EligibleDriverAssignment[];
  isLoading: boolean;
  hasLoaded: boolean;
  error: CatalogRepositoryError | null;
  refresh: () => void;
}

// Resolves which Choferes are actually schedulable for a Route: active,
// with a currently open (end_date IS NULL) driver_fleet_assignments row
// whose Unidad is active, optionally narrowed to a given Transportista (the
// Purchase Order's carrier_id). This is the same "vigente" semantics
// Gestión de Flota already uses; kept here as a small composition of the
// existing catalog hooks so it can be reused when update_route UI is built
// later, without any new backend.
//
// Trailer requirement depends on vehicle_type (FLEET-CAPACITY-V2): a Camión
// may run with or without a Trailer (optional, must be active when
// present); a Tracto has no capacity of its own and is never eligible
// without an active Trailer attached.
//
// Carrier match is checked against driver_fleet_assignments.carrier_id only
// (never drivers.carrier_id): the assignment is the operational source of
// truth for "which Transportista this Chofer is currently driving for" —
// drivers.carrier_id is a separate, nullable, display-oriented field with no
// guaranteed reconciliation to the current assignment, so treating both as
// independently required would risk excluding a Chofer whose assignment is
// correct but whose driver-level carrier_id is stale or unset.
// Does NOT require drivers.profile_id: that column only gates the Chofer's
// own Auth login for Mi Carga, not whether T1/Admin may schedule them.
export function useEligibleDriverAssignments(
  carrierId: string | null,
): UseEligibleDriverAssignmentsResult {
  const driversHook = useDrivers();
  const carriersHook = useCarriers();
  const fleetUnitsHook = useFleetUnits();
  const trailersHook = useTrailers();
  const assignmentsHook = useDriverFleetAssignments();

  const assignments = useMemo(() => {
    const driversById = new Map(
      driversHook.drivers.map((driver) => [driver.supabaseId, driver]),
    );
    const carriersById = new Map(
      carriersHook.carriers.map((carrier) => [carrier.supabaseId, carrier]),
    );
    const fleetUnitsById = new Map(
      fleetUnitsHook.fleetUnits.map((unit) => [unit.supabaseId, unit]),
    );
    const trailersById = new Map(
      trailersHook.trailers.map((trailer) => [trailer.supabaseId, trailer]),
    );

    const openAssignmentsByDriver = new Map<
      string,
      typeof assignmentsHook.assignments
    >();
    for (const assignment of assignmentsHook.assignments) {
      if (assignment.endDate !== null) continue;
      const list = openAssignmentsByDriver.get(assignment.driverId) ?? [];
      list.push(assignment);
      openAssignmentsByDriver.set(assignment.driverId, list);
    }

    const eligible: EligibleDriverAssignment[] = [];
    for (const [driverIdKey, openAssignments] of openAssignmentsByDriver) {
      if (openAssignments.length > 1) {
        // Should be impossible: a DB partial unique index enforces one open
        // assignment per driver. If it ever happens, never guess which one
        // is correct — exclude the driver until Gestión de Flota is fixed.
        console.error(
          `Chofer ${driverIdKey} tiene ${openAssignments.length} asignaciones de flota activas simultáneas; se excluye del selector de Ruta.`,
        );
        continue;
      }
      const assignment = openAssignments[0];
      const driver = driversById.get(assignment.driverId);
      const carrier = carriersById.get(assignment.carrierId);
      const fleetUnit = fleetUnitsById.get(assignment.fleetUnitId);
      const trailer = assignment.trailerId
        ? trailersById.get(assignment.trailerId)
        : undefined;

      if (!driver || driver.estado !== "active") continue;
      if (!carrier) continue;
      if (!fleetUnit || fleetUnit.estado !== "active") continue;
      // A Trailer is only required to be active when one is actually
      // attached — a Camión may run without one. A Tracto has zero capacity
      // of its own (see fleet_units_tractor_has_no_own_capacity_check) and
      // is never eligible without an active Trailer to supply it.
      if (assignment.trailerId && (!trailer || trailer.estado !== "active")) {
        continue;
      }
      if (fleetUnit.tipoVehiculo === "tractor" && !trailer) continue;
      if (carrierId && assignment.carrierId !== carrierId) continue;

      eligible.push({
        assignmentId: assignment.supabaseId,
        driverId: driver.supabaseId,
        driverCode: driver.codigo,
        driverName: driver.nombreCompleto,
        carrierId: carrier.supabaseId,
        carrierName: carrier.nombre,
        fleetUnitId: fleetUnit.supabaseId,
        fleetUnitCode: fleetUnit.codigo,
        fleetUnitPlate: fleetUnit.placa,
        vehicleType: fleetUnit.tipoVehiculo,
        fleetUnitCapacityCrates: fleetUnit.capacidadJabas,
        fleetUnitMaxPayloadKg: fleetUnit.capacidadMaximaKg,
        trailerId: trailer?.supabaseId ?? null,
        trailerCode: trailer?.codigo ?? null,
        trailerPlate: trailer?.placa ?? null,
        trailerCapacityCrates: trailer?.capacidadJabas ?? null,
        trailerMaxPayloadKg: trailer?.capacidadMaximaKg ?? null,
        startDate: assignment.startDate,
      });
    }
    eligible.sort((a, b) => a.driverName.localeCompare(b.driverName));
    return eligible;
  }, [
    assignmentsHook.assignments,
    carrierId,
    carriersHook.carriers,
    driversHook.drivers,
    fleetUnitsHook.fleetUnits,
    trailersHook.trailers,
  ]);

  const isLoading =
    driversHook.isLoading ||
    carriersHook.isLoading ||
    fleetUnitsHook.isLoading ||
    trailersHook.isLoading ||
    assignmentsHook.isLoading;
  const hasLoaded = assignmentsHook.hasLoaded;
  const error =
    assignmentsHook.error ??
    driversHook.error ??
    carriersHook.error ??
    fleetUnitsHook.error ??
    trailersHook.error;

  const refresh = () => {
    void assignmentsHook.refresh().catch(() => undefined);
    void driversHook.refresh().catch(() => undefined);
    void carriersHook.refresh().catch(() => undefined);
    void fleetUnitsHook.refresh().catch(() => undefined);
    void trailersHook.refresh().catch(() => undefined);
  };

  return { assignments, isLoading, hasLoaded, error, refresh };
}
