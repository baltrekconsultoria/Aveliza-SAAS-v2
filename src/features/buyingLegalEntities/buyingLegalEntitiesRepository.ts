import type { Database } from "../../types/database";
import type { BuyingLegalEntity } from "../../types/buyingLegalEntities";
import {
  CatalogRepositoryError,
  isCatalogSupabaseMode,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";

type BuyingLegalEntitiesTable = Database["public"]["Tables"]["buying_legal_entities"];
type BuyingLegalEntityRow = Pick<BuyingLegalEntitiesTable["Row"], "id" | "code" | "name">;
type SupabaseClient = typeof import("../../lib/supabase").supabase;

const COLUMNS = "id, code, name";
let clientPromise: Promise<SupabaseClient> | null = null;

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!isCatalogSupabaseMode()) {
    throw new CatalogRepositoryError("unavailable", "El catálogo remoto solo está disponible en modo Supabase.");
  }
  if (!clientPromise) clientPromise = import("../../lib/supabase").then(({ supabase }) => supabase);
  return clientPromise;
}

function mapRow(row: BuyingLegalEntityRow): BuyingLegalEntity {
  return { supabaseId: row.id, code: row.code, name: row.name };
}

export async function listActiveBuyingLegalEntities(): Promise<BuyingLegalEntity[]> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("buying_legal_entities")
      .select(COLUMNS)
      .eq("is_active", true)
      .order("name")
      .order("code");
    if (error) throw error;
    return (data ?? []).map(mapRow);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export { isCatalogSupabaseMode as isBuyingLegalEntitiesSupabaseMode };
