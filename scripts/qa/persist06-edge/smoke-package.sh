#!/usr/bin/env bash
set -euo pipefail
test -n "${P06_PACK_DIR:-}"
test -f "$P06_PACK_DIR/manifest.sha256"
cd "$P06_PACK_DIR"
sha256sum -c manifest.sha256
# Deno checks and locks dependencies; runtime may only bind local test listener.
deno check --frozen --config deno.json index.ts
run_case() {
  local flag="$1" expect="$2" code="$3" pid status
  env -u P06_QA_WRITE_ENABLED P06_QA_READ_ENABLED="$flag" NODE_ENV=test \
    deno run --cached-only --frozen --no-prompt --config deno.json \
      --allow-env=NODE_ENV,P06_QA_READ_ENABLED,P06_QA_WRITE_ENABLED \
      --allow-net=0.0.0.0:8000 index.ts >"${RUNNER_TEMP}/p06-package-smoke.log" 2>&1 &
  pid=$!
  trap 'kill "$pid" 2>/dev/null || true' RETURN
  for i in $(seq 1 40); do
    if status=$(curl --silent --max-time 1 --output "${RUNNER_TEMP}/p06-package-reply.json" --write-out '%{http_code}' -X POST http://127.0.0.1:8000/persist06-qa/read); then
      test "$status" = "$expect"
      node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));if(r.ok!==false||r.code!==process.argv[2])process.exit(1)' "${RUNNER_TEMP}/p06-package-reply.json" "$code"
      status=$(curl --silent --max-time 1 --output "${RUNNER_TEMP}/p06-package-reply.json" --write-out '%{http_code}' -X POST http://127.0.0.1:8000/functions/v1/persist06-qa/write)
      test "$status" = "$expect"
      kill "$pid"; wait "$pid" || true
      trap - RETURN
      return 0
    fi
    if ! kill -0 "$pid" 2>/dev/null; then echo "P06 packaged runtime stopped" >&2; return 1; fi
    sleep 0.25
  done
  echo "P06 packaged runtime unavailable" >&2
  return 1
}
if test "${P06_HOSTED_OFF:-0}" = 1; then
  run_case 1 404 PILOT_DISABLED
  run_case invalid 404 PILOT_DISABLED
else
  run_case 0 404 PILOT_DISABLED
  run_case invalid 503 NOT_CONFIGURED
fi
echo "PERSIST06_EDGE_PACKAGE_SMOKE_PASS: frozen dependency graph, actual local HTTP listener, OFF and invalid-config fail closed"
