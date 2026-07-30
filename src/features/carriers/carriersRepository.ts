import type {
  CarrierMaster,
  CreateCarrierInput,
  UpdateCarrierInput,
} from "../../types/carriers";
import type { Database } from "../../types/database";
import {
  assertTechnicalUuid,
  CatalogRepositoryError,
  isCatalogSupabaseMode,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";

type CarriersTable = Database["public"]["Tables"]["carriers"];
export type CarrierRow = CarriersTable["Row"];
export type CarrierInsert = CarriersTable["Insert"];
export type CarrierUpdate = CarriersTable["Update"];
type CarrierDomainRow = Pick<CarrierRow, "id" | "code" | "name" | "is_active">;
type SupabaseClient = typeof import("../../lib/supabase").supabase;

const CARRIER_COLUMNS = "id, code, name, is_active";
const MAX_CARRIER_NAME_LENGTH = 160;

let clientPromise: Promise<SupabaseClient> | null = null;

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!isCatalogSupabaseMode()) {
    throw new CatalogRepositoryError(
      "unavailable",
      "El catálogo remoto solo está disponible en modo Supabase.",
    );
  }
  if (!clientPromise) {
    clientPromise = import("../../lib/supabase").then(({ supabase }) => supabase);
  }
  return clientPromise;
}

function normalizeCarrierName(name: string): string {
  const normalizedName = name.trim();
  const normalizedNameLength = Array.from(normalizedName).length;
  if (
    normalizedNameLength === 0 ||
    normalizedNameLength > MAX_CARRIER_NAME_LENGTH
  ) {
    throw new CatalogRepositoryError(
      "invalid_name",
      "El nombre del transportista debe tener entre 1 y 160 caracteres.",
    );
  }
  return normalizedName;
}

export function mapCarrierRowToDomain(row: CarrierDomainRow): CarrierMaster {
  return {
    supabaseId: row.id,
    id_transportista: row.code,
    nombre: row.name,
    activo: row.is_active,
  };
}

export function mapCreateCarrierInputToInsert(
  input: CreateCarrierInput,
): CarrierInsert {
  return {
    name: normalizeCarrierName(input.nombre),
    is_active: input.activo,
  };
}

export function mapUpdateCarrierInputToUpdate(
  input: UpdateCarrierInput,
): CarrierUpdate {
  return {
    name: normalizeCarrierName(input.nombre),
    is_active: input.activo,
  };
}

function sortCarriers(items: CarrierMaster[]): CarrierMaster[] {
  return [...items].sort(
    (left, right) =>
      Number(right.activo) - Number(left.activo) ||
      left.nombre.localeCompare(right.nombre) ||
      left.id_transportista.localeCompare(right.id_transportista),
  );
}

export async function listCarriers(): Promise<CarrierMaster[]> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("carriers")
      .select(CARRIER_COLUMNS)
      .order("is_active", { ascending: false })
      .order("name")
      .order("code");
    if (error) throw error;
    return sortCarriers((data ?? []).map(mapCarrierRowToDomain));
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function createCarrier(
  input: CreateCarrierInput,
): Promise<CarrierMaster> {
  try {
    const payload = mapCreateCarrierInputToInsert(input);
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("carriers")
      .insert(payload)
      .select(CARRIER_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "La creación no devolvió un transportista.",
      );
    }
    return mapCarrierRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function updateCarrier(
  supabaseId: string,
  input: UpdateCarrierInput,
): Promise<CarrierMaster> {
  try {
    assertTechnicalUuid(supabaseId, "transportista");
    const payload = mapUpdateCarrierInputToUpdate(input);
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("carriers")
      .update(payload)
      .eq("id", supabaseId)
      .select(CARRIER_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "La actualización no devolvió un transportista.",
      );
    }
    return mapCarrierRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function setCarrierActive(
  supabaseId: string,
  activo: boolean,
): Promise<CarrierMaster> {
  try {
    assertTechnicalUuid(supabaseId, "transportista");
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("carriers")
      .update({ is_active: activo })
      .eq("id", supabaseId)
      .select(CARRIER_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "El cambio de estado no devolvió un transportista.",
      );
    }
    return mapCarrierRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export { isCatalogSupabaseMode as isCarriersSupabaseMode };
