#!/usr/bin/env bash
# Isolated test only. Overwrites no live data, connects to no external provider.
set -euo pipefail
cd "$(dirname "$0")/.."
repo="$(pwd)"
fixtures="${LUMORA_FIXTURE_DIR:-$repo/scripts/local-integration-fixtures}"
if [ ! -d "$fixtures/node_modules" ]; then
  printf '%s\n' "Install isolated fixture deps first: cd scripts/local-integration-fixtures && npm install --ignore-scripts"
  exit 1
fi
export LUMORA_REPO_ROOT="$repo"
export DATABASE_URL=postgres://test:test@127.0.0.1:55432/lumora BETTER_AUTH_SECRET=temporary-local-qa-only-not-production-secret-2026 BETTER_AUTH_URL=http://127.0.0.1:3100 NEXT_PUBLIC_BETTER_AUTH_URL=http://127.0.0.1:3100 NEXT_TELEMETRY_DISABLED=1
export UPSTASH_REDIS_REST_URL=https://127.0.0.1:55443 UPSTASH_REDIS_REST_TOKEN=local-only-redis-token LUMORA_REQUIRE_SHARED_LIMITS=1 LUMORA_AI_USER_DAILY=2 LUMORA_AI_GLOBAL_DAILY=3
export LUMORA_ADMIN_EMAILS=owner@lumora.test LUMORA_ADMIN_TOTP_SECRETS='{"owner@lumora.test":"GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"}'
export SMTP_HOST=localhost SMTP_PORT=5465 SMTP_SECURE=true SMTP_USER=local@lumora.test SMTP_PASS=local-only-test-password SMTP_FROM=local@lumora.test
export CRON_SECRET=temporary-local-cron-secret-not-for-production
export OPENAI_API_KEY=local-fixture-not-a-real-key NODE_EXTRA_CA_CERTS="$fixtures/local-cert.pem" LUMORA_LOCAL_INTEGRATION=1
unset GEMINI_API_KEY ANTHROPIC_API_KEY GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET YAHOO_CLIENT_ID YAHOO_CLIENT_SECRET APPLE_CLIENT_ID APPLE_CLIENT_SECRET
# Runtime uses dummy values only. All model HTTP requests are redirected or denied by test preload.
umask 077
(cd "$fixtures"; openssl req -x509 -newkey rsa:2048 -nodes -keyout local-key.pem -out local-cert.pem -days 1 -subj '/CN=localhost' -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1' >/dev/null 2>&1)
logdir="$(mktemp -d)"
echo "Local fixture logs: $logdir"
(cd "$fixtures"; exec node services.mjs) >"$logdir/services.log" 2>&1 &
servicepid=$!
trap 'kill "$servicepid" 2>/dev/null || true; if [ -n "${pid:-}" ]; then kill "$pid" 2>/dev/null || true; fi' EXIT
for x in $(seq 1 40); do grep -q LOCAL_SERVICES_READY "$logdir/services.log" && break; sleep .25; done
cat "$logdir/services.log"
grep -q LOCAL_SERVICES_READY "$logdir/services.log"
node scripts/check-production-config.mjs --probe
if [[ "${LUMORA_SKIP_BUILD:-}" != 1 ]]; then NODE_OPTIONS="--import=$fixtures/mock-external-fetch.mjs" npm run build; fi
node --import "$fixtures/mock-external-fetch.mjs" node_modules/next/dist/bin/next start -p 3100 -H 127.0.0.1 >"$logdir/app.log" 2>&1 &
pid=$!
for x in $(seq 1 20); do curl -fsS http://127.0.0.1:3100/ -o /dev/null && break; sleep .4; done
node scripts/integration-smoke.mjs
if [[ "${LUMORA_CSP_BROWSER_TEST:-}" == 1 ]]; then node scripts/csp-browser-smoke.mjs; fi

if [[ "${LUMORA_UI_BROWSER_TEST:-}" == 1 ]]; then node scripts/ui-browser-smoke.mjs; fi
