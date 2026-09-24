import { strict as assert } from "node:assert";
import { assignSupplierOrdinals } from "./supplierRouteMessages";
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
