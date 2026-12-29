import { projectWarehouseT2Dispatch, type DispatchDemandComponent } from "../features/warehouseT2/warehouseT2DispatchProjection";
import { projectWarehouseT2SalesOrdersForQa } from "../features/warehouseT2/warehouseT2SalesOrderQaProjection";
import { createMockT2InventorySession, type MockInventoryAvailabilityPool } from "../features/warehouseT2/warehouseT2MockInventoryAvailability";
import type { MockInventoryPosition, MockInventoryProduct } from "../features/warehouseT2/warehouseT2MockInventory";
import { createMockT2FleetCatalog, formatMockT2FleetCode, mockT2FleetCodeConvention } from "../features/warehouseT2/warehouseT2MockFleet";
import { createMockDispatchCycle } from "../features/warehouseT2/warehouseT2MockDispatchLifecycle";

export const b3bSnapshot = { origin: "mock", namespace: "QA-B3B-DEMANDA", revision: "MOCK-R1" } as const;
export const b3bWhen = "2026-11-20T12:00:00Z";
export const b3bEvidence = {
  demand: { reference: "B1 · Pedido sintético T2", version: "MOCK-R1" },
  inventory: { reference: "T2 · Conteo de almacén simulado", version: "MOCK-R1" },
  density: { reference: "T2 · Medición y programa sintéticos", version: "MOCK-R1" },
  fleet: { reference: "T2 · Catálogo de reparto simulado", version: "MOCK-R1" },
  operation: { reference: "QA · Operación simulada", version: "MOCK-R1" },
} as const;

const offers = {
  roja: { productId: "GALLINA", variantId: "ROJA", unit: "UND", opening: 30, programmed: 11, actual: 12, label: "Gallina Roja", sex: "female" },
  hembra: { productId: "POLLO", variantId: "HEMBRA", unit: "UND", opening: 18, programmed: 6, actual: 6, label: "Pollo Hembra", sex: "female" },
  doble: { productId: "GALLINA", variantId: "DOBLE", unit: "JABAS", opening: 5, programmed: null, actual: null, label: "Gallina Doble", sex: "female" },
  macho: { productId: "POLLO", variantId: "MACHO", unit: "UND", opening: null, programmed: null, actual: null, label: "Pollo Macho", sex: "male" },
} as const;
type OfferId = keyof typeof offers;
const records: readonly { orderId: string; lineId: string; offer: OfferId; quantity: number }[] = [
  { orderId: "B3B-01", lineId: "L01", offer: "roja", quantity: 25 },
  { orderId: "B3B-02", lineId: "L02", offer: "roja", quantity: 16 },
  { orderId: "B3B-03", lineId: "L03", offer: "hembra", quantity: 12 },
  { orderId: "B3B-03", lineId: "L04", offer: "doble", quantity: 2 },
  { orderId: "B3B-04", lineId: "L05", offer: "macho", quantity: 8 },
];
const supplier = { label: "Avícola QA", id: "QA-B3B-PROVEEDOR" };
const detail = (lineId: string) => records.find(item => item.lineId === lineId)!;
const commercial = /* @__PURE__ */ projectWarehouseT2SalesOrdersForQa(
  [...new Set(records.map(item => item.orderId))].map(id => ({
    id, fields: { Title: id, cliente: "Cliente simulado", Estado_venta: "Confirmado" },
  })),
  records.map(item => {
    const offer = offers[item.offer];
    return { id: item.lineId, fields: { Title: item.orderId, cliente: "Cliente simulado", Proveedor: supplier.label,
      Producto0: offer.label, unidades: offer.unit, Ave: offer.sex, cantidad: item.quantity,
      cantidadhembra: item.offer === "roja" ? item.quantity : null } };
  }),
);
const projection = /* @__PURE__ */ projectWarehouseT2Dispatch(commercial, b3bSnapshot, {
  snapshot: b3bSnapshot,
  suppliers: [{ literal: supplier.label, supplierId: supplier.id, evidence: b3bEvidence.demand }],
  lines: commercial.orders.flatMap(order => order.lines.map(line => {
    const offer = offers[detail(line.externalLineId).offer];
    return { externalOrderId: order.technicalIdentity.externalId, externalLineId: line.externalLineId, labels: line,
      evidence: b3bEvidence.demand, productId: offer.productId, variantId: offer.variantId, sex: offer.sex,
      units: { quantity: offer.unit, femaleQuantity: offer.unit }, basis: { confirmed: "total" } };
  })),
});

const scope = "QA-B3B-ALMACEN";
const stockId = (id: OfferId) => "STOCK-" + id;
const temporaryId = (id: OfferId) => "TEMPORAL-" + id;
export const b3bOrders = /* @__PURE__ */ projection.orders.map(order => {
  const id = order.technicalIdentity.externalId;
  const lines = order.lines.flatMap(line => line.demand.confirmed.components
    .filter((component): component is DispatchDemandComponent & { field: "quantity" } => component.field === "quantity")
    .map(component => {
      const offerId = detail(line.ref.externalLineId).offer;
      return { key: line.ref.externalLineId, line, component, offer: offers[offerId],
        demand: { ...line.ref, namespace: b3bSnapshot.namespace, field: component.field },
        availability: { scope, id: offerId }, stockId: stockId(offerId), temporaryId: temporaryId(offerId) };
    }));
  return { id, lines, label: lines.map(source => source.offer.label).join(" + ") };
});
export type B3BSource = (typeof b3bOrders)[number]["lines"][number];
const b3bPositions = /* @__PURE__ */ Object.entries(offers).flatMap(([key, offer]) => {
  const product: MockInventoryProduct = { supplierId: supplier.id, productId: offer.productId, variantId: offer.variantId, unit: offer.unit };
  const opening = (quantity: number | null) => quantity === null ? null : { quantity, evidence: b3bEvidence.inventory };
  const originRef = "QA-B3B-ORIGEN-" + key;
  return [
    { id: stockId(key as OfferId), product, originRef, location: { kind: "stock", id: "QA-ALMACEN" }, opening: opening(offer.opening) },
    { id: temporaryId(key as OfferId), product, originRef, location: { kind: "temporary", id: "QA-TEMPORAL" }, opening: opening(0) },
  ] satisfies MockInventoryPosition[];
});
const pools: MockInventoryAvailabilityPool[] = /* @__PURE__ */ (Object.keys(offers) as OfferId[]).map(id => ({ id, members: [
  { positionId: stockId(id), eligibility: "eligible" }, { positionId: temporaryId(id), eligibility: "excluded" },
] }));
export function createB3BCycle() {
  return createMockDispatchCycle(createMockT2InventorySession(projection, scope, b3bPositions, pools,
    b3bOrders.flatMap(order => order.lines.map(line => ({ demand: line.demand, availability: line.availability })))));
}

const fleetScope = { origin: "mock", program: "T2", namespace: "QA-B3B-FLOTA" } as const;
export const b3bCode = (kind: Parameters<typeof formatMockT2FleetCode>[1], value: number) =>
  formatMockT2FleetCode({ ...mockT2FleetCodeConvention, digits: Math.max(mockT2FleetCodeConvention.digits, String(value).length) }, kind, value);
const truckNames = ["Camión 01 · Capacidad 6", "Camión 02 · Capacidad 2"];
export const b3bFleet = /* @__PURE__ */ createMockT2FleetCatalog({
  scope: fleetScope, revision: "MOCK-R1", trailers: [], compatibility: [],
  units: truckNames.map((label, index) => ({ id: "QA-B3B-UNIDAD-" + index, code: b3bCode("unit", index + 1), label,
    active: true, revision: "MOCK-R1", kind: "truck", nominal: { crates: { value: index === 0 ? 6 : 2, evidence: b3bEvidence.fleet }, kilograms: null } })),
  drivers: ["Ana QA", "Luis QA"].map((label, index) => ({ id: "QA-B3B-CHOFER-" + index, code: b3bCode("driver", index + 1), label,
    active: true, revision: "MOCK-R1" })),
  assignments: truckNames.map((_, index) => ({ id: "QA-B3B-ASIGNACION-" + index, revision: "MOCK-R1",
    unitId: "QA-B3B-UNIDAD-" + index, driverId: "QA-B3B-CHOFER-" + index, trailerId: null, assignedBy: "Programación QA",
    validity: { from: 0, until: null, evidence: b3bEvidence.fleet } })),
});
