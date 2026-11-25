#!/usr/bin/env bash
set -euo pipefail
# Build a candidate ZIP for a protected draft only. No deploy token or remote action.
test -n "${RUNNER_TEMP:-}"
test -n "${GITHUB_SHA:-}"
test -s dist-qa-persistence-cloud-ro/qa-persistence-cloud.html
out="$RUNNER_TEMP/p06-netlify-ro"
test ! -e "$out"
mkdir "$out"
cp -R dist-qa-persistence-cloud-ro/assets "$out/assets"
cp dist-qa-persistence-cloud-ro/qa-persistence-cloud.html "$out/index.html"
cat > "$out/_headers" <<'EOF'
/*
  X-Robots-Tag: noindex, nofollow
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Cache-Control: no-store
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src https://tvwjtuotawpamkgtiote.supabase.co; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
EOF
printf '{"sha":"%s","mode":"qa-cloud-ro","key":"fixture-only","publishable":false}\n' "$GITHUB_SHA" > "$out/build-info.json"
if grep -R -lE 'sb_secret_|P06_QA_RO_DB_URL|P06_QA_RW_DB_URL|P06_QA_RO_HMAC_HEX|R2_SECRET_ACCESS_KEY|/qa-session|/qa-command' "$out/assets"; then echo P06_UNEXPECTED_BUILD_CONTENT >&2; exit 1; fi
(cd "$out" && find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS && sha256sum -c SHA256SUMS)
(cd "$out" && zip -q -r "$RUNNER_TEMP/p06-netlify-ro-review.zip" .)
(cd "$RUNNER_TEMP" && sha256sum p06-netlify-ro-review.zip > p06-netlify-ro-review.zip.sha256)
echo "P06_NETLIFY_REVIEW_ARTIFACT_PASS: fixture key, fixed origin, no deploy"
