import type { DriverRouteActualLineInput } from "../../types/driverRoutesCloud";
import { enqueueDriverOperation } from "./driverOfflineQueue";
import { applyOptimisticTransition } from "./driverOfflineRouteCache";
import { isRetriableOfflineError } from "./networkErrorClassifier";
import type { DriverOfflineOperationType } from "./driverOfflineTypes";

export interface ExecuteDriverOperationInput<TResult> {
  operationType: DriverOfflineOperationType;
  driverProfileId: string;
  routeId: string;
  routeCode: string;
  /** == payload.request_id. Generated once by the caller and never
   * regenerated across retries (section 15) - the sync engine replays the
   * exact same payload later using this same value. */
  clientOperationId: string;
  expectedRouteVersion: number;
  payload: Record<string, unknown>;
  /** Only for finish_loading_and_depart - used to patch the cached
   * detail's lines optimistically. */
  lines?: DriverRouteActualLineInput[];
  /** Only for finish_loading_and_depart/update_completed_route_actuals -
   * used to patch the cached detail's route-level value optimistically. */
  grossWeightKg?: number;
  /** Only for finish_loading_and_depart - Driver-owned destination ETA. */
  estimatedDestinationArrivalDriverAt?: string | null;
  call: () => Promise<TResult>;
}

export type ExecuteDriverOperationResult<TResult> =
  | { mode: "online"; result: TResult }
  | { mode: "queued"; clientOperationId: string };

// Section 38's executeDriverOperation(): try online first; a genuine
// network failure enqueues (never a business rejection, which rethrows
// normally - see networkErrorClassifier). One shared implementation so no
// button/handler has to duplicate this branching itself.
export async function executeDriverOperation<TResult>(
  input: ExecuteDriverOperationInput<TResult>,
): Promise<ExecuteDriverOperationResult<TResult>> {
  try {
    const result = await input.call();
    return { mode: "online", result };
  } catch (error) {
    if (!isRetriableOfflineError(error)) throw error;

    await enqueueDriverOperation({
      clientOperationId: input.clientOperationId,
      driverProfileId: input.driverProfileId,
      routeId: input.routeId,
      routeCode: input.routeCode,
      operationType: input.operationType,
      payload: input.payload,
    });
    await applyOptimisticTransition(
      input.driverProfileId,
      input.routeId,
      input.operationType,
      input.expectedRouteVersion + 1,
      input.lines,
      input.grossWeightKg,
      input.estimatedDestinationArrivalDriverAt,
    );
    return { mode: "queued", clientOperationId: input.clientOperationId };
  }
}
