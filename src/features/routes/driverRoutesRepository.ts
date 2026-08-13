import type { DriverRouteDetail, DriverRouteSummary } from "../../types/driverRoutesCloud";
import {
  DriverRouteRepositoryError,
  isDriverRoutesSupabaseMode,
  normalizeDriverRouteRepositoryError,
  parseDriverMyRoutesResult,
  parseDriverRouteDetail,
} from "./driverRoutesRepositorySupport";

type SupabaseClient = typeof import("../../lib/supabase").supabase;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeRouteId(value: string): string {
  const normalized = value.trim();
  if (!UUID_PATTERN.test(normalized)) {
    throw new DriverRouteRepositoryError(
      "invalid_payload",
      "El identificador técnico de la Ruta no es válido.",
    );
  }
  return normalized;
}

let clientPromise: Promise<SupabaseClient> | null = null;

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!isDriverRoutesSupabaseMode()) {
    throw new DriverRouteRepositoryError(
      "unavailable",
      "Mi Carga solo está disponible en modo Supabase.",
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

export async function listMyRoutes(): Promise<DriverRouteSummary[]> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc("driver_my_routes", {
      p_payload: {},
    });
    if (error) throw error;
    return parseDriverMyRoutesResult(data);
  } catch (error) {
    throw normalizeDriverRouteRepositoryError(error);
  }
}

export async function getMyRouteDetail(
  routeId: string,
): Promise<DriverRouteDetail> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.rpc("driver_route_detail", {
      p_payload: { route_id: normalizeRouteId(routeId) },
    });
    if (error) throw error;
    return parseDriverRouteDetail(data);
  } catch (error) {
    throw normalizeDriverRouteRepositoryError(error);
  }
}

export { isDriverRoutesSupabaseMode };
