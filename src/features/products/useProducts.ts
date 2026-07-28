import { useCallback, useEffect, useRef, useState } from "react";
import type { ProductMaster } from "../../types/products";
import {
  createProduct as createRemoteProduct,
  isProductsSupabaseMode,
  listProducts,
  normalizeProductRepositoryError,
  ProductRepositoryError,
  setProductActive as setRemoteProductActive,
  type CreateProductInput,
  type UpdateProductInput,
  updateProduct as updateRemoteProduct,
} from "./productsRepository";

export interface UseProductsResult {
  products: ProductMaster[];
  isLoading: boolean;
  isMutating: boolean;
  error: ProductRepositoryError | null;
  isSupabaseAvailable: boolean;
  refresh: () => Promise<ProductMaster[]>;
  createProduct: (input: CreateProductInput) => Promise<ProductMaster>;
  updateProduct: (id: string, input: UpdateProductInput) => Promise<ProductMaster>;
  setProductActive: (id: string, isActive: boolean) => Promise<ProductMaster>;
}

interface RefreshOptions {
  clearError?: boolean;
  mutationOperationId?: number;
}

export function useProducts(): UseProductsResult {
  const [products, setProducts] = useState<ProductMaster[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [error, setError] = useState<ProductRepositoryError | null>(null);
  const isMountedRef = useRef(true);
  const latestRefreshRequestRef = useRef(0);
  const pendingRefreshesRef = useRef(0);
  const pendingMutationsRef = useRef(0);
  const operationSequenceRef = useRef(0);
  const latestErrorOperationRef = useRef(0);
  const latestMutationOperationRef = useRef(0);
  // En mock no se consulta Supabase ni se mezcla la fuente legacy/localStorage.
  const isSupabaseAvailable = isProductsSupabaseMode();

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const commitError = useCallback((operationId: number, nextError: ProductRepositoryError | null) => {
    if (!isMountedRef.current || operationId < latestErrorOperationRef.current) return;
    latestErrorOperationRef.current = operationId;
    setError(nextError);
  }, []);

  const refreshProducts = useCallback(async ({
    clearError = true,
    mutationOperationId,
  }: RefreshOptions = {}): Promise<ProductMaster[]> => {
    if (!isSupabaseAvailable) return [];

    const operationId = ++operationSequenceRef.current;
    const requestId = ++latestRefreshRequestRef.current;
    pendingRefreshesRef.current += 1;
    if (isMountedRef.current) {
      setIsLoading(true);
      if (clearError) commitError(operationId, null);
    }

    try {
      const nextProducts = await listProducts();
      if (isMountedRef.current && requestId === latestRefreshRequestRef.current) {
        setProducts(nextProducts);
      }
      return nextProducts;
    } catch (caughtError) {
      const nextError = normalizeProductRepositoryError(caughtError);
      if (
        mutationOperationId === undefined ||
        latestMutationOperationRef.current <= mutationOperationId
      ) {
        commitError(operationId, nextError);
      }
      throw nextError;
    } finally {
      pendingRefreshesRef.current -= 1;
      if (isMountedRef.current) setIsLoading(pendingRefreshesRef.current > 0);
    }
  }, [commitError, isSupabaseAvailable]);

  const refresh = useCallback(() => refreshProducts(), [refreshProducts]);

  useEffect(() => {
    if (!isSupabaseAvailable) return;
    void refresh().catch(() => undefined);
  }, [isSupabaseAvailable, refresh]);

  const synchronizeAfterMutation = useCallback((mutationOperationId: number) => {
    void refreshProducts({ clearError: false, mutationOperationId }).catch(() => undefined);
  }, [refreshProducts]);

  const runMutation = useCallback(async <T extends ProductMaster>(
    mutation: () => Promise<T>,
    applyProduct: (product: T) => void,
  ): Promise<T> => {
    const operationId = ++operationSequenceRef.current;
    latestMutationOperationRef.current = operationId;
    pendingMutationsRef.current += 1;
    if (isMountedRef.current) {
      setIsMutating(true);
      commitError(operationId, null);
    }

    try {
      const product = await mutation();
      // Invalida lecturas iniciadas antes de la mutación para que no pisen este resultado.
      latestRefreshRequestRef.current += 1;
      if (isMountedRef.current) applyProduct(product);
      synchronizeAfterMutation(operationId);
      return product;
    } catch (caughtError) {
      const nextError = normalizeProductRepositoryError(caughtError);
      commitError(operationId, nextError);
      throw nextError;
    } finally {
      pendingMutationsRef.current -= 1;
      if (isMountedRef.current) setIsMutating(pendingMutationsRef.current > 0);
    }
  }, [commitError, synchronizeAfterMutation]);

  const createProduct = useCallback(async (input: CreateProductInput) => {
    return runMutation(
      () => createRemoteProduct(input),
      (product) => setProducts((currentProducts) => [...currentProducts, product]),
    );
  }, [runMutation]);

  const updateProduct = useCallback(async (id: string, input: UpdateProductInput) => {
    return runMutation(
      () => updateRemoteProduct(id, input),
      (product) => setProducts((currentProducts) => currentProducts.map((item) =>
        item.supabaseId === product.supabaseId ? product : item,
      )),
    );
  }, [runMutation]);

  const setProductActive = useCallback(async (id: string, isActive: boolean) => {
    return runMutation(
      () => setRemoteProductActive(id, isActive),
      (product) => setProducts((currentProducts) => currentProducts.map((item) =>
        item.supabaseId === product.supabaseId ? product : item,
      )),
    );
  }, [runMutation]);

  return {
    products,
    isLoading,
    isMutating,
    error,
    isSupabaseAvailable,
    refresh,
    createProduct,
    updateProduct,
    setProductActive,
  };
}
