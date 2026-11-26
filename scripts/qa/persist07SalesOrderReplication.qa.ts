import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  buildWarehouseT2SalesOrderReplicationBatch,
  isReplicationBatchPublishable,
} from "../../src/features/warehouseT2/warehouseT2SalesOrderReplication.ts";

const observedAt = "2026-11-26T18:00:00.000Z";
const change = (list, itemId, kind, item) => ({ list, itemId, kind, item, page: 1 });
const header = {
  id: "header-101", eTag: '"header-v1"', lastModifiedDateTime: "2026-11-26T17:00:00Z",
  fields: { Title: "PV-101", cliente: "Cliente A", Estado_venta: "Confirmado" },
};
const detail = {
  id: "detail-201", eTag: '"detail-v1"', lastModifiedDateTime: "2026-11-26T17:01:00Z",
  fields: {
    Title: "PV-101", cliente: "Cliente A", Producto0: "Producto A", Ave: "Pollo",
    Proveedor: "Proveedor A", unidades: "UND", cantidad: 20, cantidadhembra: 12, cantidadmacho: 8,
    Cantidad_confirmada: 0, Hembra_Confirmado: 0, Macho_confirmado: 0,
  },
};
const baseline = buildWarehouseT2SalesOrderReplicationBatch({
  headerChanges: [change("header", "header-101", "snapshot", header)],
  detailChanges: [change("detail", "detail-201", "snapshot", detail)], observedAt,
});
assert.deepEqual(baseline.counts, {
  headers: 1, details: 1, orders: 1, sourceDeletes: 0, issues: 0, blockingIssues: 0, reviewIssues: 0,
});
assert.equal(baseline.orders[0].externalId, "header-101");
assert.equal(baseline.orders[0].lines[0].externalLineId, "detail-201");
assert.equal(baseline.headers[0].sourceRevision, '"header-v1"');
assert.deepEqual(baseline.headers[0].rawPayload, header);
assert.equal(isReplicationBatchPublishable(baseline), true);

const changedHeader = structuredClone(header);
changedHeader.eTag = '"header-v2"';
changedHeader.fields.cliente = "Cliente A actualizado";
const modified = buildWarehouseT2SalesOrderReplicationBatch({
  headerChanges: [change("header", "header-101", "modified", changedHeader)],
  detailChanges: [change("detail", "detail-201", "modified", detail)], observedAt,
});
assert.equal(modified.headers[0].externalId, "header-101");
assert.equal(modified.headers[0].sourceRevision, '"header-v2"');
assert.equal(modified.headers[0].rawPayload.fields.cliente, "Cliente A actualizado");

const deleted = buildWarehouseT2SalesOrderReplicationBatch({
  headerChanges: [change("header", "header-101", "deleted", { id: "header-101", deleted: { state: "deleted" } })],
  detailChanges: [change("detail", "detail-201", "deleted", { id: "detail-201", deleted: { state: "deleted" } })],
  observedAt,
});
assert.equal(deleted.counts.headers, 0);
assert.equal(deleted.counts.details, 0);
assert.equal(deleted.counts.sourceDeletes, 2);
assert.equal(deleted.deletions.length, 2, "tombstones and external IDs are preserved as deletion records");
assert.deepEqual(deleted.deletions.map(x => x.externalId), ["header-101", "detail-201"]);
assert.equal(deleted.orders.length, 0);

const duplicateTitle = buildWarehouseT2SalesOrderReplicationBatch({
  headerChanges: [
    change("header", "header-101", "snapshot", header),
    change("header", "header-102", "snapshot", { ...header, id: "header-102" }),
  ],
  detailChanges: [], observedAt,
});
assert.equal(duplicateTitle.issues.some(x => x.code === "duplicate_header_title" && x.severity === "blocking"), true);
assert.equal(duplicateTitle.orders.length, 2);
assert.equal(isReplicationBatchPublishable(duplicateTitle), false);

const missingRevision = buildWarehouseT2SalesOrderReplicationBatch({
  headerChanges: [change("header", "header-101", "snapshot", { id: "header-101", fields: { Title: "PV-101", cliente: "Cliente A" } })],
  detailChanges: [], observedAt,
});
assert.equal(missingRevision.issues.some(x => x.code === "missing_source_revision"), true);
assert.equal(isReplicationBatchPublishable(missingRevision), false);

const orphan = buildWarehouseT2SalesOrderReplicationBatch({
  headerChanges: [change("header", "header-101", "snapshot", header)],
  detailChanges: [change("detail", "detail-999", "snapshot", {
    ...detail, id: "detail-999", fields: { ...detail.fields, Title: "PV-UNKNOWN" },
  })], observedAt,
});
assert.equal(orphan.issues.some(x => x.code === "orphan_detail_title" && x.severity === "blocking"), true);
assert.equal(isReplicationBatchPublishable(orphan), false);

const mismatch = buildWarehouseT2SalesOrderReplicationBatch({
  headerChanges: [change("header", "header-101", "snapshot", header)],
  detailChanges: [change("detail", "detail-201", "snapshot", {
    ...detail, eTag: '"detail-v2"', fields: { ...detail.fields, cliente: "Cliente B" },
  })], observedAt,
});
assert.equal(mismatch.issues.some(x => x.code === "customer_mismatch" && x.severity === "blocking"), true);
assert.equal(isReplicationBatchPublishable(mismatch), false);

assert.throws(() => buildWarehouseT2SalesOrderReplicationBatch({
  headerChanges: [], detailChanges: [], observedAt: "not-a-date",
}), TypeError);
assert.throws(() => buildWarehouseT2SalesOrderReplicationBatch({
  headerChanges: [change("detail", "wrong-list", "snapshot", detail)], detailChanges: [], observedAt,
}), TypeError);

const contractText = await readFile(fileURLToPath(new URL("../../src/features/warehouseT2/warehouseT2SalesOrderReplication.ts", import.meta.url)), "utf8");
assert.doesNotMatch(contractText, /supabase\.from|localStorage|sessionStorage|Deno\.env|process\.env/);
assert.match(contractText, /rawPayload/);
assert.match(contractText, /sourceRevision/);
console.log("PERSIST07_SALES_ORDER_REPLICATION_CONTRACT_PASS");
