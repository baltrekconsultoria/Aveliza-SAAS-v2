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
  // The assigned fleet Unidad's own carrier (fleet_units.carrier_id), shown
  // as "Transportista" on the vigente assignment - never the Trailer's and
  // never the Driver's own carrier_id (that field only gates eligibility,
  // see the filtering note below). NULL means the Unidad has no fixed
  // Transportista.
  carrierId: string | null;
  carrierCode: string | null;
  carrierName: string | null;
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
// Carrier match is checked against drivers.carrier_id (nullable): a Chofer
// with no carrier_id is "flexible" and stays eligible regardless of which
// Transportista (if any) the Purchase Order specifies — see the
// OPTIONAL-CARRIER checkpoint. driver_fleet_assignments.carrier_id is
// deliberately NOT used here: it is required (NOT NULL) business metadata
// for the roster pairing itself, not a compatibility rule, and using it
// would make "flexible Chofer" impossible to express (it can never be
// null). Cross-carrier fleet pairings are allowed by design: a Chofer's own
// carrier never has to match their assigned Unidad's or Carreta's carrier.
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
      const fleetUnit = fleetUnitsById.get(assignment.fleetUnitId);
      const trailer = assignment.trailerId
        ? trailersById.get(assignment.trailerId)
        : undefined;

      if (!driver || driver.estado !== "active") continue;
      if (!fleetUnit || fleetUnit.estado !== "active") continue;
      // A Trailer is only required to be active when one is actually
      // attached — a Camión may run without one. A Tracto has zero capacity
      // of its own (see fleet_units_tractor_has_no_own_capacity_check) and
      // is never eligible without an active Trailer to supply it.
      if (assignment.trailerId && (!trailer || trailer.estado !== "active")) {
        continue;
      }
      if (fleetUnit.tipoVehiculo === "tractor" && !trailer) continue;
      // Flexible Chofer (driver.carrierId === null) always stays eligible;
      // otherwise it must match the Purchase Order's carrier when one is set.
      if (carrierId && driver.carrierId !== null && driver.carrierId !== carrierId) {
        continue;
      }
      // Displayed "Transportista" for the vigente assignment is the fleet
      // Unidad's own carrier (fleet_units.carrier_id), never the Trailer's
      // and never the Driver's own carrier_id (that field only gates
      // eligibility above - a "flexible" Driver can be paired with a Unidad
      // that does have a Transportista, and the assignment block must show
      // that Unidad's real Transportista, not "Sin transportista").
      const unitCarrier = fleetUnit.carrierId
        ? carriersById.get(fleetUnit.carrierId)
        : undefined;

      eligible.push({
        assignmentId: assignment.supabaseId,
        driverId: driver.supabaseId,
        driverCode: driver.codigo,
        driverName: driver.nombreCompleto,
        carrierId: unitCarrier?.supabaseId ?? null,
        carrierCode: unitCarrier?.id_transportista ?? null,
        carrierName: unitCarrier?.nombre ?? null,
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
