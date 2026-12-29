import assert from "node:assert/strict";
import { evaluateT2ExplicitAllocation, type T2ExplicitAllocationProposal } from "./int04bSourceBindingGate";

const approvedShape: T2ExplicitAllocationProposal = {
  proposalId: "allocation-1",
  graph: {
    headerList: "TBR_CLIENTES", detailList: "TBR_CLIENTES_DETALLE",
    headerGraphItemId: "123", detailGraphItemId: "789",
    detailAssociatedHeaderGraphId: "123",
    headerRevision: "eTag-H", detailRevision: "eTag-L",
    estadoVenta: "Confirmado", confirmedQuantity: 20, unit: "UND",
  },
  t1: {
    purchaseOrderId: "a1000000-0000-4000-8000-000000000001",
    purchaseOrderItemId: "b1000000-0000-4000-8000-000000000001",
    lotId: "lot-proposed", routeId: null,
    itemBelongsToOrderVerified: true, lotBelongsToItemVerified: true,
  },
  quantity: 15, supervisorReviewRef: "review-1",
  customerListId: null, loadId: null, mappingEvidenceRef: "evidence-1",
  origin: "EXPLICIT_SUPERVISOR_MATCH",
};
const ready = evaluateT2ExplicitAllocation(approvedShape);
assert.deepEqual(ready, { status: "PENDING_SERVER_ATTESTATION", issues: [] },
  "even a complete client proposal cannot directly authorize stock");

const blocked = (change: Partial<T2ExplicitAllocationProposal>, expected: string) => {
  const result = evaluateT2ExplicitAllocation({ ...approvedShape, ...change });
  assert.equal(result.status, "BLOCKED");
  if (result.status === "BLOCKED") assert.ok(result.issues.includes(expected as never), JSON.stringify(result.issues));
};
blocked({ graph: { ...approvedShape.graph, estadoVenta: "Pre-venta" } }, "NOT_CONFIRMED");
blocked({ graph: { ...approvedShape.graph, estadoVenta: "DESCONOCIDO" } }, "NOT_CONFIRMED");
blocked({ graph: { ...approvedShape.graph, headerRevision: "" } }, "MISSING_REVISION");
blocked({ graph: { ...approvedShape.graph, confirmedQuantity: null } }, "INVALID_ALLOCATION");
blocked({ graph: { ...approvedShape.graph, detailAssociatedHeaderGraphId: "DIFFERENT-HEADER" } }, "DETAIL_PARENT_UNVERIFIED");
blocked({ graph: { ...approvedShape.graph, detailAssociatedHeaderGraphId: null } }, "DETAIL_PARENT_UNVERIFIED");
blocked({ t1: { ...approvedShape.t1, itemBelongsToOrderVerified: false } }, "T1_ORDER_ITEM_UNVERIFIED");
blocked({ t1: { ...approvedShape.t1, lotBelongsToItemVerified: false } }, "LOT_SOURCE_UNVERIFIED");
blocked({ t1: { ...approvedShape.t1, purchaseOrderId: "" } }, "MISSING_IDENTITY");
blocked({ mappingEvidenceRef: null }, "MISSING_EXPLICIT_EVIDENCE");
blocked({ supervisorReviewRef: null }, "MISSING_EXPLICIT_EVIDENCE");
blocked({ origin: "IMPORTED_REFERENCE" }, "UNAPPROVED_ORIGIN");
blocked({ quantity: 21 }, "NOT_ENOUGH_CONFIRMED_QUANTITY");
blocked({ quantity: 0 }, "INVALID_ALLOCATION");
blocked({ quantity: 1.5 }, "INVALID_ALLOCATION");

// Title, product label, customer name, vehicle plate and date are intentionally
// absent from the allocation gate: they cannot become a foreign key by matching.
assert.equal("displayLabel" in approvedShape.graph, false);
assert.equal("supplierName" in approvedShape.graph, false);
console.log("INT04B binding gate PASS: explicit IDs, revisions, confirmed status, supervisor review; never auto-approved");
