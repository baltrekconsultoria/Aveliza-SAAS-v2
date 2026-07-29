import { useCallback, useEffect, useRef, useState } from "react";
import type { CreateSupplierInput, SupplierMaster, UpdateSupplierInput } from "../../types/suppliers";
import { CatalogRepositoryError, normalizeCatalogRepositoryError } from "../catalog/catalogRepositorySupport";
import {
  createSupplier as createRemoteSupplier,
  isSuppliersSupabaseMode,
  listSuppliers,
  setSupplierActive as setRemoteSupplierActive,
  updateSupplier as updateRemoteSupplier,
} from "./suppliersRepository";

export interface UseSuppliersResult {
  suppliers: SupplierMaster[];
  isLoading: boolean;
  isMutating: boolean;
  error: CatalogRepositoryError | null;
  syncError: CatalogRepositoryError | null;
  isSupabaseAvailable: boolean;
  refresh: () => Promise<SupplierMaster[]>;
  createSupplier: (input: CreateSupplierInput) => Promise<SupplierMaster>;
  updateSupplier: (id: string, input: UpdateSupplierInput) => Promise<SupplierMaster>;
  setSupplierActive: (id: string, isActive: boolean) => Promise<SupplierMaster>;
}

interface RefreshOptions { clearError?: boolean; mutationOperationId?: number; }

function sortSuppliers(items: SupplierMaster[]): SupplierMaster[] {
  return [...items].sort((left, right) =>
    Number(right.activo) - Number(left.activo) || left.nombre.localeCompare(right.nombre),
  );
}

export function useSuppliers(): UseSuppliersResult {
  const [suppliers, setSuppliers] = useState<SupplierMaster[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [error, setError] = useState<CatalogRepositoryError | null>(null);
  const [syncError, setSyncError] = useState<CatalogRepositoryError | null>(null);
  const isMountedRef = useRef(true);
  const latestRefreshRequestRef = useRef(0);
  const pendingRefreshesRef = useRef(0);
  const pendingMutationsRef = useRef(0);
  const operationSequenceRef = useRef(0);
  const latestErrorOperationRef = useRef(0);
  const latestMutationOperationRef = useRef(0);
  const latestEntityMutationRef = useRef(new Map<string, number>());
  const isSupabaseAvailable = isSuppliersSupabaseMode();

  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  const commitError = useCallback((operationId: number, nextError: CatalogRepositoryError | null) => {
    if (!isMountedRef.current || operationId < latestErrorOperationRef.current) return;
    latestErrorOperationRef.current = operationId;
    setError(nextError);
  }, []);

  const refreshSuppliers = useCallback(async ({ clearError = true, mutationOperationId }: RefreshOptions = {}): Promise<SupplierMaster[]> => {
    if (!isSupabaseAvailable) return [];
    const operationId = ++operationSequenceRef.current;
    const requestId = ++latestRefreshRequestRef.current;
    pendingRefreshesRef.current += 1;
    if (isMountedRef.current) {
      setIsLoading(true);
      if (clearError) { commitError(operationId, null); setSyncError(null); }
    }
    try {
      const nextSuppliers = await listSuppliers();
      if (isMountedRef.current && requestId === latestRefreshRequestRef.current) setSuppliers(nextSuppliers);
      return nextSuppliers;
    } catch (caughtError) {
      const nextError = normalizeCatalogRepositoryError(caughtError);
      if (mutationOperationId === undefined) {
        commitError(operationId, nextError);
      }
      throw nextError;
    } finally {
      pendingRefreshesRef.current -= 1;
      if (isMountedRef.current) setIsLoading(pendingRefreshesRef.current > 0);
    }
  }, [commitError, isSupabaseAvailable]);

  const refresh = useCallback(() => refreshSuppliers(), [refreshSuppliers]);
  useEffect(() => {
    if (isSupabaseAvailable) void refresh().catch(() => undefined);
  }, [isSupabaseAvailable, refresh]);

  const synchronizeAfterMutation = useCallback((mutationOperationId: number) => {
    void refreshSuppliers({ clearError: false, mutationOperationId }).catch((caughtError) => {
      if (isMountedRef.current && latestMutationOperationRef.current <= mutationOperationId) {
        setSyncError(normalizeCatalogRepositoryError(caughtError));
      }
    });
  }, [refreshSuppliers]);

  const runMutation = useCallback(async <T extends SupplierMaster>(
    entityId: string | null,
    mutation: () => Promise<T>,
    applySupplier: (supplier: T) => void,
  ): Promise<T> => {
    const operationId = ++operationSequenceRef.current;
    latestMutationOperationRef.current = operationId;
    if (entityId) latestEntityMutationRef.current.set(entityId, operationId);
    pendingMutationsRef.current += 1;
    if (isMountedRef.current) { setIsMutating(true); commitError(operationId, null); setSyncError(null); }
    try {
      const supplier = await mutation();
      latestRefreshRequestRef.current += 1;
      if (
        isMountedRef.current &&
        (!entityId || latestEntityMutationRef.current.get(entityId) === operationId)
      ) applySupplier(supplier);
      synchronizeAfterMutation(operationId);
      return supplier;
    } catch (caughtError) {
      const nextError = normalizeCatalogRepositoryError(caughtError);
      commitError(operationId, nextError);
      throw nextError;
    } finally {
      pendingMutationsRef.current -= 1;
      if (isMountedRef.current) setIsMutating(pendingMutationsRef.current > 0);
    }
  }, [commitError, synchronizeAfterMutation]);

  const createSupplier = useCallback((input: CreateSupplierInput) => runMutation(
    null,
    () => createRemoteSupplier(input),
    (supplier) => setSuppliers((current) => sortSuppliers([...current, supplier])),
  ), [runMutation]);
  const updateSupplier = useCallback((id: string, input: UpdateSupplierInput) => runMutation(
    id,
    () => updateRemoteSupplier(id, input),
    (supplier) => setSuppliers((current) => sortSuppliers(current.map((item) => item.supabaseId === supplier.supabaseId ? supplier : item))),
  ), [runMutation]);
  const setSupplierActive = useCallback((id: string, isActive: boolean) => runMutation(
    id,
    () => setRemoteSupplierActive(id, isActive),
    (supplier) => setSuppliers((current) => sortSuppliers(current.map((item) => item.supabaseId === supplier.supabaseId ? supplier : item))),
  ), [runMutation]);

  return { suppliers, isLoading, isMutating, error, syncError, isSupabaseAvailable, refresh, createSupplier, updateSupplier, setSupplierActive };
}
