/**
 * INT-04-B: Pure source-binding proposal gate. NO live joins, no permission
 * checks, no inventory mutations. Produces only PENDING_SERVER_ATTESTATION.
 * An operational binding must be verified against T1/Graph and signed-off
 * by a server-side supervisor before becoming a persistent relationship.
 */
export interface T2GraphSalesWitness {
  readonly headerList: "TBR_CLIENTES";
  readonly detailList: "TBR_CLIENTES_DETALLE";
  readonly headerGraphItemId: string;
  readonly detailGraphItemId: string;
  readonly detailAssociatedHeaderGraphId: string | null;
  readonly headerRevision: string;
  readonly detailRevision: string;
  readonly estadoVenta: "Confirmado" | "Pre-venta" | "DESCONOCIDO";
  readonly confirmedQuantity: number | null;
  readonly unit: string | null;
}

export interface T2T1LotWitness {
  readonly purchaseOrderId: string;
  readonly purchaseOrderItemId: string;
  readonly lotId: string;
  readonly routeId: string | null;
  readonly itemBelongsToOrderVerified: boolean;
  readonly lotBelongsToItemVerified: boolean;
}

export interface T2ExplicitAllocationProposal {
  readonly proposalId: string;
  readonly graph: T2GraphSalesWitness;
  readonly t1: T2T1LotWitness;
  readonly quantity: number;
  readonly supervisorReviewRef: string | null;
  readonly customerListId: string | null;
  readonly loadId: string | null;
  readonly mappingEvidenceRef: string | null;
  readonly origin: "EXPLICIT_SUPERVISOR_MATCH" | "IMPORTED_REFERENCE";
}

export type T2BindingIssue =
  | "MISSING_IDENTITY" | "MISSING_REVISION" | "NOT_CONFIRMED"
  | "DETAIL_PARENT_UNVERIFIED" | "T1_ORDER_ITEM_UNVERIFIED"
  | "LOT_SOURCE_UNVERIFIED" | "MISSING_EXPLICIT_EVIDENCE"
  | "INVALID_ALLOCATION" | "NOT_ENOUGH_CONFIRMED_QUANTITY"
  | "UNAPPROVED_ORIGIN";

export type T2BindingGateResult =
  | { readonly status: "BLOCKED"; readonly issues: readonly T2BindingIssue[] }
  | { readonly status: "PENDING_SERVER_ATTESTATION"; readonly issues: readonly [] };

const present = (s: string | null | undefined): boolean => typeof s === "string" && s.trim().length > 0;

/**
 * Checks that a proposed cross-system binding has enough evidence to be
 * taken to a server. Does NOT turn a user-supplied evidenceRef into approval.
 */
export function evaluateT2ExplicitAllocation(
  p: T2ExplicitAllocationProposal,
): T2BindingGateResult {
  const issues = new Set<T2BindingIssue>();
  if (![p.proposalId, p.graph.headerGraphItemId, p.graph.detailGraphItemId,
    p.t1.purchaseOrderId, p.t1.purchaseOrderItemId, p.t1.lotId].every(present)) {
    issues.add("MISSING_IDENTITY");
  }
  if (!present(p.graph.headerRevision) || !present(p.graph.detailRevision)) {
    issues.add("MISSING_REVISION");
  }
  if (p.graph.estadoVenta !== "Confirmado") issues.add("NOT_CONFIRMED");
  if (!present(p.graph.detailAssociatedHeaderGraphId) ||
      p.graph.detailAssociatedHeaderGraphId !== p.graph.headerGraphItemId) {
    issues.add("DETAIL_PARENT_UNVERIFIED");
  }
  if (!p.t1.itemBelongsToOrderVerified) issues.add("T1_ORDER_ITEM_UNVERIFIED");
  if (!p.t1.lotBelongsToItemVerified) issues.add("LOT_SOURCE_UNVERIFIED");
  if (!present(p.mappingEvidenceRef) || !present(p.supervisorReviewRef)) {
    issues.add("MISSING_EXPLICIT_EVIDENCE");
  }
  if (p.origin !== "EXPLICIT_SUPERVISOR_MATCH") issues.add("UNAPPROVED_ORIGIN");
  if (!Number.isSafeInteger(p.quantity) || p.quantity <= 0 ||
      p.graph.confirmedQuantity === null ||
      !Number.isSafeInteger(p.graph.confirmedQuantity) || p.graph.confirmedQuantity < 0) {
    issues.add("INVALID_ALLOCATION");
  } else if (p.quantity > p.graph.confirmedQuantity) {
    issues.add("NOT_ENOUGH_CONFIRMED_QUANTITY");
  }
  if (issues.size) return { status: "BLOCKED", issues: [...issues] };
  return { status: "PENDING_SERVER_ATTESTATION", issues: [] };
}
