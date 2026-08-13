import type { Database } from "../../types/database";
import type {
  CreateDriverFleetAssignmentInput,
  DriverFleetAssignment,
  EndDriverFleetAssignmentInput,
} from "../../types/fleetCloud";
import {
  assertTechnicalUuid,
  CatalogRepositoryError,
  isCatalogSupabaseMode,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";

type DriverFleetAssignmentsTable =
  Database["public"]["Tables"]["driver_fleet_assignments"];
export type DriverFleetAssignmentRow = DriverFleetAssignmentsTable["Row"];
export type DriverFleetAssignmentInsert =
  DriverFleetAssignmentsTable["Insert"];
export type DriverFleetAssignmentUpdate =
  DriverFleetAssignmentsTable["Update"];
type DriverFleetAssignmentDomainRow = Pick<
  DriverFleetAssignmentRow,
  | "id"
  | "driver_id"
  | "carrier_id"
  | "fleet_unit_id"
  | "trailer_id"
  | "start_date"
  | "end_date"
  | "observations"
  | "created_at"
  | "updated_at"
>;
type SupabaseClient = typeof import("../../lib/supabase").supabase;

const ASSIGNMENT_COLUMNS =
  "id, driver_id, carrier_id, fleet_unit_id, trailer_id, start_date, end_date, observations, created_at, updated_at";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let clientPromise: Promise<SupabaseClient> | null = null;

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!isCatalogSupabaseMode()) {
    throw new CatalogRepositoryError(
      "unavailable",
      "Las asignaciones de flota Cloud solo están disponibles en modo Supabase.",
    );
  }
  if (!clientPromise) {
    clientPromise = import("../../lib/supabase").then(({ supabase }) => supabase);
  }
  return clientPromise;
}

function normalizeUuid(
  value: string,
  errorCode: "invalid_driver" | "invalid_carrier" | "invalid_fleet_unit",
  message: string,
): string {
  const normalized = value.trim();
  if (!UUID_PATTERN.test(normalized)) {
    throw new CatalogRepositoryError(errorCode, message);
  }
  return normalized;
}

function normalizeNullableUuid(
  value: string | null,
  errorCode: "invalid_trailer",
  message: string,
): string | null {
  if (value === null || value === undefined) return null;
  const normalized = value.trim();
  if (normalized === "") return null;
  if (!UUID_PATTERN.test(normalized)) {
    throw new CatalogRepositoryError(errorCode, message);
  }
  return normalized;
}

function normalizeObservations(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const normalized = value.trim();
  if (normalized === "") return null;
  if (normalized.length > 2000) {
    throw new CatalogRepositoryError(
      "invalid_observations",
      "Las observaciones no pueden superar 2000 caracteres.",
    );
  }
  return normalized;
}

function normalizeDate(
  value: string,
  errorCode: "invalid_dates",
  message: string,
): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new CatalogRepositoryError(errorCode, message);
  }
  return value;
}

export function mapDriverFleetAssignmentRowToDomain(
  row: DriverFleetAssignmentDomainRow,
): DriverFleetAssignment {
  return {
    supabaseId: row.id,
    driverId: row.driver_id,
    carrierId: row.carrier_id,
    fleetUnitId: row.fleet_unit_id,
    trailerId: row.trailer_id,
    startDate: row.start_date,
    endDate: row.end_date,
    observations: row.observations,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCreateInputToInsert(
  input: CreateDriverFleetAssignmentInput,
): DriverFleetAssignmentInsert {
  return {
    driver_id: normalizeUuid(
      input.driverId,
      "invalid_driver",
      "El identificador técnico del chofer no es válido.",
    ),
    carrier_id: normalizeUuid(
      input.carrierId,
      "invalid_carrier",
      "El identificador técnico del transportista no es válido.",
    ),
    fleet_unit_id: normalizeUuid(
      input.fleetUnitId,
      "invalid_fleet_unit",
      "El identificador técnico de la unidad no es válido.",
    ),
    trailer_id: normalizeNullableUuid(
      input.trailerId,
      "invalid_trailer",
      "El identificador técnico de la carreta no es válido.",
    ),
    start_date: normalizeDate(
      input.startDate,
      "invalid_dates",
      "La fecha de inicio no es válida.",
    ),
    observations: normalizeObservations(input.observations),
  };
}

export async function listDriverFleetAssignments(): Promise<
  DriverFleetAssignment[]
> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("driver_fleet_assignments")
      .select(ASSIGNMENT_COLUMNS)
      .order("end_date", { ascending: true, nullsFirst: true })
      .order("start_date", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapDriverFleetAssignmentRowToDomain);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function createDriverFleetAssignment(
  input: CreateDriverFleetAssignmentInput,
): Promise<DriverFleetAssignment> {
  try {
    const supabase = await getSupabaseClient();
    const payload = mapCreateInputToInsert(input);
    const { data, error } = await supabase
      .from("driver_fleet_assignments")
      .insert(payload)
      .select(ASSIGNMENT_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "La creación no devolvió una asignación.",
      );
    }
    return mapDriverFleetAssignmentRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function endDriverFleetAssignment(
  supabaseId: string,
  input: EndDriverFleetAssignmentInput,
): Promise<DriverFleetAssignment> {
  try {
    const supabase = await getSupabaseClient();
    assertTechnicalUuid(supabaseId, "la asignación");
    const payload: DriverFleetAssignmentUpdate = {
      end_date: normalizeDate(
        input.endDate,
        "invalid_dates",
        "La fecha de fin no es válida.",
      ),
    };
    if (input.observations !== undefined) {
      payload.observations = normalizeObservations(input.observations);
    }
    const { data, error } = await supabase
      .from("driver_fleet_assignments")
      .update(payload)
      .eq("id", supabaseId)
      .select(ASSIGNMENT_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "La finalización no devolvió una asignación.",
      );
    }
    return mapDriverFleetAssignmentRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export { isCatalogSupabaseMode as isDriverFleetAssignmentsSupabaseMode };
