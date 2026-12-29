import { strict as assert } from "node:assert";
import { normalizeLegacyRole } from "../../config/roles";
import { isAppRole } from "./SupabaseAuthAdapter";

assert.equal(isAppRole("qa_viewer"), true, "qa_viewer must bootstrap from profiles.role");
assert.equal(normalizeLegacyRole("qa_viewer"), "qa_viewer");
for (const role of ["administrator", "buyer", "t1_programmer", "driver"]) {
  assert.equal(isAppRole(role), true, `${role} regression`);
}
assert.equal(isAppRole("not-a-role"), false);
console.log("QA role contract passed: qa_viewer is recognized; active/inactive enforcement remains in SupabaseAuthAdapter.resolveUser.");
