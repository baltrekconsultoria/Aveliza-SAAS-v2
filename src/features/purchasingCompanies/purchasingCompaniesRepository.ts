import type { Database } from "../../types/database";
import type { PurchasingCompanyMaster } from "../../types/purchasingCompanies";
import {
  isCatalogSupabaseMode,
  normalizeCatalogRepositoryError,
  CatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";

type PurchasingCompaniesTable = Database["public"]["Tables"]["purchasing_companies"];
type PurchasingCompanyRow = PurchasingCompaniesTable["Row"];
type SupabaseClient = typeof import("../../lib/supabase").supabase;
let clientPromise: Promise<SupabaseClient> | null = null;

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!isCatalogSupabaseMode()) {
    throw new CatalogRepositoryError("unavailable", "El catálogo de razones sociales no está disponible.");
  }
  if (!clientPromise) clientPromise = import("../../lib/supabase").then(({ supabase }) => supabase);
  return clientPromise;
}

function mapRow(row: PurchasingCompanyRow): PurchasingCompanyMaster {
  return { supabaseId: row.id, code: row.code, name: row.name, isActive: row.is_active };
}

export async function listPurchasingCompanies(): Promise<PurchasingCompanyMaster[]> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("purchasing_companies")
      .select()
      .order("is_active", { ascending: false })
      .order("name", { ascending: true });
    if (error) throw error;
    return (data ?? []).map(mapRow);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export { isCatalogSupabaseMode as isPurchasingCompaniesSupabaseMode };
