// Shared types for the Driver offline queue/cache. Client-side only -
// never a Postgres table (see the checkpoint's own section 4).

export type DriverOfflineOperationType =
  | "start_route"
  | "arrive_at_farm"
  | "start_loading"
  | "finish_loading_and_depart"
  | "complete_route"
  | "update_completed_route_actuals";

export type DriverOfflineOperationStatus = "pending" | "syncing" | "failed";

export const DRIVER_OFFLINE_OPERATION_LABELS: Record<DriverOfflineOperationType, string> = {
  start_route: "Inicio de ruta",
  arrive_at_farm: "Llegada a granja",
  start_loading: "Inicio de carga",
  finish_loading_and_depart: "Finalización de carga",
  complete_route: "Finalización de ruta",
  update_completed_route_actuals: "Corrección de datos reales",
};

// payload is always the exact jsonb body the RPC expects (already includes
// request_id/route_id/expected_route_version/...) - the sync engine replays
// it byte-for-byte, never recomputes it, so the payload_hash the backend
// checks on retry always matches (section 15/16).
export interface DriverOfflineOperation {
  id: number;
  clientOperationId: string;
  driverProfileId: string;
  routeId: string;
  routeCode: string;
  operationType: DriverOfflineOperationType;
  payload: Record<string, unknown>;
  status: DriverOfflineOperationStatus;
  createdAt: number;
  updatedAt: number;
  attemptCount: number;
  lastAttemptAt: number | null;
  lastError: string | null;
}

export type NewDriverOfflineOperation = Omit<
  DriverOfflineOperation,
  "id" | "status" | "createdAt" | "updatedAt" | "attemptCount" | "lastAttemptAt" | "lastError"
>;
