import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { DriverRouteDetail, DriverRouteSummary } from "../../types/driverRoutesCloud";
import type { DriverOfflineOperation } from "./driverOfflineTypes";

const DB_NAME = "aveliza-driver-offline";
const DB_VERSION = 1;

// Never the full DriverRouteDetail: farmReference (photos/map/notes) is
// deliberately excluded from the offline snapshot - section 7's own field
// list stops at operational milestones/lines, and section 41 defers
// evidence/photo offline support to a later checkpoint.
export type CachedDriverRouteDetail = Omit<DriverRouteDetail, "farmReference">;

export interface CachedRouteListSnapshot {
  driverProfileId: string;
  items: DriverRouteSummary[];
  cachedAt: number;
}

export interface CachedRouteDetailSnapshot {
  key: string;
  driverProfileId: string;
  routeId: string;
  detail: CachedDriverRouteDetail;
  cachedAt: number;
}

interface DriverOfflineSchema extends DBSchema {
  operationQueue: {
    key: number;
    value: DriverOfflineOperation;
    indexes: {
      byClientOperationId: string;
      byDriverProfileId: string;
    };
  };
  routeListSnapshots: {
    key: string;
    value: CachedRouteListSnapshot;
  };
  routeDetailSnapshots: {
    key: string;
    value: CachedRouteDetailSnapshot;
    indexes: { byDriverProfileId: string };
  };
}

let dbPromise: Promise<IDBPDatabase<DriverOfflineSchema>> | null = null;

export function getDriverOfflineDb(): Promise<IDBPDatabase<DriverOfflineSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<DriverOfflineSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const queueStore = db.createObjectStore("operationQueue", {
          keyPath: "id",
          autoIncrement: true,
        });
        queueStore.createIndex("byClientOperationId", "clientOperationId", { unique: true });
        queueStore.createIndex("byDriverProfileId", "driverProfileId");

        db.createObjectStore("routeListSnapshots", { keyPath: "driverProfileId" });

        const detailStore = db.createObjectStore("routeDetailSnapshots", { keyPath: "key" });
        detailStore.createIndex("byDriverProfileId", "driverProfileId");
      },
    });
  }
  return dbPromise;
}

export function routeDetailCacheKey(driverProfileId: string, routeId: string): string {
  return `${driverProfileId}:${routeId}`;
}
