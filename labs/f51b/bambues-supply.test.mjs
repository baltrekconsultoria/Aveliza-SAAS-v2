import test from "node:test";
import assert from "node:assert/strict";
import { classifyRouteSupply, selectBambuesSupply } from "./bambues-supply.mjs";
const mapping = {bambues:"id-a",trapiche:"id-b",ica:"id-c"};
test("route destination classification uses IDs and leaves unproven routes unknown", () => {
  assert.equal(classifyRouteSupply("id-a",mapping),"bambues");
  assert.equal(classifyRouteSupply("id-b",mapping),"excluded");
  assert.equal(classifyRouteSupply("id-c",mapping),"excluded");
  assert.equal(classifyRouteSupply(null,mapping),"unknown");
  assert.equal(classifyRouteSupply("Bambues",mapping),"unknown");
  assert.equal(classifyRouteSupply("id-other",mapping),"unknown");
});
test("shared purchase item keeps both route decisions and rejects duplicates", () => {
  const result=selectBambuesSupply([
    {routeId:"r1",purchaseItemId:"p1",destinationId:"id-a"},
    {routeId:"r2",purchaseItemId:"p1",destinationId:"id-c"},
    {routeId:"r3",purchaseItemId:"p1",destinationId:null}
  ],mapping);
  assert.deepEqual(result.map(x=>x.eligibility),["bambues","excluded","unknown"]);
  assert.throws(()=>selectBambuesSupply([{routeId:"r",purchaseItemId:"p"},{routeId:"r",purchaseItemId:"p"}],mapping));
  assert.throws(()=>classifyRouteSupply("id-a",{...mapping,ica:"id-a"}));
  assert.throws(()=>classifyRouteSupply(null,{}));
});