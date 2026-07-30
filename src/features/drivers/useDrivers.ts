import type {
  CreateDriverInput,
  DriverMaster,
  DriverMasterStatus,
  UpdateDriverInput,
} from "../../types/fleetCloud";
import type { CatalogRepositoryError } from "../catalog/catalogRepositorySupport";
import { useFleetMaster } from "../fleet/useFleetMaster";
import {
  createDriver as createRemoteDriver,
  isDriversSupabaseMode,
  listDrivers,
  setDriverStatus as setRemoteDriverStatus,
  sortDrivers,
  updateDriver as updateRemoteDriver,
} from "./driversRepository";

export interface UseDriversResult {
  drivers: DriverMaster[];
  isLoading: boolean;
  isMutating: boolean;
  error: CatalogRepositoryError | null;
  syncError: CatalogRepositoryError | null;
  isSupabaseAvailable: boolean;
  refresh: () => Promise<DriverMaster[]>;
  createDriver: (input: CreateDriverInput) => Promise<DriverMaster>;
  updateDriver: (
    supabaseId: string,
    input: UpdateDriverInput,
  ) => Promise<DriverMaster>;
  setDriverStatus: (
    supabaseId: string,
    status: DriverMasterStatus,
  ) => Promise<DriverMaster>;
}

export function useDrivers(): UseDriversResult {
  const result = useFleetMaster<
    DriverMaster,
    CreateDriverInput,
    UpdateDriverInput,
    DriverMasterStatus
  >({
    isSupabaseAvailable: isDriversSupabaseMode(),
    listItems: listDrivers,
    createItem: createRemoteDriver,
    updateItem: updateRemoteDriver,
    setItemStatus: setRemoteDriverStatus,
    sortItems: sortDrivers,
  });

  return {
    drivers: result.items,
    isLoading: result.isLoading,
    isMutating: result.isMutating,
    error: result.error,
    syncError: result.syncError,
    isSupabaseAvailable: result.isSupabaseAvailable,
    refresh: result.refresh,
    createDriver: result.createItem,
    updateDriver: result.updateItem,
    setDriverStatus: result.setItemStatus,
  };
}
