import type {
  CreateFleetUnitInput,
  FleetAssetStatus,
  FleetUnitFuelConfig,
  FleetUnitMaster,
  UpdateFleetUnitInput,
} from "../../types/fleetCloud";
import type { CatalogRepositoryError } from "../catalog/catalogRepositorySupport";
import { useFleetMaster } from "../fleet/useFleetMaster";
import {
  createFleetUnit as createRemoteFleetUnit,
  getFleetUnitFuelConfig as getRemoteFleetUnitFuelConfig,
  isFleetUnitsSupabaseMode,
  listFleetUnits,
  setFleetUnitFuelTypes as setRemoteFleetUnitFuelTypes,
  setFleetUnitStatus as setRemoteFleetUnitStatus,
  sortFleetUnits,
  updateFleetUnit as updateRemoteFleetUnit,
} from "./fleetUnitsRepository";

export interface UseFleetUnitsResult {
  fleetUnits: FleetUnitMaster[];
  isLoading: boolean;
  isMutating: boolean;
  error: CatalogRepositoryError | null;
  syncError: CatalogRepositoryError | null;
  isSupabaseAvailable: boolean;
  refresh: () => Promise<FleetUnitMaster[]>;
  createFleetUnit: (
    input: CreateFleetUnitInput,
  ) => Promise<FleetUnitMaster>;
  updateFleetUnit: (
    supabaseId: string,
    input: UpdateFleetUnitInput,
  ) => Promise<FleetUnitMaster>;
  setFleetUnitStatus: (
    supabaseId: string,
    status: FleetAssetStatus,
  ) => Promise<FleetUnitMaster>;
  getFleetUnitFuelConfig: (
    fleetUnitId: string,
  ) => Promise<FleetUnitFuelConfig>;
  setFleetUnitFuelTypes: (
    fleetUnitId: string,
    fuelTypeIds: string[],
  ) => Promise<FleetUnitFuelConfig>;
}

export function useFleetUnits(): UseFleetUnitsResult {
  const result = useFleetMaster<
    FleetUnitMaster,
    CreateFleetUnitInput,
    UpdateFleetUnitInput,
    FleetAssetStatus
  >({
    isSupabaseAvailable: isFleetUnitsSupabaseMode(),
    listItems: listFleetUnits,
    createItem: createRemoteFleetUnit,
    updateItem: updateRemoteFleetUnit,
    setItemStatus: setRemoteFleetUnitStatus,
    sortItems: sortFleetUnits,
  });

  return {
    fleetUnits: result.items,
    isLoading: result.isLoading,
    isMutating: result.isMutating,
    error: result.error,
    syncError: result.syncError,
    isSupabaseAvailable: result.isSupabaseAvailable,
    refresh: result.refresh,
    createFleetUnit: result.createItem,
    updateFleetUnit: result.updateItem,
    setFleetUnitStatus: result.setItemStatus,
    getFleetUnitFuelConfig: getRemoteFleetUnitFuelConfig,
    setFleetUnitFuelTypes: setRemoteFleetUnitFuelTypes,
  };
}
