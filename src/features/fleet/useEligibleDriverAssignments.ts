import { useMemo } from "react";
import type { CatalogRepositoryError } from "../catalog/catalogRepositorySupport";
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
  fleetUnitCapacityCrates: number | null;
  fleetUnitMaxPayloadKg: number | null;
  trailerId: string;
  trailerCode: string;
  trailerPlate: string | null;
  trailerCapacityCrates: number | null;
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
// whose Unidad and Trailer both exist and are active, optionally narrowed
// to a given Transportista (the Purchase Order's carrier_id). This is the
// same "vigente" semantics Gestión de Flota already uses; kept here as a
// small composition of the existing catalog hooks so it can be reused when
// update_route UI is built later, without any new backend.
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
      if (!assignment.trailerId || !trailer || trailer.estado !== "active") {
        continue;
      }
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
        fleetUnitCapacityCrates: fleetUnit.capacidadJabas,
        fleetUnitMaxPayloadKg: fleetUnit.capacidadMaximaKg,
        trailerId: trailer.supabaseId,
        trailerCode: trailer.codigo,
        trailerPlate: trailer.placa,
        trailerCapacityCrates: trailer.capacidadJabas,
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
