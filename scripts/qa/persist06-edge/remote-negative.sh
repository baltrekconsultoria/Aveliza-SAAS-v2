#!/usr/bin/env bash
set -euo pipefail
# Fixed first-party endpoint, no credentials, no valid JWT and no operational payload.
# TLS verification is mandatory. Do not follow redirects or print response bodies.
base='https://tvwjtuotawpamkgtiote.supabase.co/functions/v1/persist06-qa'
for channel in read write; do
 for mode in missing invalid; do
  args=()
  if test "$mode" = invalid; then args=(-H 'Authorization: Bearer p06-invalid-not-a-jwt'); fi
  status=$(curl --silent --show-error --proto '=https' --tlsv1.2 --connect-timeout 10 --max-time 25 --output /dev/null --write-out '%{http_code}' -X POST -H 'Content-Type: application/json' --data '{}' "${args[@]}" "$base/$channel")
  printf 'P06_REMOTE_NEGATIVE channel=%s token=%s status=%s\n' "$channel" "$mode" "$status"
  case "$status" in 401|403) ;; *) echo 'P06_REMOTE_JWT_GATE_NOT_CERTIFIED' >&2; exit 1;; esac
 done
done
echo 'P06_REMOTE_JWT_GATE_PASS: no token or invalid token rejected; no authenticated runtime or SQL claim'
