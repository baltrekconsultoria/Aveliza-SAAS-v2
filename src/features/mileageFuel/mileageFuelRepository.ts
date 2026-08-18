import type {
  CreateMileageLogInput,
  CreateMileageLogResult,
  MileageLogVehicleResolution,
  MonthlyMileageFuelReport,
  MonthlyMileageFuelReportParams,
  MyMileageLog,
} from "../../types/mileageFuel";
import {
  isMileageFuelSupabaseMode,
  MileageFuelRepositoryError,
  normalizeMileageFuelRepositoryError,
  parseCreateMileageLogResult,
  parseMileageLogVehicleResolution,
  parseMonthlyMileageFuelReport,
  parseMyMileageLogsResult,
} from "./mileageFuelRepositorySupport";

type SupabaseClient = typeof import("../../lib/supabase").supabase;

let clientPromise: Promise<SupabaseClient> | null = null;

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!isMileageFuelSupabaseMode()) {
    throw new MileageFuelRepositoryError(
      "unavailable",
      "Kilometraje y combustible solo está disponible en modo Supabase.",
    );
  }
  if (!clientPromise) {
    clientPromise = import("../../lib/supabase")
      .then(({ supabase }) => supabase)
      .catch((error: unknown) => {
        clientPromise = null;
        throw error;
      });
  }
  return clientPromise;
}

export async function resolveMileageLogVehicle(routeIds: string[]): Promise<MileageLogVehicleResolution> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc("driver_resolve_mileage_log_vehicle", {
      p_payload: { route_ids: routeIds },
    });
    if (error) throw error;
    return parseMileageLogVehicleResolution(data);
  } catch (error) {
    throw normalizeMileageFuelRepositoryError(error);
  }
}

export async function createMileageFuelLog(input: CreateMileageLogInput): Promise<CreateMileageLogResult> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc("driver_create_mileage_fuel_log", {
      p_payload: {
        log_date: input.logDate,
        fuel_type_id: input.fuelTypeId,
        notes: input.notes ?? null,
        routes: input.routes.map((route) => ({
          route_id: route.routeId,
          trip_direction: route.tripDirection,
          odometer_start_km: route.odometerStartKm,
          odometer_end_km: route.odometerEndKm,
          fuel_quantity: route.fuelQuantity,
          fuel_unit: route.fuelUnit,
        })),
      },
    });
    if (error) throw error;
    return parseCreateMileageLogResult(data);
  } catch (error) {
    throw normalizeMileageFuelRepositoryError(error);
  }
}

export async function listMyMileageFuelLogs(): Promise<MyMileageLog[]> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc("driver_my_mileage_fuel_logs", { p_payload: {} });
    if (error) throw error;
    return parseMyMileageLogsResult(data);
  } catch (error) {
    throw normalizeMileageFuelRepositoryError(error);
  }
}

export async function getMonthlyMileageFuelReport(
  params: MonthlyMileageFuelReportParams,
): Promise<MonthlyMileageFuelReport> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc("admin_monthly_mileage_fuel_report", {
      p_payload: {
        year: params.year,
        month: params.month ?? null,
        fleet_unit_id: params.fleetUnitId ?? null,
        driver_id: params.driverId ?? null,
      },
    });
    if (error) throw error;
    return parseMonthlyMileageFuelReport(data);
  } catch (error) {
    throw normalizeMileageFuelRepositoryError(error);
  }
}

export { isMileageFuelSupabaseMode };
