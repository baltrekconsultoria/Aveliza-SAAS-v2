import type { Database } from "../../types/database";
import type {
  CreateDriverFleetAssignmentInput,
  DriverFleetAssignment,
  EndDriverFleetAssignmentInput,
  FleetAssignmentConflict,
  FleetAssignmentEndReason,
  ReactivateDriverFleetAssignmentInput,
  ReactivateDriverFleetAssignmentResult,
} from "../../types/fleetCloud";
import {
  assertTechnicalUuid,
  CatalogRepositoryError,
  isCatalogSupabaseMode,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";

const END_REASONS: ReadonlySet<string> = new Set<FleetAssignmentEndReason>([
  "vacation",
  "unit_change",
  "temporary_replacement",
  "assignment_ended",
  "other",
]);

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
  | "end_reason"
  | "reactivated_from_assignment_id"
  | "created_at"
  | "updated_at"
>;
type SupabaseClient = typeof import("../../lib/supabase").supabase;

const ASSIGNMENT_COLUMNS =
  "id, driver_id, carrier_id, fleet_unit_id, trailer_id, start_date, end_date, observations, end_reason, reactivated_from_assignment_id, created_at, updated_at";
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
    endReason: (row.end_reason as FleetAssignmentEndReason | null) ?? null,
    reactivatedFromAssignmentId: row.reactivated_from_assignment_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeEndReason(
  value: FleetAssignmentEndReason | null | undefined,
): FleetAssignmentEndReason | null {
  if (value === null || value === undefined) return null;
  if (!END_REASONS.has(value)) {
    throw new CatalogRepositoryError(
      "invalid_end_reason",
      "El motivo de finalización no es válido.",
    );
  }
  return value;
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
    if (input.endReason !== undefined) {
      payload.end_reason = normalizeEndReason(input.endReason);
    }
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalidReactivationResponse(): never {
  throw new CatalogRepositoryError(
    "invalid_response",
    "La reactivación devolvió una respuesta con formato inválido.",
  );
}

function mapConflict(value: unknown): FleetAssignmentConflict {
  if (!isRecord(value)) invalidReactivationResponse();
  const resource = value.resource;
  if (resource !== "driver" && resource !== "fleet_unit" && resource !== "trailer") {
    invalidReactivationResponse();
  }
  return {
    resource,
    assignmentId: String(value.assignment_id ?? ""),
    driverId: String(value.driver_id ?? ""),
    driverName: String(value.driver_name ?? ""),
    driverCode: String(value.driver_code ?? ""),
    fleetUnitId: String(value.fleet_unit_id ?? ""),
    fleetUnitCode: String(value.fleet_unit_code ?? ""),
    fleetUnitPlate: String(value.fleet_unit_plate ?? ""),
    trailerId: value.trailer_id === null || value.trailer_id === undefined
      ? null
      : String(value.trailer_id),
    trailerCode: value.trailer_code === null || value.trailer_code === undefined
      ? null
      : String(value.trailer_code),
    trailerPlate: value.trailer_plate === null || value.trailer_plate === undefined
      ? null
      : String(value.trailer_plate),
  };
}

/**
 * Recreates a finished assignment (Chofer + Unidad + Carreta, exactly as they
 * were on the historical row) as a brand new open-ended row. The historical
 * row is never modified. When currently-active assignments conflict with any
 * of those resources, returns {status:"conflict", conflicts} without closing
 * anything unless input.finalizeConflicting is true.
 */
export async function reactivateDriverFleetAssignment(
  input: ReactivateDriverFleetAssignmentInput,
): Promise<ReactivateDriverFleetAssignmentResult> {
  try {
    const supabase = await getSupabaseClient();
    assertTechnicalUuid(input.historicalAssignmentId, "la asignación histórica");
    const { data, error } = await supabase.rpc("reactivate_driver_fleet_assignment", {
      p_payload: {
        historical_assignment_id: input.historicalAssignmentId,
        observations: normalizeObservations(input.observations ?? null),
        finalize_conflicting: input.finalizeConflicting ?? false,
        end_reason: normalizeEndReason(input.endReason ?? null),
      },
    });
    if (error) throw error;
    if (!isRecord(data)) invalidReactivationResponse();

    if (data.status === "conflict") {
      const conflicts = isRecord(data.data) ? data.data.conflicts : undefined;
      if (!Array.isArray(conflicts)) invalidReactivationResponse();
      return { status: "conflict", conflicts: conflicts.map(mapConflict) };
    }
    if (data.status === "ok") {
      if (!isRecord(data.data) || !isRecord(data.data.assignment)) {
        invalidReactivationResponse();
      }
      const assignmentRow = data.data.assignment as unknown as DriverFleetAssignmentDomainRow;
      const finalizedIds = Array.isArray(data.data.finalized_conflicting_assignment_ids)
        ? data.data.finalized_conflicting_assignment_ids.map((id) => String(id))
        : [];
      return {
        status: "ok",
        assignment: mapDriverFleetAssignmentRowToDomain(assignmentRow),
        finalizedConflictingAssignmentIds: finalizedIds,
      };
    }
    return invalidReactivationResponse();
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export { isCatalogSupabaseMode as isDriverFleetAssignmentsSupabaseMode };
