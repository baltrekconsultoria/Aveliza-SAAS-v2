import type { Database } from "../../types/database";
import type { CreateSupplierInput, SupplierMaster, UpdateSupplierInput } from "../../types/suppliers";
import {
  assertTechnicalUuid,
  CatalogRepositoryError,
  isCatalogSupabaseMode,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";

type SuppliersTable = Database["public"]["Tables"]["suppliers"];
export type SupplierRow = SuppliersTable["Row"];
export type SupplierInsert = SuppliersTable["Insert"];
export type SupplierUpdate = SuppliersTable["Update"];
type SupabaseClient = typeof import("../../lib/supabase").supabase;

let clientPromise: Promise<SupabaseClient> | null = null;

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!isCatalogSupabaseMode()) {
    throw new CatalogRepositoryError("unavailable", "El catálogo remoto solo está disponible en modo Supabase.");
  }
  if (!clientPromise) clientPromise = import("../../lib/supabase").then(({ supabase }) => supabase);
  return clientPromise;
}

export function mapSupplierRowToDomain(row: SupplierRow): SupplierMaster {
  return { supabaseId: row.id, id_proveedor: row.code, nombre: row.name, activo: row.is_active };
}

export function mapCreateSupplierInputToInsert(input: CreateSupplierInput): SupplierInsert {
  return { name: input.nombre, is_active: input.activo };
}

export function mapUpdateSupplierInputToUpdate(input: UpdateSupplierInput): SupplierUpdate {
  return { name: input.nombre, is_active: input.activo };
}

export async function listSuppliers(): Promise<SupplierMaster[]> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.from("suppliers").select().order("is_active", { ascending: false }).order("name");
    if (error) throw error;
    return (data ?? []).map(mapSupplierRowToDomain);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function createSupplier(input: CreateSupplierInput): Promise<SupplierMaster> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.from("suppliers").insert(mapCreateSupplierInputToInsert(input)).select().single();
    if (error) throw error;
    if (!data) throw new CatalogRepositoryError("no_result", "La creación no devolvió un proveedor.");
    return mapSupplierRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function updateSupplier(id: string, input: UpdateSupplierInput): Promise<SupplierMaster> {
  try {
    assertTechnicalUuid(id, "proveedor");
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.from("suppliers").update(mapUpdateSupplierInputToUpdate(input)).eq("id", id).select().single();
    if (error) throw error;
    if (!data) throw new CatalogRepositoryError("no_result", "La actualización no devolvió un proveedor.");
    return mapSupplierRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function setSupplierActive(id: string, isActive: boolean): Promise<SupplierMaster> {
  try {
    assertTechnicalUuid(id, "proveedor");
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.from("suppliers").update({ is_active: isActive }).eq("id", id).select().single();
    if (error) throw error;
    if (!data) throw new CatalogRepositoryError("no_result", "El cambio de estado no devolvió un proveedor.");
    return mapSupplierRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export { isCatalogSupabaseMode as isSuppliersSupabaseMode };
