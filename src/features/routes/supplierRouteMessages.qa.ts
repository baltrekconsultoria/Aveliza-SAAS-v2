import { strict as assert } from "node:assert";
import {
  assignSupplierOrdinals,
  formatSupplierRouteMessage,
  formatSupplierRouteMessages,
  validateSupplierRouteMessageData,
} from "./supplierRouteMessages";
import { sortByProductPriority } from "../products/productPriorityOrder";

const routes = [
  ["A-1", "A", 1], ["B-2", "B", 2], ["A-3", "A", 3],
  ["C-4", "C", 4], ["B-5", "B", 5], ["A-8", "A", 8],
].map(([supabaseId, supplierId, departureOrder]) => ({
  supabaseId: String(supabaseId), supplierId: String(supplierId), supplierName: String(supplierId),
  departureOrder: Number(departureOrder), fleetUnitPlate: null, farmName: "Granja",
}));

const ordinalized = assignSupplierOrdinals(routes);
assert.deepEqual(ordinalized.filter((route) => route.supplierId === "A").map((route) => route.supplierOrdinal), [1, 2, 3]);
assert.deepEqual(ordinalized.filter((route) => route.supplierId === "B").map((route) => route.supplierOrdinal), [1, 2]);
assert.equal(ordinalized.find((route) => route.supabaseId === "A-8")?.supplierOrdinal, 3);
assert.deepEqual(assignSupplierOrdinals(routes.filter((route) => route.supabaseId !== "A-1")).filter((route) => route.supplierId === "A").map((route) => route.supplierOrdinal), [1, 2]);
assert.deepEqual(sortByProductPriority(["Pollo Hembra", "Gallina", "Pollo Macho", "Pavo"], (name) => name), ["Pollo Macho", "Pollo Hembra", "Gallina", "Pavo"]);

const completeRoute = {
  routeId: "route-1",
  supplierOrdinal: 1,
  supplierName: "Proveedor",
  origin: "Origen",
  destination: "Destino",
  assignedCratesTotal: 10,
  fleetUnitPlate: "ABC-123",
  trailerPlate: null,
  carrierName: "Transportista",
  driverName: "Chofer",
  farmName: "Granja",
  farmZone: "Zona",
  purchasingCompanyName: "Compradora",
  lines: [{ productName: "Pollo Macho", assignedCrates: 10, birdsPerCrate: 8 }],
};

const noTrailerValidation = validateSupplierRouteMessageData(completeRoute);
assert.equal(noTrailerValidation.valid, true);
assert.equal(noTrailerValidation.missing.includes("Tráiler"), false);
assert.equal(
  formatSupplierRouteMessage(completeRoute).split("\n").filter((line) => line === "/// NA").length,
  1,
);

const blankTrailerValidation = validateSupplierRouteMessageData({
  ...completeRoute,
  trailerPlate: "   ",
});
assert.equal(blankTrailerValidation.valid, true);
assert.equal(formatSupplierRouteMessage({ ...completeRoute, trailerPlate: "   " }).includes("/// NA"), true);

const noDriverValidation = validateSupplierRouteMessageData({ ...completeRoute, driverName: null });
assert.equal(noDriverValidation.valid, false);
assert.equal(noDriverValidation.missing.includes("Chofer"), true);

const zeroCratesRoute = {
  ...completeRoute,
  lines: [{ productName: "Producto", assignedCrates: 0, birdsPerCrate: 8 }],
};
const zeroCratesValidation = validateSupplierRouteMessageData(zeroCratesRoute);
assert.equal(zeroCratesValidation.valid, true);
assert.equal(zeroCratesValidation.missing.includes("Producto 1: jabas"), false);
assert.equal(formatSupplierRouteMessage(zeroCratesRoute).includes("Producto - 0*8 = 0"), true);

const multiProductRoute = {
  ...completeRoute,
  lines: [
    { productName: "Producto A", assignedCrates: 0, birdsPerCrate: 8 },
    { productName: "Producto B", assignedCrates: 10, birdsPerCrate: 8 },
  ],
};
const multiProductMessage = formatSupplierRouteMessage(multiProductRoute);
assert.equal(multiProductMessage.includes("Producto A - 0*8 = 0"), true);
assert.equal(multiProductMessage.includes("Producto B - 10*8 = 80"), true);

const multiRouteMessage = formatSupplierRouteMessages([
  zeroCratesRoute,
  {
    ...completeRoute,
    routeId: "route-2",
    supplierOrdinal: 2,
    lines: [{ productName: "Producto B", assignedCrates: 5, birdsPerCrate: 8 }],
  },
]);
assert.equal(multiRouteMessage.includes("Producto - 0*8 = 0"), true);
assert.equal(multiRouteMessage.includes("Producto B - 5*8 = 40"), true);

const routeWithInvalidAssignedCrates = (assignedCrates: unknown) => ({
  ...completeRoute,
  lines: [{ productName: "Producto", assignedCrates, birdsPerCrate: 8 }],
}) as typeof completeRoute;

for (const assignedCrates of [null, undefined, Number.NaN, -1]) {
  const validation = validateSupplierRouteMessageData(
    routeWithInvalidAssignedCrates(assignedCrates),
  );
  assert.equal(validation.valid, false);
  assert.equal(validation.missing.includes("Producto 1: jabas"), true);
}
