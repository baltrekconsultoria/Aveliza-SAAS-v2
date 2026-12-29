import type {
  WarehouseT2SalesOrder,
  WarehouseT2SalesOrderLine,
} from "./warehouseT2SalesOrderSource";

/** Source-neutral input equivalent to a Sales Order header from an upstream system. */
export interface WarehouseT2RawSalesOrderHeader {
  externalId: string;
  displayLabel: string | null;
  customerName: string | null;
}

/** Source-neutral input equivalent to a Sales Order detail line from an upstream system. */
export interface WarehouseT2RawSalesOrderLine {
  externalLineId: string;
  displayLabel: string | null;
  customerName: string | null;
  productName: string | null;
  birdType: string | null;
  supplierName: string | null;
  unit: string | null;
  quantity: number | null;
  femaleQuantity: number | null;
  maleQuantity: number | null;
  presaleQuantity: number | null;
  presaleFemaleQuantity: number | null;
  presaleMaleQuantity: number | null;
}

export type WarehouseT2SalesOrderMappingIssueCode =
  | "duplicate_header_title"
  | "blank_header_title"
  | "blank_header_customer"
  | "blank_detail_title"
  | "orphan_detail_title"
  | "customer_mismatch";

export interface WarehouseT2SalesOrderMappingIssue {
  code: WarehouseT2SalesOrderMappingIssueCode;
  headerExternalId?: string;
  detailExternalId?: string;
  displayLabel?: string;
  message: string;
}

export interface WarehouseT2SalesOrderMappingResult {
  orders: WarehouseT2SalesOrder[];
  issues: WarehouseT2SalesOrderMappingIssue[];
}

const isBlank = (value: string | null): boolean => value === null || value.trim().length === 0;

const toNormalizedLine = (line: WarehouseT2RawSalesOrderLine): WarehouseT2SalesOrderLine => ({
  externalLineId: line.externalLineId,
  productName: line.productName,
  birdType: line.birdType,
  supplierName: line.supplierName,
  unit: line.unit,
  quantity: line.quantity,
  femaleQuantity: line.femaleQuantity,
  maleQuantity: line.maleQuantity,
  presaleQuantity: line.presaleQuantity,
  presaleFemaleQuantity: line.presaleFemaleQuantity,
  presaleMaleQuantity: line.presaleMaleQuantity,
});

/**
 * Diagnoses and maps raw records without repairing source values. Detail joins
 * are only made when one and exactly one header has the exact supplied title.
 */
export function mapWarehouseT2SalesOrders(
  headers: readonly WarehouseT2RawSalesOrderHeader[],
  details: readonly WarehouseT2RawSalesOrderLine[],
): WarehouseT2SalesOrderMappingResult {
  const issues: WarehouseT2SalesOrderMappingIssue[] = [];
  const headersByDisplayLabel = new Map<string, WarehouseT2RawSalesOrderHeader[]>();

  for (const header of headers) {
    if (isBlank(header.displayLabel)) {
      issues.push({
        code: "blank_header_title",
        headerExternalId: header.externalId,
        message: "La cabecera no tiene un Title/displayLabel utilizable.",
      });
    } else {
      const matchingHeaders = headersByDisplayLabel.get(header.displayLabel);
      if (matchingHeaders) {
        matchingHeaders.push(header);
      } else {
        headersByDisplayLabel.set(header.displayLabel, [header]);
      }
    }

    if (isBlank(header.customerName)) {
      issues.push({
        code: "blank_header_customer",
        headerExternalId: header.externalId,
        displayLabel: header.displayLabel ?? undefined,
        message: "La cabecera no tiene cliente utilizable.",
      });
    }
  }

  for (const [displayLabel, matchingHeaders] of headersByDisplayLabel) {
    if (matchingHeaders.length > 1) {
      issues.push({
        code: "duplicate_header_title",
        displayLabel,
        message: "Más de una cabecera tiene el mismo Title/displayLabel; no se asociarán detalles.",
      });
    }
  }

  const linesByHeaderExternalId = new Map<string, WarehouseT2SalesOrderLine[]>();
  for (const header of headers) {
    linesByHeaderExternalId.set(header.externalId, []);
  }

  for (const detail of details) {
    if (isBlank(detail.displayLabel)) {
      issues.push({
        code: "blank_detail_title",
        detailExternalId: detail.externalLineId,
        message: "El detalle no tiene un Title/displayLabel utilizable.",
      });
      continue;
    }

    const matchingHeaders = headersByDisplayLabel.get(detail.displayLabel);
    if (!matchingHeaders) {
      issues.push({
        code: "orphan_detail_title",
        detailExternalId: detail.externalLineId,
        displayLabel: detail.displayLabel,
        message: "El Title/displayLabel del detalle no corresponde a ninguna cabecera.",
      });
      continue;
    }

    if (matchingHeaders.length !== 1) {
      continue;
    }

    const header = matchingHeaders[0];
    if (!isBlank(header.customerName) && !isBlank(detail.customerName) && header.customerName !== detail.customerName) {
      issues.push({
        code: "customer_mismatch",
        headerExternalId: header.externalId,
        detailExternalId: detail.externalLineId,
        displayLabel: detail.displayLabel,
        message: "El cliente del detalle no coincide con el cliente de la cabecera asociada.",
      });
    }

    linesByHeaderExternalId.get(header.externalId)?.push(toNormalizedLine(detail));
  }

  return {
    orders: headers.map((header) => ({
      externalId: header.externalId,
      displayLabel: header.displayLabel ?? "",
      customerName: header.customerName ?? "",
      lines: linesByHeaderExternalId.get(header.externalId) ?? [],
    })),
    issues,
  };
}
