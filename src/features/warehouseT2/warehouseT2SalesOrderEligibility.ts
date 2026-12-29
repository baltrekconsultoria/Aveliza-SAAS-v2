import type { WarehouseT2GraphListItem } from "./warehouseT2SharePointSalesOrderAdapter";

/** Exact, source-literal classification of TBR_CLIENTES.Estado_venta. */
export type WarehouseT2SalesOrderStatusClassification =
  | "eligible_by_status"
  | "ineligible_presale"
  | "unresolved_missing"
  | "unresolved_unrecognized"
  | "unresolved_invalid_type";

export type WarehouseT2SalesOrderTechnicalIdStatus =
  | "present"
  | "missing"
  | "invalid_type";

export interface WarehouseT2SalesOrderStatusEvaluation {
  classification: WarehouseT2SalesOrderStatusClassification;
  eligibleByStatus: boolean;
}

/**
 * Complementary, stateless projection of the confirmed status rule. It does
 * not normalize source values, mutate the Graph item, or authorize an operation.
 */
export interface WarehouseT2SalesOrderEligibilityEvaluation extends WarehouseT2SalesOrderStatusEvaluation {
  technicalId: string | null;
  technicalIdStatus: WarehouseT2SalesOrderTechnicalIdStatus;
}

export function classifyWarehouseT2SalesOrderStatus(value: unknown): WarehouseT2SalesOrderStatusEvaluation {
  if (value === null || value === undefined) {
    return { classification: "unresolved_missing", eligibleByStatus: false };
  }

  if (typeof value !== "string") {
    return { classification: "unresolved_invalid_type", eligibleByStatus: false };
  }

  if (value === "Confirmado") {
    return { classification: "eligible_by_status", eligibleByStatus: true };
  }

  if (value === "Pre-venta") {
    return { classification: "ineligible_presale", eligibleByStatus: false };
  }

  return { classification: "unresolved_unrecognized", eligibleByStatus: false };
}

/**
 * Reads only item.id and fields.Estado_venta from a Graph-shaped header item.
 * The technical ID is carried literally for diagnostics and is never derived
 * from Title or another business field.
 */
export function evaluateWarehouseT2SalesOrderEligibility(
  item: WarehouseT2GraphListItem,
): WarehouseT2SalesOrderEligibilityEvaluation {
  const technicalIdStatus: WarehouseT2SalesOrderTechnicalIdStatus = item.id === null || item.id === undefined
    ? "missing"
    : typeof item.id === "string"
      ? "present"
      : "invalid_type";
  const technicalId = technicalIdStatus === "present" ? item.id as string : null;

  return {
    technicalId,
    technicalIdStatus,
    ...classifyWarehouseT2SalesOrderStatus(item.fields?.Estado_venta),
  };
}
