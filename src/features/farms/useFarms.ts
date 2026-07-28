import { useCallback, useEffect, useRef, useState } from "react";
import type { CreateFarmInput, FarmMaster, UpdateFarmInput } from "../../types/farms";
import { CatalogRepositoryError, normalizeCatalogRepositoryError } from "../catalog/catalogRepositorySupport";
import {
  createFarm as createRemoteFarm,
  isFarmsSupabaseMode,
  listFarms,
  setFarmActive as setRemoteFarmActive,
  updateFarm as updateRemoteFarm,
} from "./farmsRepository";

export interface UseFarmsResult {
  farms: FarmMaster[];
  isLoading: boolean;
  isMutating: boolean;
  error: CatalogRepositoryError | null;
  syncError: CatalogRepositoryError | null;
  isSupabaseAvailable: boolean;
  refresh: () => Promise<FarmMaster[]>;
  createFarm: (input: CreateFarmInput) => Promise<FarmMaster>;
  updateFarm: (id: string, input: UpdateFarmInput) => Promise<FarmMaster>;
  setFarmActive: (id: string, isActive: boolean) => Promise<FarmMaster>;
}

interface RefreshOptions { clearError?: boolean; mutationOperationId?: number; }

function sortFarms(items: FarmMaster[]): FarmMaster[] {
  return [...items].sort((left, right) =>
    Number(right.activo) - Number(left.activo) ||
    left.nombre.localeCompare(right.nombre) ||
    left.id_granja.localeCompare(right.id_granja),
  );
}

export function useFarms(): UseFarmsResult {
  const [farms, setFarms] = useState<FarmMaster[]>([]);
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
  const isSupabaseAvailable = isFarmsSupabaseMode();

  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  const commitError = useCallback((operationId: number, nextError: CatalogRepositoryError | null) => {
    if (!isMountedRef.current || operationId < latestErrorOperationRef.current) return;
    latestErrorOperationRef.current = operationId;
    setError(nextError);
  }, []);

  const refreshFarms = useCallback(async ({ clearError = true, mutationOperationId }: RefreshOptions = {}): Promise<FarmMaster[]> => {
    if (!isSupabaseAvailable) return [];
    const operationId = ++operationSequenceRef.current;
    const requestId = ++latestRefreshRequestRef.current;
    pendingRefreshesRef.current += 1;
    if (isMountedRef.current) {
      setIsLoading(true);
      if (clearError) { commitError(operationId, null); setSyncError(null); }
    }
    try {
      const nextFarms = await listFarms();
      if (isMountedRef.current && requestId === latestRefreshRequestRef.current) setFarms(nextFarms);
      return nextFarms;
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

  const refresh = useCallback(() => refreshFarms(), [refreshFarms]);
  useEffect(() => {
    if (isSupabaseAvailable) void refresh().catch(() => undefined);
  }, [isSupabaseAvailable, refresh]);

  const synchronizeAfterMutation = useCallback((mutationOperationId: number) => {
    // Este hook no mantiene suppliers en paralelo. La futura UI deberá refrescar
    // suppliers tras cambios de granjas que puedan afectar su desactivación.
    void refreshFarms({ clearError: false, mutationOperationId }).catch((caughtError) => {
      if (isMountedRef.current && latestMutationOperationRef.current <= mutationOperationId) {
        setSyncError(normalizeCatalogRepositoryError(caughtError));
      }
    });
  }, [refreshFarms]);

  const runMutation = useCallback(async <T extends FarmMaster>(
    entityId: string | null,
    mutation: () => Promise<T>,
    applyFarm: (farm: T) => void,
  ): Promise<T> => {
    const operationId = ++operationSequenceRef.current;
    latestMutationOperationRef.current = operationId;
    if (entityId) latestEntityMutationRef.current.set(entityId, operationId);
    pendingMutationsRef.current += 1;
    if (isMountedRef.current) { setIsMutating(true); commitError(operationId, null); setSyncError(null); }
    try {
      const farm = await mutation();
      latestRefreshRequestRef.current += 1;
      if (
        isMountedRef.current &&
        (!entityId || latestEntityMutationRef.current.get(entityId) === operationId)
      ) applyFarm(farm);
      synchronizeAfterMutation(operationId);
      return farm;
    } catch (caughtError) {
      const nextError = normalizeCatalogRepositoryError(caughtError);
      commitError(operationId, nextError);
      throw nextError;
    } finally {
      pendingMutationsRef.current -= 1;
      if (isMountedRef.current) setIsMutating(pendingMutationsRef.current > 0);
    }
  }, [commitError, synchronizeAfterMutation]);

  const createFarm = useCallback((input: CreateFarmInput) => runMutation(
    null,
    () => createRemoteFarm(input),
    (farm) => setFarms((current) => sortFarms([...current, farm])),
  ), [runMutation]);
  const updateFarm = useCallback((id: string, input: UpdateFarmInput) => runMutation(
    id,
    () => updateRemoteFarm(id, input),
    (farm) => setFarms((current) => sortFarms(current.map((item) => item.supabaseId === farm.supabaseId ? farm : item))),
  ), [runMutation]);
  const setFarmActive = useCallback((id: string, isActive: boolean) => runMutation(
    id,
    () => setRemoteFarmActive(id, isActive),
    (farm) => setFarms((current) => sortFarms(current.map((item) => item.supabaseId === farm.supabaseId ? farm : item))),
  ), [runMutation]);

  return { farms, isLoading, isMutating, error, syncError, isSupabaseAvailable, refresh, createFarm, updateFarm, setFarmActive };
}
