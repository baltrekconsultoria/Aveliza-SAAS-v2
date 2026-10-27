import {
  evaluateWarehouseT2SalesOrderEligibility,
  type WarehouseT2SalesOrderEligibilityEvaluation,
} from "./warehouseT2SalesOrderEligibility";
import {
  mapWarehouseT2SalesOrders,
  type WarehouseT2SalesOrderMappingIssue,
} from "./warehouseT2SalesOrderMapping";
import {
  adaptWarehouseT2GraphPayload,
  type WarehouseT2GraphAdapterIssue,
  type WarehouseT2GraphListItem,
} from "./warehouseT2SharePointSalesOrderAdapter";
import type { WarehouseT2SalesOrderLine } from "./warehouseT2SalesOrderSource";

/** Describes a read-only association; it never grants an operational permission. */
export type WarehouseT2SalesOrderQaAssociationStatus =
  | "matched"
  | "missing_evaluation"
  | "ambiguous_evaluation"
  | "ambiguous_header_identity";

export interface WarehouseT2SalesOrderQaProjectionItem {
  technicalIdentity: { externalId: string };
  orderReference: { displayLabel: string; customerName: string };
  status: WarehouseT2SalesOrderEligibilityEvaluation | null;
  associationStatus: WarehouseT2SalesOrderQaAssociationStatus;
  lines: readonly WarehouseT2SalesOrderLine[];
  mappingDiagnostics: readonly WarehouseT2SalesOrderMappingIssue[];
}

/** An eligibility evaluation which could not be associated unambiguously to one order. */
export interface WarehouseT2UnassociatedStatusEvaluation {
  evaluation: WarehouseT2SalesOrderEligibilityEvaluation;
  associationStatus: "missing_technical_id" | "invalid_technical_id" | "unmatched_technical_id" | "ambiguous_header_identity" | "ambiguous_evaluation";
}

/**
 * Local QA composition of the existing Graph adapter, mapper and status
 * classifier. It is snapshot-based, pure and deliberately has no filtering,
 * authorization or side effects. `Title` remains mapper-only display/join data;
 * status association uses only literal Graph item.id / normalized externalId.
 */
export interface WarehouseT2SalesOrderQaProjection {
  orders: readonly WarehouseT2SalesOrderQaProjectionItem[];
  unassociatedStatusEvaluations: readonly WarehouseT2UnassociatedStatusEvaluation[];
  adapterDiagnostics: readonly WarehouseT2GraphAdapterIssue[];
  mappingDiagnostics: readonly WarehouseT2SalesOrderMappingIssue[];
}

const byTechnicalId = <T>(items: readonly T[], getId: (item: T) => string | null): Map<string, T[]> => {
  const result = new Map<string, T[]>();
  for (const item of items) {
    const id = getId(item);
    if (id === null) continue;
    const values = result.get(id);
    if (values) values.push(item);
    else result.set(id, [item]);
  }
  return result;
};

export function projectWarehouseT2SalesOrdersForQa(
  headers: readonly WarehouseT2GraphListItem[],
  details: readonly WarehouseT2GraphListItem[],
): WarehouseT2SalesOrderQaProjection {
  const adaptation = adaptWarehouseT2GraphPayload(headers, details);
  const mapping = mapWarehouseT2SalesOrders(adaptation.headers, adaptation.details);
  const evaluations = headers.map(evaluateWarehouseT2SalesOrderEligibility);
  const ordersById = byTechnicalId(mapping.orders, (order) => order.externalId);
  const evaluationsById = byTechnicalId(evaluations, (evaluation) => evaluation.technicalId);

  const orders = mapping.orders.map((order) => {
    const matchingOrders = ordersById.get(order.externalId) ?? [];
    const matchingEvaluations = evaluationsById.get(order.externalId) ?? [];
    const associationStatus: WarehouseT2SalesOrderQaAssociationStatus = matchingOrders.length !== 1
      ? "ambiguous_header_identity"
      : matchingEvaluations.length === 0
        ? "missing_evaluation"
        : matchingEvaluations.length === 1
          ? "matched"
          : "ambiguous_evaluation";
    const status = associationStatus === "matched" ? matchingEvaluations[0] : null;
    const lineIds = new Set(order.lines.map((line) => line.externalLineId));

    return {
      technicalIdentity: { externalId: order.externalId },
      orderReference: { displayLabel: order.displayLabel, customerName: order.customerName },
      status,
      associationStatus,
      lines: order.lines.map((line) => ({ ...line })),
      mappingDiagnostics: mapping.issues.filter((issue) => issue.headerExternalId === order.externalId || (issue.detailExternalId !== undefined && lineIds.has(issue.detailExternalId))),
    };
  });

  const unassociatedStatusEvaluations: WarehouseT2UnassociatedStatusEvaluation[] = [];
  for (const evaluation of evaluations) {
    if (evaluation.technicalIdStatus === "missing") {
      unassociatedStatusEvaluations.push({ evaluation, associationStatus: "missing_technical_id" });
      continue;
    }
    if (evaluation.technicalIdStatus === "invalid_type") {
      unassociatedStatusEvaluations.push({ evaluation, associationStatus: "invalid_technical_id" });
      continue;
    }
    const matchingOrders = ordersById.get(evaluation.technicalId) ?? [];
    const matchingEvaluations = evaluationsById.get(evaluation.technicalId) ?? [];
    if (matchingOrders.length === 0) unassociatedStatusEvaluations.push({ evaluation, associationStatus: "unmatched_technical_id" });
    else if (matchingOrders.length !== 1) unassociatedStatusEvaluations.push({ evaluation, associationStatus: "ambiguous_header_identity" });
    else if (matchingEvaluations.length !== 1) unassociatedStatusEvaluations.push({ evaluation, associationStatus: "ambiguous_evaluation" });
  }

  return {
    orders,
    unassociatedStatusEvaluations,
    adapterDiagnostics: adaptation.adapterIssues.map((issue) => ({ ...issue })),
    mappingDiagnostics: mapping.issues.map((issue) => ({ ...issue })),
  };
}
