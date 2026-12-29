import {
  WAREHOUSE_T2_SALES_ORDER_QA_DETAILS,
  WAREHOUSE_T2_SALES_ORDER_QA_HEADERS,
} from "../features/warehouseT2/WarehouseT2SalesOrdersQaView";
import { adaptWarehouseT2GraphPayload } from "../features/warehouseT2/warehouseT2SalesRecordAdapter";
import { mapWarehouseT2SalesOrders } from "../features/warehouseT2/warehouseT2SalesOrderMapping";
import { freezeSnapshot, type QaDiagnostic, type QaSnapshot } from "./snapshot";

export function loadFixtureSnapshot(): QaSnapshot {
  const headers = WAREHOUSE_T2_SALES_ORDER_QA_HEADERS;
  const source = adaptWarehouseT2GraphPayload(headers, WAREHOUSE_T2_SALES_ORDER_QA_DETAILS);
  const { orders, issues } = mapWarehouseT2SalesOrders(source.headers, source.details);
  const diagnostics: QaDiagnostic[] = [
    ...issues.map((issue) => ({ ...issue, headerId: issue.headerExternalId })),
    ...source.adapterIssues.map((issue) => ({ code: issue.code, message: "Campo de origen inválido: " + issue.field, headerId: undefined })),
  ];
  const repeatedIds = new Set(source.headers.filter((header, index, all) =>
    all.findIndex((candidate) => candidate.externalId === header.externalId) !== index
  ).map((header) => header.externalId));
  for (const headerId of repeatedIds) {
    diagnostics.push({ code: "ambiguous_header_identity", headerId, message: "El ID de cabecera está repetido. El detalle queda sin asociar." });
  }

  return freezeSnapshot({
    source: "fixture",
    queriedAt: new Date().toISOString(),
    coverage: source.adapterIssues.length ? "partial" : "complete",
    orders: source.headers.map((header, index) => {
      const status = headers.find((item) => item.id === header.externalId &&
        (item.fields?.Title ?? null) === header.displayLabel)?.fields?.Estado_venta;
      const lineIds = new Set(orders[index].lines.map((line) => line.externalLineId));
      return {
        ...header,
        salesStatus: typeof status === "string" ? status : null,
        lines: repeatedIds.has(header.externalId) ? [] : source.details.filter((line) => lineIds.has(line.externalLineId)),
      };
    }),
    diagnostics,
  });
}
