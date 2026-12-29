/**
 * Source-agnostic boundary for the external Sales Order that starts Warehouse
 * T2 weighing. These names are frontend boundary names, not source schema.
 *
 * A real source remains pending implementation against the confirmed
 * SharePoint Lists datasource.
 */
export interface WarehouseT2SalesOrderSummary {
  externalId: string;
  displayLabel: string;
  customerName: string;
}

export type WarehouseT2SalesOrderOption = WarehouseT2SalesOrderSummary;

export interface WarehouseT2SalesOrderLine {
  externalLineId: string;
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

export interface WarehouseT2SalesOrder extends WarehouseT2SalesOrderSummary {
  lines: WarehouseT2SalesOrderLine[];
}

export interface WarehouseT2SalesOrderSource {
  listAvailableSalesOrders(): Promise<WarehouseT2SalesOrderOption[]>;
  getSalesOrder(externalId: string): Promise<WarehouseT2SalesOrder>;
}

/** In-memory MOCK source, restricted to QA and architectural boundary checks. */
export class MockWarehouseT2SalesOrderSource implements WarehouseT2SalesOrderSource {
  private readonly salesOrders: readonly WarehouseT2SalesOrder[] = [
    {
      externalId: "SALES-MOCK-001",
      displayLabel: "Pedido Venta QA 001",
      customerName: "Cliente QA Norte",
      lines: [
        {
          externalLineId: "SALES-MOCK-001-LINE-001",
          productName: "Producto QA A",
          birdType: null,
          supplierName: null,
          unit: "UND",
          quantity: 12,
          femaleQuantity: null,
          maleQuantity: null,
          presaleQuantity: null,
          presaleFemaleQuantity: null,
          presaleMaleQuantity: null,
        },
      ],
    },
    {
      externalId: "SALES-MOCK-002",
      displayLabel: "Pedido Venta QA 002",
      customerName: "Cliente QA Sur",
      lines: [],
    },
  ];

  async listAvailableSalesOrders(): Promise<WarehouseT2SalesOrderOption[]> {
    return this.salesOrders.map(({ externalId, displayLabel, customerName }) => ({
      externalId,
      displayLabel,
      customerName,
    }));
  }

  async getSalesOrder(externalId: string): Promise<WarehouseT2SalesOrder> {
    const salesOrder = this.salesOrders.find((item) => item.externalId === externalId);
    if (!salesOrder) {
      throw new Error("El Pedido de Venta simulado no existe.");
    }
    return { ...salesOrder, lines: salesOrder.lines.map((line) => ({ ...line })) };
  }
}
