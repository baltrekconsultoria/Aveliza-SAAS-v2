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
    latitude: row.latitude,
    longitude: row.longitude,
    estimatedOutboundMinutes: row.estimated_outbound_minutes,
    estimatedReturnMinutes: row.estimated_return_minutes,
    outboundDistanceKm: row.outbound_distance_km,
    returnDistanceKm: row.return_distance_km,
  };
}

export function mapCreateFarmInputToInsert(input: CreateFarmInput): FarmInsert {
  return {
    supplier_id: input.supplierSupabaseId,
    name: input.nombre,
    zone: input.zona,
    is_active: input.activo,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    estimated_outbound_minutes: input.estimatedOutboundMinutes ?? null,
    estimated_return_minutes: input.estimatedReturnMinutes ?? null,
    outbound_distance_km: input.outboundDistanceKm ?? null,
    return_distance_km: input.returnDistanceKm ?? null,
  };
}

export function mapUpdateFarmInputToUpdate(input: UpdateFarmInput): FarmUpdate {
  return {
    name: input.nombre,
    zone: input.zona,
    is_active: input.activo,
    latitude: input.latitude,
    longitude: input.longitude,
    estimated_outbound_minutes: input.estimatedOutboundMinutes,
    estimated_return_minutes: input.estimatedReturnMinutes,
    outbound_distance_km: input.outboundDistanceKm,
    return_distance_km: input.returnDistanceKm,
  };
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
