/**
 * Source-agnostic boundary for the external Sales Order that starts Warehouse
 * T2 weighing. These names are frontend boundary names, not source schema.
 *
 * A real source is pending discovery of the actual Power Apps datasource.
 */
export interface WarehouseT2SalesOrderSummary {
  externalId: string;
  displayLabel: string;
  customerName: string;
}

export type WarehouseT2SalesOrderOption = WarehouseT2SalesOrderSummary;

export interface WarehouseT2SalesOrderSource {
  listAvailableSalesOrders(): Promise<WarehouseT2SalesOrderOption[]>;
  getSalesOrder(externalId: string): Promise<WarehouseT2SalesOrderSummary>;
}

/** In-memory MOCK source, restricted to QA and architectural boundary checks. */
export class MockWarehouseT2SalesOrderSource implements WarehouseT2SalesOrderSource {
  private readonly salesOrders: readonly WarehouseT2SalesOrderSummary[] = [
    {
      externalId: "SALES-MOCK-001",
      displayLabel: "Pedido Venta QA 001",
      customerName: "Cliente QA Norte",
    },
    {
      externalId: "SALES-MOCK-002",
      displayLabel: "Pedido Venta QA 002",
      customerName: "Cliente QA Sur",
    },
  ];

  async listAvailableSalesOrders(): Promise<WarehouseT2SalesOrderOption[]> {
    return this.salesOrders.map((salesOrder) => ({ ...salesOrder }));
  }

  async getSalesOrder(externalId: string): Promise<WarehouseT2SalesOrderSummary> {
    const salesOrder = this.salesOrders.find((item) => item.externalId === externalId);
    if (!salesOrder) {
      throw new Error("El Pedido de Venta simulado no existe.");
    }
    return { ...salesOrder };
  }
}
