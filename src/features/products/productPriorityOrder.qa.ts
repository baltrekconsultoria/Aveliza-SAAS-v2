import { strict as assert } from "node:assert";
import {
  normalizeProductPriorityName,
  sortByProductPriority,
} from "./productPriorityOrder";

const products = [
  "Pavo Macho",
  "Gallina Negra",
  "Pollo Hembra",
  "Gallina Roja",
  "Pollo Macho",
  "Gallina Doble",
  "Otro Producto",
];

assert.deepEqual(
  sortByProductPriority(products, (product) => product),
  [
    "Pollo Macho",
    "Pollo Hembra",
    "Gallina Roja",
    "Gallina Negra",
    "Gallina Doble",
    "Pavo Macho",
    "Otro Producto",
  ],
);
assert.equal(normalizeProductPriorityName("  GALLINA RÓJA  "), "gallina roja");
