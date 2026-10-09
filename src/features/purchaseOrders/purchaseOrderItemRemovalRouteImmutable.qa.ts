import { strict as assert } from "node:assert";
import {
  normalizePurchaseOrderRepositoryError,
} from "./purchaseOrderRepositorySupport";
import { purchaseOrderMutationErrorMessage } from "./purchaseOrderMessages";

const error = normalizePurchaseOrderRepositoryError({
  code: "P0001",
  message: "purchase_order.item_removal_route_immutable",
});

assert.equal(error.code, "item_removal_route_immutable");
assert.equal(
  purchaseOrderMutationErrorMessage(error),
  "No se puede retirar este producto porque figura en una ruta con carga real o en una ruta cuyo historial ya no puede modificarse.",
);
