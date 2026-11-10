/**
 * Explicit QA references for ticket traceability. These are opaque IDs with
 * display text only; the model never resolves or relates entities by labels.
 */
export interface WarehouseT2QaLogisticsReference { id: string; display: string; }
export type WarehouseT2QaTicketOperation = "RECEPTION" | "LOAD" | "DELIVERY" | "CROSS_DOCKING";
export type WarehouseT2QaRouteKind = "RECEPTION" | "LOAD" | "DELIVERY" | "CROSS_DOCKING";

export interface WarehouseT2QaTicketLogisticsContext {
  operation: WarehouseT2QaTicketOperation | null;
  destination: WarehouseT2QaLogisticsReference | null;
  document: WarehouseT2QaLogisticsReference | null;
  customer: WarehouseT2QaLogisticsReference | null;
}

export interface WarehouseT2QaWeighingLogisticsContext {
  routeKind: WarehouseT2QaRouteKind | null;
  origin: WarehouseT2QaLogisticsReference | null;
  destination: WarehouseT2QaLogisticsReference | null;
  lot: WarehouseT2QaLogisticsReference | null;
  logisticsContext: WarehouseT2QaLogisticsReference | null;
}

export const pendingWarehouseT2QaTicketLogisticsContext: Readonly<WarehouseT2QaTicketLogisticsContext> = Object.freeze({ operation: null, destination: null, document: null, customer: null });
export const pendingWarehouseT2QaWeighingLogisticsContext: Readonly<WarehouseT2QaWeighingLogisticsContext> = Object.freeze({ routeKind: null, origin: null, destination: null, lot: null, logisticsContext: null });

const cloneReference = (reference: WarehouseT2QaLogisticsReference | null): WarehouseT2QaLogisticsReference | null => reference && Object.freeze({ ...reference });
export const cloneWarehouseT2QaTicketLogisticsContext = (context: WarehouseT2QaTicketLogisticsContext): Readonly<WarehouseT2QaTicketLogisticsContext> => Object.freeze({ ...context, destination: cloneReference(context.destination), document: cloneReference(context.document), customer: cloneReference(context.customer) });
export const cloneWarehouseT2QaWeighingLogisticsContext = (context: WarehouseT2QaWeighingLogisticsContext): Readonly<WarehouseT2QaWeighingLogisticsContext> => Object.freeze({ ...context, origin: cloneReference(context.origin), destination: cloneReference(context.destination), lot: cloneReference(context.lot), logisticsContext: cloneReference(context.logisticsContext) });

/** Uses only opaque IDs. A label coincidence never creates a relationship. */
export const warehouseT2QaDestinationsAgree = (ticket: WarehouseT2QaTicketLogisticsContext | undefined, weighing: WarehouseT2QaWeighingLogisticsContext | undefined): boolean =>
  !ticket?.destination || !weighing?.destination || ticket.destination.id === weighing.destination.id;

export const presentWarehouseT2QaReference = (reference: WarehouseT2QaLogisticsReference | null | undefined, pending: string): string => reference ? reference.display : pending;
