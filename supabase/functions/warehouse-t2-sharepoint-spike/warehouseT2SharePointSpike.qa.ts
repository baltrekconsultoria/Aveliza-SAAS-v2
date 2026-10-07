import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  classifyMicrosoftHttpStatus,
  classifyMicrosoftRequestFailure,
  readWarehouseT2SharePointSpikeConfig,
  WarehouseT2SharePointSpikeConfigurationError,
} from "../_shared/warehouseT2SharePointSpike";

const completeConfig = (name: string) => ({
  WAREHOUSE_T2_MS_TENANT_ID: "tenant",
  WAREHOUSE_T2_MS_CLIENT_ID: "client",
  WAREHOUSE_T2_MS_CLIENT_SECRET: "secret",
  WAREHOUSE_T2_MS_SITE_ID: "site",
} as Record<string, string>)[name];

assert.deepEqual(readWarehouseT2SharePointSpikeConfig(completeConfig), {
  tenantId: "tenant", clientId: "client", clientSecret: "secret", siteId: "site",
});
assert.throws(
  () => readWarehouseT2SharePointSpikeConfig((name) => name === "WAREHOUSE_T2_MS_SITE_ID" ? "" : completeConfig(name)),
  WarehouseT2SharePointSpikeConfigurationError,
);

assert.equal(classifyMicrosoftHttpStatus(401), "microsoft_unauthorized");
assert.equal(classifyMicrosoftHttpStatus(403), "microsoft_forbidden");
assert.equal(classifyMicrosoftHttpStatus(429), "rate_limited");
assert.equal(classifyMicrosoftHttpStatus(500), "unexpected");
assert.equal(classifyMicrosoftRequestFailure(new DOMException("", "TimeoutError")), "timeout");
assert.equal(classifyMicrosoftRequestFailure(new TypeError("network")), "unreachable");

const functionPath = fileURLToPath(new URL("./index.ts", import.meta.url));
const functionText = await readFile(functionPath, "utf8");
const graphRequests = [...functionText.matchAll(
  /fetch\(\s*`https:\/\/graph\.microsoft\.com\/[^`]+`\s*,\s*\{([\s\S]*?)\}\s*,?\s*\)/g,
)];
assert.equal(graphRequests.length, 1, "4A.3 must make exactly one operational Graph request");
const graphRequestOptions = graphRequests[0][1];
assert.match(graphRequestOptions, /method:\s*"GET"/, "Graph request must use GET");
for (const forbiddenGraphWrite of ["POST", "PATCH", "PUT", "DELETE"]) {
  assert.doesNotMatch(graphRequestOptions, new RegExp(`method:\\s*"${forbiddenGraphWrite}"`), `Graph must not use ${forbiddenGraphWrite}`);
}
assert.equal(functionText.includes("/lists/"), false, "4A.3 must not read SharePoint list items");
assert.equal(functionText.includes("mapWarehouseT2SalesOrders"), false, "4A.3 must not run the mapper");
for (const secretField of ["access_token", "client_secret", "Authorization"]) {
  const returnedBodies = functionText.match(/return json\([\s\S]*?\);/g) ?? [];
  assert.ok(returnedBodies.every((body) => !body.includes(secretField)), `${secretField} must not be returned`);
}

console.log("warehouse T2 SharePoint spike QA: PASS");
