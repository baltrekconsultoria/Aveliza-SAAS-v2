export type ScaleSource = "simulator" | "hardware";

export interface ScaleReading {
  scaleId: string;
  weightKg: number;
  stable: boolean;
  online: boolean;
  unit: "kg";
  capturedAt: string;
  source: ScaleSource;
}

export interface WarehouseT2PreviewCapture {
  id: string;
  scaleId: string;
  pesoBruto: number;
  taraUnitaria: number;
  cantidadJabas: number;
  taraTotal: number;
  pesoNeto: number;
  avesPorJaba: number;
  avesTeoricas: number;
  avesReales: number;
  capturedAt: string;
  source: ScaleSource;
}

/**
 * Read-only reception reference derived from T1. It deliberately does not
 * model a T2 order, a weighing transaction, inventory, or a lot.
 */
export interface WarehouseT2ReceptionContext {
  source: "t1_purchase_order";
  purchaseOrder: {
    id: string;
    code: string;
    operationalStatus: string;
  };
  supplier: {
    id: string;
    name: string;
  };
  farm: {
    id: string | null;
    name: string | null;
  };
  destination: string | null;
  lines: WarehouseT2ReceptionLine[];
  routeSummaries: WarehouseT2RouteSummary[];
}

export interface WarehouseT2ReceptionLine {
  purchaseOrderItemId: string;
  product: {
    id: string;
    code: string;
    name: string;
  };
  requestedCrates: number;
  birdsPerCrate: number;
  configuredWeightRangeKg: { min: number; max: number };
  requestedWeightRangeKg: { min: number; max: number };
  displayOrder: number;
}

export interface WarehouseT2RouteSummary {
  id: string;
  code: string;
  status: string;
  /** Planned crates total for the Route; never real crates. */
  assignedCratesTotal: number;
}

export interface WarehouseT2ReceptionContextOption {
  id: string;
  code: string;
  supplierName: string;
  farmName: string | null;
  operationalStatus: string;
}

export interface WarehouseT2ReceptionContextSource {
  listAvailableContexts(): Promise<WarehouseT2ReceptionContextOption[]>;
  getContext(purchaseOrderId: string): Promise<WarehouseT2ReceptionContext>;
}
