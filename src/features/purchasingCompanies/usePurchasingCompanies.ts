import { useCallback, useEffect, useRef, useState } from "react";
import type { PurchasingCompanyMaster } from "../../types/purchasingCompanies";
import { CatalogRepositoryError, normalizeCatalogRepositoryError } from "../catalog/catalogRepositorySupport";
import { isPurchasingCompaniesSupabaseMode, listPurchasingCompanies } from "./purchasingCompaniesRepository";

export interface UsePurchasingCompaniesResult {
  purchasingCompanies: PurchasingCompanyMaster[];
  isLoading: boolean;
  error: CatalogRepositoryError | null;
  isSupabaseAvailable: boolean;
  refresh: () => Promise<PurchasingCompanyMaster[]>;
}

export function usePurchasingCompanies(): UsePurchasingCompaniesResult {
  const [purchasingCompanies, setPurchasingCompanies] = useState<PurchasingCompanyMaster[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<CatalogRepositoryError | null>(null);
  const mountedRef = useRef(true);
  const requestRef = useRef(0);
  const isSupabaseAvailable = isPurchasingCompaniesSupabaseMode();
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const refresh = useCallback(async () => {
    if (!isSupabaseAvailable) return [];
    const request = ++requestRef.current;
    setIsLoading(true); setError(null);
    try {
      const items = await listPurchasingCompanies();
      if (mountedRef.current && request === requestRef.current) setPurchasingCompanies(items);
      return items;
    } catch (caught) {
      const normalized = normalizeCatalogRepositoryError(caught);
      if (mountedRef.current && request === requestRef.current) setError(normalized);
      throw normalized;
    } finally {
      if (mountedRef.current && request === requestRef.current) setIsLoading(false);
    }
  }, [isSupabaseAvailable]);
  useEffect(() => { if (isSupabaseAvailable) void refresh().catch(() => undefined); }, [isSupabaseAvailable, refresh]);
  return { purchasingCompanies, isLoading, error, isSupabaseAvailable, refresh };
}
