import type {
  WarehouseT2ReceptionContext,
  WarehouseT2RouteContext,
} from "./types";

/**
 * Read-only comparison of the current Pedido T1 with a selected Ruta T1.
 * It deliberately exposes observations only; it does not determine reception
 * eligibility, route progress, stock impact, or any other business rule.
 */
export interface WarehouseT2T1DiagnosticLine {
  purchaseOrderItemId: string;
  product: {
    id: string;
    code: string;
    name: string;
  };
  currentRequestedCrates: number | null;
  routeOrderedCratesSnapshot: number;
  routeAssignedCrates: number;
  routeActualCrates: number;
  currentVsSnapshotDelta: number | null;
  snapshotDiffersFromCurrent: boolean | null;
}

export interface WarehouseT2T1Diagnostics {
  samePurchaseOrder: boolean;
  routeLineCount: number;
  comparableLineCount: number;
  lines: WarehouseT2T1DiagnosticLine[];
}

/**
 * Matches exclusively by purchaseOrderItemId. Route lines are kept in their
 * existing order and current Pedido-only lines are intentionally omitted.
 */
export function buildWarehouseT2T1Diagnostics(
  receptionContext: WarehouseT2ReceptionContext,
  routeContext: WarehouseT2RouteContext,
): WarehouseT2T1Diagnostics {
  const receptionLinesByPurchaseOrderItemId = new Map(
    receptionContext.lines.map((line) => [line.purchaseOrderItemId, line]),
  );

  const lines = routeContext.lines.map((routeLine) => {
    const receptionLine = receptionLinesByPurchaseOrderItemId.get(routeLine.purchaseOrderItemId);
    const currentRequestedCrates = receptionLine?.requestedCrates ?? null;
    const currentVsSnapshotDelta = currentRequestedCrates === null
      ? null
      : currentRequestedCrates - routeLine.orderedCratesSnapshot;

    return {
      purchaseOrderItemId: routeLine.purchaseOrderItemId,
      product: { ...routeLine.product },
      currentRequestedCrates,
      routeOrderedCratesSnapshot: routeLine.orderedCratesSnapshot,
      routeAssignedCrates: routeLine.assignedCrates,
      routeActualCrates: routeLine.actualCrates,
      currentVsSnapshotDelta,
      snapshotDiffersFromCurrent: currentVsSnapshotDelta === null ? null : currentVsSnapshotDelta !== 0,
    };
  });

  return {
    samePurchaseOrder: receptionContext.purchaseOrder.id === routeContext.purchaseOrder.id,
    routeLineCount: routeContext.lines.length,
    comparableLineCount: lines.filter((line) => line.currentRequestedCrates !== null).length,
    lines,
  };
}
