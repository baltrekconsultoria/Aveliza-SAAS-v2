import {
  mapWarehouseT2SalesOrders,
  type WarehouseT2RawSalesOrderHeader,
  type WarehouseT2RawSalesOrderLine,
  type WarehouseT2SalesOrderMappingIssueCode,
} from "../../../src/features/warehouseT2/warehouseT2SalesOrderMapping.ts";

export const warehouseT2SalesOrderMappingIssueCodes = [
  "duplicate_header_title",
  "blank_header_title",
  "blank_header_customer",
  "blank_detail_title",
  "orphan_detail_title",
  "customer_mismatch",
] as const satisfies readonly WarehouseT2SalesOrderMappingIssueCode[];

export interface MappingMetrics {
  orders: number;
  issues: number;
  issue_counts: Record<WarehouseT2SalesOrderMappingIssueCode, number>;
}

export const emptyMappingMetrics = (): MappingMetrics => ({
  orders: 0,
  issues: 0,
  issue_counts: {
    duplicate_header_title: 0,
    blank_header_title: 0,
    blank_header_customer: 0,
    blank_detail_title: 0,
    orphan_detail_title: 0,
    customer_mismatch: 0,
  },
});

export function mappingDiagnostic(
  headers: readonly WarehouseT2RawSalesOrderHeader[],
  details: readonly WarehouseT2RawSalesOrderLine[],
): MappingMetrics {
  const result = mapWarehouseT2SalesOrders(headers, details);
  const metrics = emptyMappingMetrics();

  for (const issue of result.issues) {
    metrics.issue_counts[issue.code] = (metrics.issue_counts[issue.code] ?? 0) + 1;
  }

  return { orders: result.orders.length, issues: result.issues.length, issue_counts: metrics.issue_counts };
}
