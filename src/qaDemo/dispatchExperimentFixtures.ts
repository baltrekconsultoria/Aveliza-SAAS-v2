import { projectWarehouseT2Dispatch, type DispatchLineMapping, type DispatchSnapshotRef } from "../features/warehouseT2/warehouseT2DispatchProjection";
import { projectWarehouseT2SalesOrdersForQa } from "../features/warehouseT2/warehouseT2SalesOrderQaProjection";
import { createMockDispatchAvailabilityLedger, type MockDispatchAvailability } from "../features/warehouseT2/warehouseT2SharedAvailabilityLedger";

const snapshot: DispatchSnapshotRef = { origin: "mock", namespace: "b3-a-dispatch", revision: "qa-1" };
const evidence = { reference: "Escenarios sintéticos B3-A", version: snapshot.revision };
const ref = (id: string) => ({ scope: "B3-A-MOCK", id });
const supplier = "Proveedor Avícola QA";
const ambiguousSupplier = "Proveedor ambiguo QA";
const fixtures: readonly {
  id: string; name: string; supplier: string; productId: string; variantId: string | null;
  unit: "UND" | "JABAS"; sex: NonNullable<DispatchLineMapping["sex"]>; quantity: number;
  female?: number; male?: number; birdsPerCrate?: number; supply?: Partial<Record<"quantity" | "femaleQuantity" | "maleQuantity", string>>;
}[] = [
  { id: "01", name: "Gallina Roja", supplier, productId: "GALLINA", variantId: "ROJA", unit: "JABAS", sex: "not_applicable", quantity: 6, female: 6, supply: { quantity: "roja" } },
  { id: "02", name: "Gallina Roja", supplier, productId: "GALLINA", variantId: "ROJA", unit: "JABAS", sex: "not_applicable", quantity: 6, female: 6, supply: { quantity: "roja" } },
  { id: "03", name: "Pollo", supplier, productId: "POLLO", variantId: null, unit: "UND", sex: "mixed", quantity: 9, female: 4, male: 5, birdsPerCrate: 4, supply: { femaleQuantity: "hembra", maleQuantity: "macho" } },
  { id: "04", name: "Gallina Doble", supplier, productId: "GALLINA", variantId: "DOBLE", unit: "JABAS", sex: "not_applicable", quantity: 4, supply: { quantity: "doble" } },
  { id: "05", name: "Gallina Roja", supplier: ambiguousSupplier, productId: "GALLINA", variantId: "ROJA", unit: "JABAS", sex: "not_applicable", quantity: 4 },
  { id: "06", name: "Producto ambiguo", supplier, productId: "POLLO", variantId: null, unit: "UND", sex: "male", quantity: 4 },
  { id: "07", name: "Pollo Macho sin factor", supplier, productId: "POLLO", variantId: null, unit: "UND", sex: "male", quantity: 8, supply: { quantity: "sin-factor" } },
  { id: "08", name: "Gallina Roja", supplier, productId: "GALLINA", variantId: "ROJA", unit: "JABAS", sex: "not_applicable", quantity: 6, supply: { quantity: "cero" } },
];
const orderId = (id: string) => `B3-MOCK-${id}`;
const lineId = (id: string) => `B3-LÍNEA-${id}`;

function buildExperimentProjection() {
  const commercial = projectWarehouseT2SalesOrdersForQa(
    fixtures.map(({ id }) => ({ id: orderId(id), fields: { Title: orderId(id), cliente: `Cliente B3 QA ${id}`, Estado_venta: "Confirmado" } })),
    fixtures.map(row => ({
      id: lineId(row.id),
      fields: {
        Title: orderId(row.id), cliente: `Cliente B3 QA ${row.id}`, Producto0: row.name, Proveedor: row.supplier, unidades: row.unit,
        Ave: row.sex, cantidad: row.quantity, cantidadhembra: row.female ?? null, cantidadmacho: row.male ?? null,
      },
    })),
  );
  const mappings: DispatchLineMapping[] = fixtures.map(row => ({
    externalOrderId: orderId(row.id), externalLineId: lineId(row.id), evidence,
    labels: { supplierName: row.supplier, productName: row.name, birdType: row.sex, unit: row.unit },
    productId: row.productId, variantId: row.variantId, sex: row.sex, birdsPerCrate: row.birdsPerCrate,
    units: { quantity: row.unit, femaleQuantity: row.unit, maleQuantity: row.unit },
    basis: { confirmed: row.id === "03" ? "male_female_partition" : "total" },
  }));
  const projection = projectWarehouseT2Dispatch(commercial, snapshot, {
    snapshot,
    suppliers: [
      { literal: supplier, supplierId: "B3-PROV-A", evidence },
      { literal: ambiguousSupplier, supplierId: "B3-PROV-B", evidence },
      { literal: ambiguousSupplier, supplierId: "B3-PROV-C", evidence },
    ],
    lines: [...mappings, { ...mappings[5], productId: "OTRO-PRODUCTO" }],
  });
  const orders = projection.orders.map(order => {
    const id = order.technicalIdentity.externalId;
    const fixture = fixtures.find(item => orderId(item.id) === id);
    return {
      id,
      customer: order.orderReference.customerName,
      description: fixture?.name ?? id,
      options: order.lines.flatMap(line => {
        const components = line.demand.confirmed.components.flatMap(component => {
          if (component.field !== "quantity" && component.field !== "femaleQuantity" && component.field !== "maleQuantity") return [];
          const demand = { ...line.ref, namespace: snapshot.namespace, field: component.field };
          const supply = fixture?.supply?.[component.field];
          return [{ key: `${line.ref.externalLineId}/${component.field}`, line, unit: component.unit, demand, supply }];
        });
        return components.length ? components : [{ key: line.ref.externalLineId, line, unit: null, demand: null, supply: undefined }];
      }),
    };
  });
  return { projection, orders };
}

const experiment = /* @__PURE__ */ buildExperimentProjection();
export const experimentOrders = experiment.orders;

export function createExperimentLedger() {
  const availability: readonly MockDispatchAvailability[] = [
    { ref: ref("roja"), supplierId: "B3-PROV-A", productId: "GALLINA", variantId: "ROJA", unit: "JABAS", quantity: 6 },
    { ref: ref("doble"), supplierId: "B3-PROV-A", productId: "GALLINA", variantId: "DOBLE", unit: "JABAS", quantity: null },
    { ref: ref("hembra"), supplierId: "B3-PROV-A", productId: "POLLO", variantId: null, unit: "UND", quantity: 4 },
    { ref: ref("macho"), supplierId: "B3-PROV-A", productId: "POLLO", variantId: null, unit: "UND", quantity: 5 },
    { ref: ref("sin-factor"), supplierId: "B3-PROV-A", productId: "POLLO", variantId: null, unit: "UND", quantity: 8 },
    { ref: ref("cero"), supplierId: "B3-PROV-A", productId: "GALLINA", variantId: "ROJA", unit: "JABAS", quantity: 0 },
  ];
  const bindings = experimentOrders.flatMap(order => order.options.flatMap(({ supply, demand }) =>
    supply && demand ? [{ demand, availability: ref(supply) }] : []));
  return createMockDispatchAvailabilityLedger(experiment.projection, availability, bindings);
}

export const experimentTrucks = [
  { id: "B3-CAMIÓN-01", capacity: 3 },
  { id: "B3-CAMIÓN-02", capacity: 8 },
] as const;
