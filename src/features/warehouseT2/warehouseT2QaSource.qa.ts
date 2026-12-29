import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("./warehouseT2QaSupabaseSource.ts", import.meta.url), "utf8");
for (const rpc of ["warehouse_t2_qa_list_contexts", "warehouse_t2_qa_get_context", "warehouse_t2_qa_get_route_context"]) {
  assert.match(source, new RegExp(rpc), `missing ${rpc}`);
}
assert.doesNotMatch(source, /\.from\(|\.insert\(|\.update\(|\.delete\(|functions\.invoke|r2-|sharepoint/i, "QA source must only use QA RPCs");
console.log("Warehouse T2 QA source contract passed: no direct table or mutation calls.");
