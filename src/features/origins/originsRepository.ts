import type {
  CreateOriginInput,
  OriginMaster,
  UpdateOriginInput,
} from "../../types/origins";
import type { Database } from "../../types/database";
import {
  assertTechnicalUuid,
  CatalogRepositoryError,
  isCatalogSupabaseMode,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";

type OriginsTable = Database["public"]["Tables"]["origins"];
export type OriginRow = OriginsTable["Row"];
export type OriginInsert = OriginsTable["Insert"];
export type OriginUpdate = OriginsTable["Update"];
type OriginDomainRow = Pick<OriginRow, "id" | "code" | "name" | "is_active">;
type SupabaseClient = typeof import("../../lib/supabase").supabase;

const ORIGIN_COLUMNS = "id, code, name, is_active";
const MAX_ORIGIN_NAME_LENGTH = 160;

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

function normalizeOriginName(name: string): string {
  const normalizedName = name.trim();
  const normalizedNameLength = Array.from(normalizedName).length;
  if (
    normalizedNameLength === 0 ||
    normalizedNameLength > MAX_ORIGIN_NAME_LENGTH
  ) {
    throw new CatalogRepositoryError(
      "invalid_name",
      "El nombre del origen debe tener entre 1 y 160 caracteres.",
    );
  }
  return normalizedName;
}

export function mapOriginRowToDomain(row: OriginDomainRow): OriginMaster {
  return {
    supabaseId: row.id,
    id_origen: row.code,
    nombre: row.name,
    activo: row.is_active,
  };
}

export function mapCreateOriginInputToInsert(
  input: CreateOriginInput,
): OriginInsert {
  return {
    name: normalizeOriginName(input.nombre),
    is_active: input.activo,
  };
}

export function mapUpdateOriginInputToUpdate(
  input: UpdateOriginInput,
): OriginUpdate {
  return {
    name: normalizeOriginName(input.nombre),
    is_active: input.activo,
  };
}

function sortOrigins(items: OriginMaster[]): OriginMaster[] {
  return [...items].sort(
    (left, right) =>
      Number(right.activo) - Number(left.activo) ||
      left.nombre.localeCompare(right.nombre) ||
      left.id_origen.localeCompare(right.id_origen),
  );
}

export async function listOrigins(): Promise<OriginMaster[]> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("origins")
      .select(ORIGIN_COLUMNS)
      .order("is_active", { ascending: false })
      .order("name")
      .order("code");
    if (error) throw error;
    return sortOrigins((data ?? []).map(mapOriginRowToDomain));
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function createOrigin(
  input: CreateOriginInput,
): Promise<OriginMaster> {
  try {
    const payload = mapCreateOriginInputToInsert(input);
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("origins")
      .insert(payload)
      .select(ORIGIN_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "La creación no devolvió un origen.",
      );
    }
    return mapOriginRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function updateOrigin(
  supabaseId: string,
  input: UpdateOriginInput,
): Promise<OriginMaster> {
  try {
    assertTechnicalUuid(supabaseId, "origen");
    const payload = mapUpdateOriginInputToUpdate(input);
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("origins")
      .update(payload)
      .eq("id", supabaseId)
      .select(ORIGIN_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "La actualización no devolvió un origen.",
      );
    }
    return mapOriginRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function setOriginActive(
  supabaseId: string,
  activo: boolean,
): Promise<OriginMaster> {
  try {
    assertTechnicalUuid(supabaseId, "origen");
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("origins")
      .update({ is_active: activo })
      .eq("id", supabaseId)
      .select(ORIGIN_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "El cambio de estado no devolvió un origen.",
      );
    }
    return mapOriginRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export { isCatalogSupabaseMode as isOriginsSupabaseMode };
