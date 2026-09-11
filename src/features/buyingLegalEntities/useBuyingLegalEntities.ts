import { useCallback, useEffect, useState } from "react";
import type { BuyingLegalEntity } from "../../types/buyingLegalEntities";
import { CatalogRepositoryError, normalizeCatalogRepositoryError } from "../catalog/catalogRepositorySupport";
import { isBuyingLegalEntitiesSupabaseMode, listActiveBuyingLegalEntities } from "./buyingLegalEntitiesRepository";

export interface UseBuyingLegalEntitiesResult {
  entities: BuyingLegalEntity[];
  isLoading: boolean;
  error: CatalogRepositoryError | null;
  refresh: () => Promise<BuyingLegalEntity[]>;
}

export function useBuyingLegalEntities(): UseBuyingLegalEntitiesResult {
  const [entities, setEntities] = useState<BuyingLegalEntity[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<CatalogRepositoryError | null>(null);
  const refresh = useCallback(async () => {
    if (!isBuyingLegalEntitiesSupabaseMode()) return [];
    setIsLoading(true); setError(null);
    try {
      const result = await listActiveBuyingLegalEntities();
      setEntities(result);
      return result;
    } catch (caughtError) {
      const nextError = normalizeCatalogRepositoryError(caughtError);
      setError(nextError);
      throw nextError;
    } finally { setIsLoading(false); }
  }, []);
  useEffect(() => { void refresh().catch(() => undefined); }, [refresh]);
  return { entities, isLoading, error, refresh };
}
