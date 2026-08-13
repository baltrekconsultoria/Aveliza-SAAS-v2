import type { Database } from "../../types/database";
import type {
  CreateFleetUnitInput,
  FleetAssetStatus,
  FleetUnitMaster,
  FleetUnitVehicleType,
  UpdateFleetUnitInput,
} from "../../types/fleetCloud";
import {
  assertTechnicalUuid,
  CatalogRepositoryError,
  isCatalogSupabaseMode,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";

type FleetUnitsTable = Database["public"]["Tables"]["fleet_units"];
export type FleetUnitRow = FleetUnitsTable["Row"];
export type FleetUnitInsert = FleetUnitsTable["Insert"];
export type FleetUnitUpdate = FleetUnitsTable["Update"];
type FleetUnitDomainRow = Pick<
  FleetUnitRow,
  | "id"
  | "code"
  | "carrier_id"
  | "plate"
  | "description"
  | "status"
  | "vehicle_type"
  | "capacity_crates"
  | "max_payload_kg"
  | "created_at"
  | "updated_at"
>;
type SupabaseClient = typeof import("../../lib/supabase").supabase;

const FLEET_UNIT_COLUMNS =
  "id, code, carrier_id, plate, description, status, vehicle_type, capacity_crates, max_payload_kg, created_at, updated_at";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FLEET_ASSET_STATUSES: ReadonlySet<string> = new Set([
  "active",
  "inactive",
  "maintenance",
]);
const FLEET_UNIT_VEHICLE_TYPES: ReadonlySet<string> = new Set([
  "truck",
  "tractor",
]);
const FLEET_ASSET_STATUS_ORDER: Record<FleetAssetStatus, number> = {
  active: 0,
  maintenance: 1,
  inactive: 2,
};

let clientPromise: Promise<SupabaseClient> | null = null;

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!isCatalogSupabaseMode()) {
    throw new CatalogRepositoryError(
      "unavailable",
      "El catálogo remoto de unidades solo está disponible en modo Supabase.",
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

function normalizePlate(value: string): string {
  if (typeof value !== "string") {
    throw new CatalogRepositoryError(
      "invalid_plate",
      "La placa de la unidad debe tener entre 1 y 40 caracteres.",
    );
  }
  const normalized = value.trim().toUpperCase();
  const length = unicodeLength(normalized);
  if (length === 0 || length > 40) {
    throw new CatalogRepositoryError(
      "invalid_plate",
      "La placa de la unidad debe tener entre 1 y 40 caracteres.",
    );
  }
  return normalized;
}

function normalizeDescription(value: string | null): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") {
    throw new CatalogRepositoryError(
      "invalid_description",
      "La descripción no puede superar 240 caracteres.",
    );
  }
  const normalized = value.trim();
  if (normalized === "") return null;
  if (unicodeLength(normalized) > 240) {
    throw new CatalogRepositoryError(
      "invalid_description",
      "La descripción no puede superar 240 caracteres.",
    );
  }
  return normalized;
}

function assertFleetAssetStatus(
  value: unknown,
): asserts value is FleetAssetStatus {
  if (
    typeof value !== "string" ||
    !FLEET_ASSET_STATUSES.has(value)
  ) {
    throw new CatalogRepositoryError(
      "invalid_status",
      "El estado de la unidad no es válido.",
    );
  }
}

function assertFleetUnitVehicleType(
  value: unknown,
): asserts value is FleetUnitVehicleType {
  if (
    typeof value !== "string" ||
    !FLEET_UNIT_VEHICLE_TYPES.has(value)
  ) {
    throw new CatalogRepositoryError(
      "invalid_vehicle_type",
      "El tipo de vehículo no es válido.",
    );
  }
}

function normalizePositiveNumber(
  value: number | null,
  errorCode: "invalid_capacity_crates" | "invalid_max_payload_kg",
  message: string,
): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new CatalogRepositoryError(errorCode, message);
  }
  return value;
}

function normalizeFleetUnitInput(
  input: CreateFleetUnitInput | UpdateFleetUnitInput,
): FleetUnitInsert {
  assertFleetAssetStatus(input.estado);
  assertFleetUnitVehicleType(input.tipoVehiculo);
  // A tractor never has capacity of its own - forced to null here regardless
  // of what the form state happened to hold, so switching an existing Unidad
  // from Camión to Tracto can never silently keep a stale truck capacity.
  const isTractor = input.tipoVehiculo === "tractor";
  return {
    carrier_id: normalizeCarrierId(input.carrierId),
    plate: normalizePlate(input.placa),
    description: normalizeDescription(input.descripcion),
    status: input.estado,
    vehicle_type: input.tipoVehiculo,
    capacity_crates: isTractor
      ? null
      : normalizePositiveNumber(
          input.capacidadJabas,
          "invalid_capacity_crates",
          "La capacidad de jabas debe ser un número mayor a cero.",
        ),
    max_payload_kg: isTractor
      ? null
      : normalizePositiveNumber(
          input.capacidadMaximaKg,
          "invalid_max_payload_kg",
          "La capacidad máxima de carga debe ser un número mayor a cero.",
        ),
  };
}

export function mapFleetUnitRowToDomain(
  row: FleetUnitDomainRow,
): FleetUnitMaster {
  assertFleetAssetStatus(row.status);
  assertFleetUnitVehicleType(row.vehicle_type);
  return {
    supabaseId: row.id,
    codigo: row.code,
    carrierId: row.carrier_id,
    placa: row.plate,
    descripcion: row.description,
    estado: row.status,
    tipoVehiculo: row.vehicle_type,
    capacidadJabas: row.capacity_crates,
    capacidadMaximaKg: row.max_payload_kg,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapCreateFleetUnitInputToInsert(
  input: CreateFleetUnitInput,
): FleetUnitInsert {
  return normalizeFleetUnitInput(input);
}

export function mapUpdateFleetUnitInputToUpdate(
  input: UpdateFleetUnitInput,
): FleetUnitUpdate {
  return normalizeFleetUnitInput(input);
}

export function sortFleetUnits(items: FleetUnitMaster[]): FleetUnitMaster[] {
  return [...items].sort(
    (left, right) =>
      FLEET_ASSET_STATUS_ORDER[left.estado] -
        FLEET_ASSET_STATUS_ORDER[right.estado] ||
      left.placa.localeCompare(right.placa) ||
      left.codigo.localeCompare(right.codigo),
  );
}

export async function listFleetUnits(): Promise<FleetUnitMaster[]> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("fleet_units")
      .select(FLEET_UNIT_COLUMNS)
      .order("plate")
      .order("code");
    if (error) throw error;
    return sortFleetUnits((data ?? []).map(mapFleetUnitRowToDomain));
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function createFleetUnit(
  input: CreateFleetUnitInput,
): Promise<FleetUnitMaster> {
  try {
    const supabase = await getSupabaseClient();
    const payload = mapCreateFleetUnitInputToInsert(input);
    const { data, error } = await supabase
      .from("fleet_units")
      .insert(payload)
      .select(FLEET_UNIT_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "La creación no devolvió una unidad.",
      );
    }
    return mapFleetUnitRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function updateFleetUnit(
  supabaseId: string,
  input: UpdateFleetUnitInput,
): Promise<FleetUnitMaster> {
  try {
    const supabase = await getSupabaseClient();
    assertTechnicalUuid(supabaseId, "unidad");
    const payload = mapUpdateFleetUnitInputToUpdate(input);
    const { data, error } = await supabase
      .from("fleet_units")
      .update(payload)
      .eq("id", supabaseId)
      .select(FLEET_UNIT_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "La actualización no devolvió una unidad.",
      );
    }
    return mapFleetUnitRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function setFleetUnitStatus(
  supabaseId: string,
  status: FleetAssetStatus,
): Promise<FleetUnitMaster> {
  try {
    const supabase = await getSupabaseClient();
    assertTechnicalUuid(supabaseId, "unidad");
    assertFleetAssetStatus(status);
    const { data, error } = await supabase
      .from("fleet_units")
      .update({ status })
      .eq("id", supabaseId)
      .select(FLEET_UNIT_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "El cambio de estado no devolvió una unidad.",
      );
    }
    return mapFleetUnitRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export { isCatalogSupabaseMode as isFleetUnitsSupabaseMode };
