import type {
  CreateMileageLogInput,
  CreateMileageLogResult,
  MileageLogVehicleOption,
  MonthlyMileageFuelReport,
  MonthlyMileageFuelReportParams,
  MyMileageLog,
} from "../../types/mileageFuel";
import {
  isMileageFuelSupabaseMode,
  MileageFuelRepositoryError,
  normalizeMileageFuelRepositoryError,
  parseCreateMileageLogResult,
  parseMileageLogVehicleOptions,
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

export async function getMileageLogVehicleOptions(): Promise<MileageLogVehicleOption[]> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc("driver_mileage_log_vehicle_options", { p_payload: {} });
    if (error) throw error;
    return parseMileageLogVehicleOptions(data);
  } catch (error) {
    throw normalizeMileageFuelRepositoryError(error);
  }
}

export async function createMileageFuelLog(input: CreateMileageLogInput): Promise<CreateMileageLogResult> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc("driver_create_mileage_fuel_log", {
      p_payload: {
        fleet_unit_id: input.fleetUnitId,
        odometer_km: input.odometerKm,
        fuel_type_id: input.fuelTypeId,
        fuel_quantity: input.fuelQuantity,
        fuel_unit: input.fuelUnit,
        trip_direction: input.tripDirection ?? null,
        route_ids: input.routeIds ?? [],
        notes: input.notes ?? null,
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
