import type { Database } from "../../types/database";
import type {
  CreateDriverInput,
  DriverMaster,
  DriverMasterStatus,
  UpdateDriverInput,
} from "../../types/fleetCloud";
import {
  assertTechnicalUuid,
  CatalogRepositoryError,
  isCatalogSupabaseMode,
  normalizeCatalogRepositoryError,
  type CatalogRepositoryErrorCode,
} from "../catalog/catalogRepositorySupport";

type DriversTable = Database["public"]["Tables"]["drivers"];
export type DriverRow = DriversTable["Row"];
export type DriverInsert = DriversTable["Insert"];
export type DriverUpdate = DriversTable["Update"];
type DriverDomainRow = Pick<
  DriverRow,
  | "id"
  | "code"
  | "carrier_id"
  | "full_name"
  | "document_number"
  | "license_number"
  | "license_category"
  | "phone"
  | "email"
  | "status"
  | "observations"
  | "created_at"
  | "updated_at"
>;
type SupabaseClient = typeof import("../../lib/supabase").supabase;

const DRIVER_COLUMNS =
  "id, code, carrier_id, full_name, document_number, license_number, license_category, phone, email, status, observations, created_at, updated_at";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DRIVER_STATUSES: ReadonlySet<string> = new Set([
  "active",
  "inactive",
  "suspended",
]);
const DRIVER_STATUS_ORDER: Record<DriverMasterStatus, number> = {
  active: 0,
  suspended: 1,
  inactive: 2,
};

let clientPromise: Promise<SupabaseClient> | null = null;

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!isCatalogSupabaseMode()) {
    throw new CatalogRepositoryError(
      "unavailable",
      "El catálogo remoto de choferes solo está disponible en modo Supabase.",
    );
  }
  if (!clientPromise) {
    clientPromise = import("../../lib/supabase").then(({ supabase }) => supabase);
  }
  return clientPromise;
}

function unicodeLength(value: string): number {
  return Array.from(value).length;
}

function normalizeRequiredText(
  value: string,
  maxLength: number,
  errorCode: CatalogRepositoryErrorCode,
  message: string,
  uppercase = false,
): string {
  if (typeof value !== "string") {
    throw new CatalogRepositoryError(errorCode, message);
  }
  const normalized = uppercase ? value.trim().toUpperCase() : value.trim();
  const length = unicodeLength(normalized);
  if (length === 0 || length > maxLength) {
    throw new CatalogRepositoryError(errorCode, message);
  }
  return normalized;
}

function normalizeOptionalText(
  value: string | null,
  maxLength: number,
  errorCode: CatalogRepositoryErrorCode,
  message: string,
): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") {
    throw new CatalogRepositoryError(errorCode, message);
  }
  const normalized = value.trim();
  if (normalized === "") return null;
  if (unicodeLength(normalized) > maxLength) {
    throw new CatalogRepositoryError(errorCode, message);
  }
  return normalized;
}

function normalizeCarrierId(value: string | null): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") {
    throw new CatalogRepositoryError(
      "invalid_carrier",
      "El identificador técnico del transportista no es válido.",
    );
  }
  const normalized = value.trim();
  if (normalized === "") return null;
  if (!UUID_PATTERN.test(normalized)) {
    throw new CatalogRepositoryError(
      "invalid_carrier",
      "El identificador técnico del transportista no es válido.",
    );
  }
  return normalized;
}

function assertDriverStatus(value: unknown): asserts value is DriverMasterStatus {
  if (typeof value !== "string" || !DRIVER_STATUSES.has(value)) {
    throw new CatalogRepositoryError(
      "invalid_status",
      "El estado del chofer no es válido.",
    );
  }
}

function normalizeDriverInput(
  input: CreateDriverInput | UpdateDriverInput,
): DriverInsert {
  assertDriverStatus(input.estado);
  return {
    carrier_id: normalizeCarrierId(input.carrierId),
    full_name: normalizeRequiredText(
      input.nombreCompleto,
      160,
      "invalid_name",
      "El nombre completo debe tener entre 1 y 160 caracteres.",
    ),
    document_number: normalizeRequiredText(
      input.numeroDocumento,
      64,
      "invalid_document_number",
      "El documento debe tener entre 1 y 64 caracteres.",
      true,
    ),
    license_number: normalizeRequiredText(
      input.numeroLicencia,
      64,
      "invalid_license_number",
      "La licencia debe tener entre 1 y 64 caracteres.",
      true,
    ),
    license_category: normalizeRequiredText(
      input.categoriaLicencia,
      80,
      "invalid_license_category",
      "La categoría de licencia debe tener entre 1 y 80 caracteres.",
    ),
    phone: normalizeOptionalText(
      input.telefono,
      40,
      "invalid_phone",
      "El teléfono no puede superar 40 caracteres.",
    ),
    email: normalizeOptionalText(
      input.correo,
      254,
      "invalid_email",
      "El correo no puede superar 254 caracteres.",
    ),
    status: input.estado,
    observations: normalizeOptionalText(
      input.observaciones,
      2000,
      "invalid_observations",
      "Las observaciones no pueden superar 2000 caracteres.",
    ),
  };
}

export function mapDriverRowToDomain(row: DriverDomainRow): DriverMaster {
  assertDriverStatus(row.status);
  return {
    supabaseId: row.id,
    codigo: row.code,
    carrierId: row.carrier_id,
    nombreCompleto: row.full_name,
    numeroDocumento: row.document_number,
    numeroLicencia: row.license_number,
    categoriaLicencia: row.license_category,
    telefono: row.phone,
    correo: row.email,
    estado: row.status,
    observaciones: row.observations,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapCreateDriverInputToInsert(
  input: CreateDriverInput,
): DriverInsert {
  return normalizeDriverInput(input);
}

export function mapUpdateDriverInputToUpdate(
  input: UpdateDriverInput,
): DriverUpdate {
  return normalizeDriverInput(input);
}

export function sortDrivers(items: DriverMaster[]): DriverMaster[] {
  return [...items].sort(
    (left, right) =>
      DRIVER_STATUS_ORDER[left.estado] - DRIVER_STATUS_ORDER[right.estado] ||
      left.nombreCompleto.localeCompare(right.nombreCompleto) ||
      left.codigo.localeCompare(right.codigo),
  );
}

export async function listDrivers(): Promise<DriverMaster[]> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("drivers")
      .select(DRIVER_COLUMNS)
      .order("full_name")
      .order("code");
    if (error) throw error;
    return sortDrivers((data ?? []).map(mapDriverRowToDomain));
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function createDriver(
  input: CreateDriverInput,
): Promise<DriverMaster> {
  try {
    const supabase = await getSupabaseClient();
    const payload = mapCreateDriverInputToInsert(input);
    const { data, error } = await supabase
      .from("drivers")
      .insert(payload)
      .select(DRIVER_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "La creación no devolvió un chofer.",
      );
    }
    return mapDriverRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function updateDriver(
  supabaseId: string,
  input: UpdateDriverInput,
): Promise<DriverMaster> {
  try {
    const supabase = await getSupabaseClient();
    assertTechnicalUuid(supabaseId, "chofer");
    const payload = mapUpdateDriverInputToUpdate(input);
    const { data, error } = await supabase
      .from("drivers")
      .update(payload)
      .eq("id", supabaseId)
      .select(DRIVER_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "La actualización no devolvió un chofer.",
      );
    }
    return mapDriverRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function setDriverStatus(
  supabaseId: string,
  status: DriverMasterStatus,
): Promise<DriverMaster> {
  try {
    const supabase = await getSupabaseClient();
    assertTechnicalUuid(supabaseId, "chofer");
    assertDriverStatus(status);
    const { data, error } = await supabase
      .from("drivers")
      .update({ status })
      .eq("id", supabaseId)
      .select(DRIVER_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "El cambio de estado no devolvió un chofer.",
      );
    }
    return mapDriverRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export { isCatalogSupabaseMode as isDriversSupabaseMode };
