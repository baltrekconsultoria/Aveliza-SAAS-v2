import type { Database } from "../../types/database";
import type {
  CreateTrailerInput,
  FleetAssetStatus,
  TrailerAssetType,
  TrailerMaster,
  UpdateTrailerInput,
} from "../../types/fleetCloud";
import {
  assertTechnicalUuid,
  CatalogRepositoryError,
  isCatalogSupabaseMode,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";

type TrailersTable = Database["public"]["Tables"]["trailers"];
export type TrailerRow = TrailersTable["Row"];
export type TrailerInsert = TrailersTable["Insert"];
export type TrailerUpdate = TrailersTable["Update"];
type TrailerDomainRow = Pick<
  TrailerRow,
  | "id"
  | "code"
  | "carrier_id"
  | "plate"
  | "asset_type"
  | "description"
  | "status"
  | "capacity_crates"
  | "max_payload_kg"
  | "created_at"
  | "updated_at"
>;
type SupabaseClient = typeof import("../../lib/supabase").supabase;

const TRAILER_COLUMNS =
  "id, code, carrier_id, plate, asset_type, description, status, capacity_crates, max_payload_kg, created_at, updated_at";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FLEET_ASSET_STATUSES: ReadonlySet<string> = new Set([
  "active",
  "inactive",
  "maintenance",
]);
const TRAILER_ASSET_TYPES: ReadonlySet<string> = new Set([
  "trailer",
  "container",
  "other",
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
      "El catálogo remoto de carretas solo está disponible en modo Supabase.",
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

function normalizePlate(value: string | null): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") {
    throw new CatalogRepositoryError(
      "invalid_plate",
      "La placa de la carreta no puede superar 40 caracteres.",
    );
  }
  const normalized = value.trim().toUpperCase();
  if (normalized === "") return null;
  if (unicodeLength(normalized) > 40) {
    throw new CatalogRepositoryError(
      "invalid_plate",
      "La placa de la carreta no puede superar 40 caracteres.",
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
      "El estado de la carreta no es válido.",
    );
  }
}

function assertTrailerAssetType(
  value: unknown,
): asserts value is TrailerAssetType {
  if (
    typeof value !== "string" ||
    !TRAILER_ASSET_TYPES.has(value)
  ) {
    throw new CatalogRepositoryError(
      "invalid_asset_type",
      "El tipo de activo remolcado no es válido.",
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

function normalizeTrailerInput(
  input: CreateTrailerInput | UpdateTrailerInput,
): TrailerInsert {
  assertFleetAssetStatus(input.estado);
  assertTrailerAssetType(input.tipoActivo);
  return {
    carrier_id: normalizeCarrierId(input.carrierId),
    plate: normalizePlate(input.placa),
    asset_type: input.tipoActivo,
    description: normalizeDescription(input.descripcion),
    status: input.estado,
    capacity_crates: normalizePositiveNumber(
      input.capacidadJabas,
      "invalid_capacity_crates",
      "La capacidad de jabas debe ser un número mayor a cero.",
    ),
    max_payload_kg: normalizePositiveNumber(
      input.capacidadMaximaKg,
      "invalid_max_payload_kg",
      "La capacidad máxima de carga debe ser un número mayor a cero.",
    ),
  };
}

export function mapTrailerRowToDomain(
  row: TrailerDomainRow,
): TrailerMaster {
  assertFleetAssetStatus(row.status);
  assertTrailerAssetType(row.asset_type);
  return {
    supabaseId: row.id,
    codigo: row.code,
    carrierId: row.carrier_id,
    placa: row.plate,
    tipoActivo: row.asset_type,
    descripcion: row.description,
    estado: row.status,
    capacidadJabas: row.capacity_crates,
    capacidadMaximaKg: row.max_payload_kg,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapCreateTrailerInputToInsert(
  input: CreateTrailerInput,
): TrailerInsert {
  return normalizeTrailerInput(input);
}

export function mapUpdateTrailerInputToUpdate(
  input: UpdateTrailerInput,
): TrailerUpdate {
  return normalizeTrailerInput(input);
}

export function sortTrailers(items: TrailerMaster[]): TrailerMaster[] {
  return [...items].sort((left, right) => {
    const statusOrder =
      FLEET_ASSET_STATUS_ORDER[left.estado] -
      FLEET_ASSET_STATUS_ORDER[right.estado];
    if (statusOrder !== 0) return statusOrder;

    // Los activos con placa aparecen antes que los identificados solo por código.
    if (left.placa !== null && right.placa === null) return -1;
    if (left.placa === null && right.placa !== null) return 1;

    const labelComparison = (left.placa ?? left.descripcion ?? "").localeCompare(
      right.placa ?? right.descripcion ?? "",
    );
    return labelComparison || left.codigo.localeCompare(right.codigo);
  });
}

export async function listTrailers(): Promise<TrailerMaster[]> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("trailers")
      .select(TRAILER_COLUMNS)
      .order("plate", { nullsFirst: true })
      .order("description")
      .order("code");
    if (error) throw error;
    return sortTrailers((data ?? []).map(mapTrailerRowToDomain));
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function createTrailer(
  input: CreateTrailerInput,
): Promise<TrailerMaster> {
  try {
    const supabase = await getSupabaseClient();
    const payload = mapCreateTrailerInputToInsert(input);
    const { data, error } = await supabase
      .from("trailers")
      .insert(payload)
      .select(TRAILER_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "La creación no devolvió una carreta.",
      );
    }
    return mapTrailerRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function updateTrailer(
  supabaseId: string,
  input: UpdateTrailerInput,
): Promise<TrailerMaster> {
  try {
    const supabase = await getSupabaseClient();
    assertTechnicalUuid(supabaseId, "carreta");
    const payload = mapUpdateTrailerInputToUpdate(input);
    const { data, error } = await supabase
      .from("trailers")
      .update(payload)
      .eq("id", supabaseId)
      .select(TRAILER_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "La actualización no devolvió una carreta.",
      );
    }
    return mapTrailerRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function setTrailerStatus(
  supabaseId: string,
  status: FleetAssetStatus,
): Promise<TrailerMaster> {
  try {
    const supabase = await getSupabaseClient();
    assertTechnicalUuid(supabaseId, "carreta");
    assertFleetAssetStatus(status);
    const { data, error } = await supabase
      .from("trailers")
      .update({ status })
      .eq("id", supabaseId)
      .select(TRAILER_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "El cambio de estado no devolvió una carreta.",
      );
    }
    return mapTrailerRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export { isCatalogSupabaseMode as isTrailersSupabaseMode };
