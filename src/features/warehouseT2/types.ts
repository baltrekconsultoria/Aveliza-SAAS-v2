import type { PurchaseOrderOperationalStatus } from "../../types/purchaseOrdersCloud";
import type { RouteOperationalStatus } from "../../types/routesCloud";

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

/** Product identity copied at capture time, never resolved from a later catalog. */
export interface WarehouseT2QaCapturedProduct {
  code: string;
  description: string;
  source: "qa_shortcut";
}

/** Explicitly records whether the tare came from a QA crate selection or not. */
export type WarehouseT2QaCapturedContainer =
  | { mode: "catalog"; code: string; tareKg: number }
  | { mode: "without_catalog"; code: null; tareKg: number; origin: "qa_default" | "manual" };

/**
 * Weighing modality. Absent on a historical snapshot = "CRATED" (traditional, with crates).
 * "UNITS_NO_CRATE" is the weighing of loose birds with the master container SE ("Sin envase", tare 0 kg).
 */
export type WarehouseT2QaWeighingMode = "CRATED" | "UNITS_NO_CRATE";

export interface WarehouseT2PreviewCapture {
  id: string;
  /** P5 QA only: a replacement capture points at the annulled physical weighing. */
  id_pesada_anulada?: string | null;
  scaleId: string;
  pesoBruto: number;
  taraUnitaria: number;
  cantidadJabas: number;
  taraTotal: number;
  pesoNeto: number;
  /** null = "not applicable" (UNITS_NO_CRATE). Never 0: zero would read as a real density. */
  avesPorJaba: number | null;
  /** null = "not applicable" (UNITS_NO_CRATE). */
  avesTeoricas: number | null;
  avesReales: number;
  capturedAt: string;
  source: ScaleSource;
  product: WarehouseT2QaCapturedProduct | null;
  container: WarehouseT2QaCapturedContainer;
  /** Optional discriminant; absent on historical snapshots, which are read as "CRATED". */
  weighingMode?: WarehouseT2QaWeighingMode;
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
    operationalStatus: PurchaseOrderOperationalStatus;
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
  status: RouteOperationalStatus;
  /** Planned crates total for the Route; never real crates. */
  assignedCratesTotal: number;
}

export interface WarehouseT2ReceptionContextOption {
  id: string;
  code: string;
  supplierName: string;
  farmName: string | null;
  operationalStatus: PurchaseOrderOperationalStatus;
}

export interface WarehouseT2ReceptionContextSource {
  listAvailableContexts(): Promise<WarehouseT2ReceptionContextOption[]>;
  getContext(purchaseOrderId: string): Promise<WarehouseT2ReceptionContext>;
}

/**
 * Informative Route T1 projection for Warehouse T2. It deliberately remains
 * independent from weighing, receipt, stock and persistence concepts.
 */
export interface WarehouseT2RouteContext {
  source: "t1_route";
  route: {
    id: string;
    code: string;
    status: RouteOperationalStatus;
    routeDate: string;
    departureOrder: number;
  };
  purchaseOrder: {
    id: string;
    code: string;
  };
  supplier: {
    id: string;
    name: string;
  };
  farm: {
    id: string;
    name: string;
  };
  origin: string;
  destination: string;
  logistics: {
    driverName: string | null;
    fleetUnitPlate: string | null;
    trailerPlate: string | null;
  };
  lines: WarehouseT2RouteContextLine[];
}

export interface WarehouseT2RouteContextLine {
  routeLineId: string;
  purchaseOrderItemId: string;
  product: {
    id: string;
    code: string;
    name: string;
  };
  /** Frozen from the linked Pedido item when this Route line was inserted. */
  orderedCratesSnapshot: number;
  assignedCrates: number;
  actualCrates: number;
  birdsPerCrate: number;
  displayOrder: number;
}

export interface WarehouseT2RouteContextSource {
  getRouteContext(routeId: string): Promise<WarehouseT2RouteContext>;
}
