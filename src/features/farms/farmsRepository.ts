import type { Database } from "../../types/database";
import type { CreateFarmInput, FarmMaster, UpdateFarmInput } from "../../types/farms";
import {
  assertTechnicalUuid,
  CatalogRepositoryError,
  isCatalogSupabaseMode,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";

type FarmsTable = Database["public"]["Tables"]["farms"];
export type FarmRow = FarmsTable["Row"];
export type FarmInsert = FarmsTable["Insert"];
export type FarmUpdate = FarmsTable["Update"];
type SupabaseClient = typeof import("../../lib/supabase").supabase;

let clientPromise: Promise<SupabaseClient> | null = null;

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!isCatalogSupabaseMode()) {
    throw new CatalogRepositoryError("unavailable", "El catálogo remoto solo está disponible en modo Supabase.");
  }
  if (!clientPromise) clientPromise = import("../../lib/supabase").then(({ supabase }) => supabase);
  return clientPromise;
}

export function mapFarmRowToDomain(row: FarmRow): FarmMaster {
  return {
    supabaseId: row.id,
    supplierSupabaseId: row.supplier_id,
    id_granja: row.code,
    nombre: row.name,
    zona: row.zone,
    activo: row.is_active,
  };
}

export function mapCreateFarmInputToInsert(input: CreateFarmInput): FarmInsert {
  return { supplier_id: input.supplierSupabaseId, name: input.nombre, zone: input.zona, is_active: input.activo };
}

export function mapUpdateFarmInputToUpdate(input: UpdateFarmInput): FarmUpdate {
  return { name: input.nombre, zone: input.zona, is_active: input.activo };
}

export async function listFarms(): Promise<FarmMaster[]> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.from("farms").select().order("is_active", { ascending: false }).order("name").order("code");
    if (error) throw error;
    return (data ?? []).map(mapFarmRowToDomain);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function listFarmsBySupplier(supplierId: string): Promise<FarmMaster[]> {
  try {
    assertTechnicalUuid(supplierId, "proveedor");
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.from("farms").select().eq("supplier_id", supplierId).order("is_active", { ascending: false }).order("name").order("code");
    if (error) throw error;
    return (data ?? []).map(mapFarmRowToDomain);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function createFarm(input: CreateFarmInput): Promise<FarmMaster> {
  try {
    assertTechnicalUuid(input.supplierSupabaseId, "proveedor");
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.from("farms").insert(mapCreateFarmInputToInsert(input)).select().single();
    if (error) throw error;
    if (!data) throw new CatalogRepositoryError("no_result", "La creación no devolvió una granja.");
    return mapFarmRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function updateFarm(id: string, input: UpdateFarmInput): Promise<FarmMaster> {
  try {
    assertTechnicalUuid(id, "granja");
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.from("farms").update(mapUpdateFarmInputToUpdate(input)).eq("id", id).select().single();
    if (error) throw error;
    if (!data) throw new CatalogRepositoryError("no_result", "La actualización no devolvió una granja.");
    return mapFarmRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function setFarmActive(id: string, isActive: boolean): Promise<FarmMaster> {
  try {
    assertTechnicalUuid(id, "granja");
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.from("farms").update({ is_active: isActive }).eq("id", id).select().single();
    if (error) throw error;
    if (!data) throw new CatalogRepositoryError("no_result", "El cambio de estado no devolvió una granja.");
    return mapFarmRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export { isCatalogSupabaseMode as isFarmsSupabaseMode };
