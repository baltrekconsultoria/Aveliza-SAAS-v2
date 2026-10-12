import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const source = readFileSync(resolve("scripts/qa/provisionQaViewer.ts"), "utf8");

assert.doesNotMatch(source, /service_role/i, "must not use elevated server credentials");
assert.doesNotMatch(source, /SUPABASE_SERVICE_ROLE_KEY/, "must not read elevated server credentials");
assert.doesNotMatch(source, /\.from\([^)]*\)\.update\s*\(/s, "must not update tables directly");
assert.doesNotMatch(source, /\.insert\s*\(/, "must not insert rows directly");
assert.doesNotMatch(source, /\.delete\s*\(/, "must not delete rows directly");
assert.doesNotMatch(source, /\bsql\b/i, "must not execute database statements directly");
assert.match(source, /\.from\("profiles"\)\s*\.select\("id, role, is_active"\)/s, "must only read profiles");
assert.match(source, /\.rpc\("admin_set_user_role"/, "must use role RPC");
assert.match(source, /\.rpc\("admin_set_user_active"/, "must use activation RPC");
assert.match(source, /const apply = process\.argv\.slice\(2\)\.includes\("--apply"\)/, "must default to check-only");
assert.match(source, /if \(!apply\)[\s\S]*return;/, "must require --apply before writes");
assert.match(source, /if \(profile\.role === null && profile\.is_active === false\) return "new";/, "only a new inactive profile is eligible");
assert.match(source, /return "blocked";/, "a productive role such as buyer must be rejected");
assert.match(source, /if \(state !== "new"\) fail\("Target is not eligible for provisioning\."\);/, "must fail closed for production roles");

console.log("provisionQaViewer static QA passed");
