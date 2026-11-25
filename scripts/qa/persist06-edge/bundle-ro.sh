#!/usr/bin/env bash
set -euo pipefail
# CI only: work on the frozen RO source package in a fresh, external directory.
test -n "${RUNNER_TEMP:-}"
test -n "${P06_RO_SOURCE:-}"
test -n "${P06_RO_BUNDLE:-}"
case "$P06_RO_SOURCE" in "$RUNNER_TEMP"/*) ;; *) exit 1;; esac
case "$P06_RO_BUNDLE" in "$RUNNER_TEMP"/*) ;; *) exit 1;; esac
test -f "$P06_RO_SOURCE/manifest.sha256"
test ! -e "$P06_RO_BUNDLE"
mkdir -p "$P06_RO_BUNDLE" "$P06_RO_BUNDLE/repeat" "$P06_RO_BUNDLE/cache" "$P06_RO_BUNDLE/home" "$P06_RO_BUNDLE/tmp"
builder="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/bundle-ro.mjs"
cd "$P06_RO_SOURCE"
sha256sum -c manifest.sha256
deno --version | head -n 1 | grep -Eq '^deno 2\.5\.6([[:space:]]|$)'
deno check --frozen --config deno.json index.ts
# The source deno.json requires a frozen lock. Check its digest before and after bundling.
node "$builder" "$P06_RO_BUNDLE/index.js"
node "$builder" "$P06_RO_BUNDLE/repeat/index.js"
cmp "$P06_RO_BUNDLE/index.js" "$P06_RO_BUNDLE/repeat/index.js"
sha256sum -c manifest.sha256
cd "$P06_RO_BUNDLE"
# An independent empty cache and no source configuration/dependencies.
# Reject npm or remote graph imports, allowing only the bundle and runtime-provided node built-ins.
DENO_DIR="$P06_RO_BUNDLE/cache" deno info --json --no-config --no-lock --no-npm --no-remote index.js > graph.json
node --input-type=module -e '
 import fs from "node:fs";
 import {pathToFileURL} from "node:url";
 const graph=JSON.parse(fs.readFileSync("graph.json","utf8"));
 const entry=pathToFileURL(process.cwd()+"/index.js").href;
 if(!Array.isArray(graph.modules)||!graph.modules.some(m=>m.specifier===entry))throw Error("P06_BUNDLE_GRAPH");
 if(Object.keys(graph.npmPackages??{}).length||graph.modules.some(m=>m.error||(m.specifier!==entry&&!m.specifier.startsWith("node:"))))throw Error("P06_BUNDLE_EXTERNAL_DEPENDENCY");
 console.log("P06_BUNDLE_GRAPH_PASS");
'
# Hosted Edge does not guarantee Node's global Buffer (observed 500 on v4).
# Exercise the unchanged release with this global deliberately absent.
cat > edge-globals-smoke.js <<'JS'
Object.defineProperty(globalThis, "Buffer", { value: undefined, writable: true, configurable: true });
if (typeof globalThis.Buffer !== "undefined") throw Error("P06_EDGE_GLOBAL_BUFFER_PRESENT");
console.log("P06_EDGE_GLOBAL_BUFFER_ABSENT");
await import("./index.js");
JS
# Exercise the actual single-file release with RO on and a fixture configuration, never real secrets.
# Restrict network to the listener; no external Auth or DB connection can be made.
# env -i exposes only explicitly supplied CI fixtures, not runner variables or credentials.
# Bundled Node/CJS modules may enumerate optional environment defaults or resolve
# local metadata. Allow env inside this sanitized process and read only its bundle
# directory; never permit external network, subprocesses or arbitrary file access.
# The source runtime Deno tests still enforce the narrower per-variable allowlist.
env -i PATH="$PATH" HOME="$P06_RO_BUNDLE/home" TMPDIR="$P06_RO_BUNDLE/tmp" DENO_DIR="$P06_RO_BUNDLE/cache" NODE_ENV=test \
 P06_QA_READ_ENABLED=1 P06_QA_WRITE_ENABLED=1 \
 P06_QA_PROJECT_URL=https://tvwjtuotawpamkgtiote.supabase.co \
 P06_QA_ORIGINS=https://qa.example.invalid \
 P06_QA_RO_DB_URL='postgresql://aveliza_p06_cloud_ro.tvwjtuotawpamkgtiote:fixture@aws-1-us-west-2.pooler.supabase.com:5432/postgres?sslmode=verify-full' \
 P06_QA_DB_CA_PEM="$(printf '%s\n' '-----BEGIN CERTIFICATE-----' 'ZmFrZQ==' '-----END CERTIFICATE-----')" \
 P06_QA_RO_HMAC_HEX="$(printf 'ab%.0s' {1..32})" P06_QA_PUBLISHABLE_KEY=sb_publishable_fixture \
 deno run --cached-only --no-config --no-lock --no-npm --no-remote --no-prompt \
 --allow-env --allow-read="$P06_RO_BUNDLE" \
 --allow-net=0.0.0.0:8000 edge-globals-smoke.js > "$RUNNER_TEMP/p06-ro-bundle-smoke.log" 2>&1 &
pid=$!
cleanup() {
 local rc=$?
 trap - EXIT
 if test "$rc" -ne 0; then
  echo "P06_RO_BUNDLE_FAILED rc=$rc (fixture-only process diagnostics)"
  # This process was started with env -i and has only synthetic credentials.
  # Do not dump the environment or response body.
  tail -n 40 "$RUNNER_TEMP/p06-ro-bundle-smoke.log" >&2 || true
 fi
 kill "$pid" 2>/dev/null || true
 wait "$pid" 2>/dev/null || true
 exit "$rc"
}
trap cleanup EXIT
url='http://127.0.0.1:8000/functions/v1/persist06-qa'
ready=0
for i in $(seq 1 40); do
 if curl --silent --max-time 1 --output /dev/null "$url/read"; then ready=1; break; fi
 kill -0 "$pid" 2>/dev/null || break
 sleep 0.25
done
if test "$ready" != 1; then echo "P06_RO_BUNDLE_LISTENER_NOT_READY" >&2; exit 1; fi
probe() {
 local channel="$1" origin="$2" expected="$3" code="$4" status
 status=$(curl --silent --show-error --max-time 3 --output reply.json --write-out '%{http_code}' -X POST -H "Origin: $origin" -H 'Content-Type: application/json' --data '{}' "$url/$channel")
 printf 'P06_RO_BUNDLE channel=%s status=%s expected=%s\n' "$channel" "$status" "$expected"
 node -e 'let r;try{r=JSON.parse(require("fs").readFileSync("reply.json","utf8"));}catch{throw Error("P06_RO_BUNDLE_NON_JSON");}const known=["UNAUTHORIZED","ORIGIN_DENIED","PILOT_DISABLED","NOT_CONFIGURED"];console.log("P06_RO_BUNDLE_RESPONSE="+(known.includes(r.code)?r.code:"UNEXPECTED_CODE"));if(r.ok!==false||r.code!==process.argv[1])process.exit(1)' "$code"
 test "$status" = "$expected"
}
probe read https://qa.example.invalid 401 UNAUTHORIZED
probe read https://wrong.invalid 403 ORIGIN_DENIED
probe write https://qa.example.invalid 404 PILOT_DISABLED
kill "$pid"; wait "$pid" || true
trap - EXIT
grep -Fq 'P06_EDGE_GLOBAL_BUFFER_ABSENT' "$RUNNER_TEMP/p06-ro-bundle-smoke.log"
rm edge-globals-smoke.js
sha256sum index.js > index.js.sha256
echo 'P06_RO_BUNDLE_PASS: deterministic single-file output; empty dependency cache; RO listener, no JWT, wrong origin, write blocked'
