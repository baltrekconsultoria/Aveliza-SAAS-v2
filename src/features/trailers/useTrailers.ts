import type {
  CreateTrailerInput,
  FleetAssetStatus,
  TrailerMaster,
  UpdateTrailerInput,
} from "../../types/fleetCloud";
import type { CatalogRepositoryError } from "../catalog/catalogRepositorySupport";
import { useFleetMaster } from "../fleet/useFleetMaster";
import {
  createTrailer as createRemoteTrailer,
  isTrailersSupabaseMode,
  listTrailers,
  setTrailerStatus as setRemoteTrailerStatus,
  sortTrailers,
  updateTrailer as updateRemoteTrailer,
} from "./trailersRepository";

export interface UseTrailersResult {
  trailers: TrailerMaster[];
  isLoading: boolean;
  isMutating: boolean;
  error: CatalogRepositoryError | null;
  syncError: CatalogRepositoryError | null;
  isSupabaseAvailable: boolean;
  refresh: () => Promise<TrailerMaster[]>;
  createTrailer: (input: CreateTrailerInput) => Promise<TrailerMaster>;
  updateTrailer: (
    supabaseId: string,
    input: UpdateTrailerInput,
  ) => Promise<TrailerMaster>;
  setTrailerStatus: (
    supabaseId: string,
    status: FleetAssetStatus,
  ) => Promise<TrailerMaster>;
}

export function useTrailers(): UseTrailersResult {
  const result = useFleetMaster<
    TrailerMaster,
    CreateTrailerInput,
    UpdateTrailerInput,
    FleetAssetStatus
  >({
    isSupabaseAvailable: isTrailersSupabaseMode(),
    listItems: listTrailers,
    createItem: createRemoteTrailer,
    updateItem: updateRemoteTrailer,
    setItemStatus: setRemoteTrailerStatus,
    sortItems: sortTrailers,
  });

  return {
    trailers: result.items,
    isLoading: result.isLoading,
    isMutating: result.isMutating,
    error: result.error,
    syncError: result.syncError,
    isSupabaseAvailable: result.isSupabaseAvailable,
    refresh: result.refresh,
    createTrailer: result.createItem,
    updateTrailer: result.updateItem,
    setTrailerStatus: result.setItemStatus,
  };
}
