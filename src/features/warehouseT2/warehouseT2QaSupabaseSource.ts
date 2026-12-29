import type {
  WarehouseT2ReceptionContext,
  WarehouseT2ReceptionContextOption,
  WarehouseT2ReceptionContextSource,
  WarehouseT2RouteContext,
  WarehouseT2RouteContextSource,
} from "./types";

function requireData<T>(data: T | null, error: { message: string } | null): T {
  if (error) throw new Error(error.message);
  if (data === null) throw new Error("La RPC QA no devolvió datos.");
  return data;
}

type QaRpcClient = {
  rpc(name: string, args?: Record<string, string>): Promise<{ data: unknown; error: { message: string } | null }>;
};

async function getQaRpcClient(): Promise<QaRpcClient> {
  const { supabase } = await import("../../lib/supabase");
  // Database types are generated from the currently deployed schema. These
  // local migrations deliberately precede that regeneration.
  return supabase as unknown as QaRpcClient;
}

/**
 * The QA boundary intentionally calls only warehouse_t2_qa_* RPCs. Those
 * functions expose a DTO limited to the preview and do not grant table reads.
 */
export function createWarehouseT2QaReceptionContextSource(): WarehouseT2ReceptionContextSource {
  return {
    async listAvailableContexts(): Promise<WarehouseT2ReceptionContextOption[]> {
      const { data, error } = await (await getQaRpcClient()).rpc("warehouse_t2_qa_list_contexts");
      return requireData(data as unknown as WarehouseT2ReceptionContextOption[] | null, error);
    },
    async getContext(purchaseOrderId: string): Promise<WarehouseT2ReceptionContext> {
      const { data, error } = await (await getQaRpcClient()).rpc("warehouse_t2_qa_get_context", {
        p_purchase_order_id: purchaseOrderId,
      });
      return requireData(data as unknown as WarehouseT2ReceptionContext | null, error);
    },
  };
}

export function createWarehouseT2QaRouteContextSource(): WarehouseT2RouteContextSource {
  return {
    async getRouteContext(routeId: string): Promise<WarehouseT2RouteContext> {
      const { data, error } = await (await getQaRpcClient()).rpc("warehouse_t2_qa_get_route_context", {
        p_route_id: routeId,
      });
      return requireData(data as unknown as WarehouseT2RouteContext | null, error);
    },
  };
}
