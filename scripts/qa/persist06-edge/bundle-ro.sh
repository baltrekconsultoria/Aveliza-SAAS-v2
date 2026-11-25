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
mkdir -p "$P06_RO_BUNDLE" "$P06_RO_BUNDLE/repeat" "$P06_RO_BUNDLE/cache"
cd "$P06_RO_SOURCE"
sha256sum -c manifest.sha256
deno --version | head -n 1 | grep -Eq '^deno 2\.5\.6([[:space:]]|$)'
deno check --frozen --config deno.json index.ts
# The source deno.json requires a frozen lock. Check its digest before and after bundling.
deno bundle --output "$P06_RO_BUNDLE/index.js" index.ts
deno bundle --output "$P06_RO_BUNDLE/repeat/index.js" index.ts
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
# Exercise the actual single-file release with RO on and a fixture configuration, never real secrets.
# Restrict network to the listener; no external Auth or DB connection can be made.
# The env allowlist excludes all RW secrets, even while the inherited write flag is ON.
env -i PATH="$PATH" HOME="$HOME" DENO_DIR="$P06_RO_BUNDLE/cache" NODE_ENV=test \
 P06_QA_READ_ENABLED=1 P06_QA_WRITE_ENABLED=1 \
 P06_QA_PROJECT_URL=https://tvwjtuotawpamkgtiote.supabase.co \
 P06_QA_ORIGINS=https://qa.example.invalid \
 P06_QA_RO_DB_URL='postgresql://aveliza_p06_cloud_ro.tvwjtuotawpamkgtiote:fixture@aws-1-us-west-2.pooler.supabase.com:5432/postgres?sslmode=verify-full' \
 P06_QA_DB_CA_PEM="$(printf '%s\n' '-----BEGIN CERTIFICATE-----' 'ZmFrZQ==' '-----END CERTIFICATE-----')" \
 P06_QA_RO_HMAC_HEX="$(printf 'ab%.0s' {1..32})" P06_QA_PUBLISHABLE_KEY=sb_publishable_fixture \
 deno run --cached-only --no-config --no-lock --no-npm --no-remote --no-prompt \
 --allow-env=NODE_ENV,P06_QA_READ_ENABLED,P06_QA_WRITE_ENABLED,P06_QA_PROJECT_URL,P06_QA_ORIGINS,P06_QA_RO_DB_URL,P06_QA_DB_CA_PEM,P06_QA_RO_HMAC_HEX,P06_QA_PUBLISHABLE_KEY,PGMAX_LIFETIME,PGMAX_PIPELINE,PGBACKOFF,PGKEEP_ALIVE,PGDEBUG,PGFETCH_TYPES,PGPUBLICATIONS,PGTARGET_SESSION_ATTRS,PGAPPNAME,PGTARGETSESSIONATTRS \
 --allow-net=0.0.0.0:8000 index.js > "$RUNNER_TEMP/p06-ro-bundle-smoke.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
url='http://127.0.0.1:8000/functions/v1/persist06-qa'
ready=0
for i in $(seq 1 40); do
 if curl --silent --max-time 1 --output /dev/null "$url/read"; then ready=1; break; fi
 kill -0 "$pid" 2>/dev/null || break
 sleep 0.25
done
test "$ready" = 1
probe() {
 local channel="$1" origin="$2" expected="$3" code="$4" status
 status=$(curl --silent --show-error --max-time 3 --output reply.json --write-out '%{http_code}' -X POST -H "Origin: $origin" -H 'Content-Type: application/json' --data '{}' "$url/$channel")
 test "$status" = "$expected"
 node -e 'const r=JSON.parse(require("fs").readFileSync("reply.json","utf8"));if(r.ok!==false||r.code!==process.argv[1])process.exit(1)' "$code"
 printf 'P06_RO_BUNDLE channel=%s status=%s code=%s\n' "$channel" "$status" "$code"
}
probe read https://qa.example.invalid 401 UNAUTHORIZED
probe read https://wrong.invalid 403 ORIGIN_DENIED
probe write https://qa.example.invalid 404 PILOT_DISABLED
kill "$pid"; wait "$pid" || true
trap - EXIT
sha256sum index.js > index.js.sha256
echo 'P06_RO_BUNDLE_PASS: deterministic single-file output; empty dependency cache; RO listener, no JWT, wrong origin, write blocked'
