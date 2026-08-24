import type {
  CreateDestinationInput,
  DestinationMaster,
  UpdateDestinationInput,
} from "../../types/destinations";
import type { Database } from "../../types/database";
import {
  assertTechnicalUuid,
  CatalogRepositoryError,
  isCatalogSupabaseMode,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";

type DestinationsTable = Database["public"]["Tables"]["destinations"];
export type DestinationRow = DestinationsTable["Row"];
export type DestinationInsert = DestinationsTable["Insert"];
export type DestinationUpdate = DestinationsTable["Update"];
type DestinationDomainRow = Pick<DestinationRow, "id" | "code" | "name" | "is_active">;
type SupabaseClient = typeof import("../../lib/supabase").supabase;

const DESTINATION_COLUMNS = "id, code, name, is_active";
const MAX_DESTINATION_NAME_LENGTH = 160;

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

function normalizeDestinationName(name: string): string {
  const normalizedName = name.trim();
  const normalizedNameLength = Array.from(normalizedName).length;
  if (
    normalizedNameLength === 0 ||
    normalizedNameLength > MAX_DESTINATION_NAME_LENGTH
  ) {
    throw new CatalogRepositoryError(
      "invalid_name",
      "El nombre del destino debe tener entre 1 y 160 caracteres.",
    );
  }
  return normalizedName;
}

export function mapDestinationRowToDomain(
  row: DestinationDomainRow,
): DestinationMaster {
  return {
    supabaseId: row.id,
    id_destino: row.code,
    nombre: row.name,
    activo: row.is_active,
  };
}

export function mapCreateDestinationInputToInsert(
  input: CreateDestinationInput,
): DestinationInsert {
  return {
    name: normalizeDestinationName(input.nombre),
    is_active: input.activo,
  };
}

export function mapUpdateDestinationInputToUpdate(
  input: UpdateDestinationInput,
): DestinationUpdate {
  return {
    name: normalizeDestinationName(input.nombre),
    is_active: input.activo,
  };
}

function sortDestinations(items: DestinationMaster[]): DestinationMaster[] {
  return [...items].sort(
    (left, right) =>
      Number(right.activo) - Number(left.activo) ||
      left.nombre.localeCompare(right.nombre) ||
      left.id_destino.localeCompare(right.id_destino),
  );
}

export async function listDestinations(): Promise<DestinationMaster[]> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("destinations")
      .select(DESTINATION_COLUMNS)
      .order("is_active", { ascending: false })
      .order("name")
      .order("code");
    if (error) throw error;
    return sortDestinations((data ?? []).map(mapDestinationRowToDomain));
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function createDestination(
  input: CreateDestinationInput,
): Promise<DestinationMaster> {
  try {
    const payload = mapCreateDestinationInputToInsert(input);
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("destinations")
      .insert(payload)
      .select(DESTINATION_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "La creación no devolvió un destino.",
      );
    }
    return mapDestinationRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function updateDestination(
  supabaseId: string,
  input: UpdateDestinationInput,
): Promise<DestinationMaster> {
  try {
    assertTechnicalUuid(supabaseId, "destino");
    const payload = mapUpdateDestinationInputToUpdate(input);
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("destinations")
      .update(payload)
      .eq("id", supabaseId)
      .select(DESTINATION_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "La actualización no devolvió un destino.",
      );
    }
    return mapDestinationRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function setDestinationActive(
  supabaseId: string,
  activo: boolean,
): Promise<DestinationMaster> {
  try {
    assertTechnicalUuid(supabaseId, "destino");
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("destinations")
      .update({ is_active: activo })
      .eq("id", supabaseId)
      .select(DESTINATION_COLUMNS)
      .single();
    if (error) throw error;
    if (!data) {
      throw new CatalogRepositoryError(
        "no_result",
        "El cambio de estado no devolvió un destino.",
      );
    }
    return mapDestinationRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export { isCatalogSupabaseMode as isDestinationsSupabaseMode };
