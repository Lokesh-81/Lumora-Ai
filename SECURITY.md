# Lumora AI Security Baseline

This document describes the application-layer controls in the repository and the production controls that must be enabled at the hosting edge.

## Implemented in the application

- Removes wildcard CORS response headers. Lumora is a same-origin application; do not re-enable `Access-Control-Allow-Origin: *`.
- Adds browser security headers: HSTS, frame denial, MIME sniffing protection, strict referrer policy, a restrictive permissions policy, and same-origin opener isolation.
- Applies `no-store` and `noindex` headers to API responses.
- Enforces route-specific sliding-window rate limits through a shared Upstash Redis REST backend when configured; retains a bounded per-instance fallback for local/development use. A partially configured or failing Redis backend fails closed with HTTP 503.
- Validates candidate client IP addresses and prioritizes hosting-provider forwarded-IP headers.
- Removes the predictable Better Auth fallback secret. Production must provide a random `BETTER_AUTH_SECRET` of at least 32 characters.
- Removes wildcard Vercel preview trust and request-derived Host/Origin trust from Better Auth. Configure preview origins explicitly.
- Makes the cron endpoint fail closed unless `CRON_SECRET` is configured with at least 32 characters; accepts it only as a Bearer token and compares it in constant time.
- Rate-limits the API routes, including authentication, AI analysis, market data, and profile uploads. Upload validation allows only JPEG, PNG, and WebP based on file signatures rather than trusting the client-provided MIME type.
- Removes public environment and broker-diagnostics endpoints; provider health responses expose only coarse availability.
- Removes request bodies, OTP email addresses, raw AI output, and stack traces from application/browser error logs. Marks the AI provider module as server-only to prevent accidental client imports.
- Rewrites the Privacy Policy to describe current categories of data and service providers without claiming analytics or security controls that are not present.

## Required production environment configuration

Set these in the hosting provider's encrypted environment-variable settings:

- `BETTER_AUTH_SECRET`: unique, cryptographically random value, 32+ characters.
- `BETTER_AUTH_URL`: canonical production origin, `https://www.lumoraai.in`.
- `BETTER_AUTH_TRUSTED_ORIGINS`: comma-separated exact HTTPS origins only, including any preview origin that is genuinely needed. Do not use wildcard host patterns.
- `CRON_SECRET`: unique, cryptographically random value, 32+ characters. Scheduler must send `Authorization: Bearer <secret>`.
- `UPSTASH_REDIS_REST_URL`: HTTPS REST URL for the shared Redis database.
- `UPSTASH_REDIS_REST_TOKEN`: REST authentication token for the same Redis database.

Rotate any secret that has ever been committed, logged, pasted into an issue, or exposed in a client bundle. Never put server secrets in `NEXT_PUBLIC_*` variables.

## Hosting-edge firewall — mandatory

The application limiter is an additional control, not a DDoS mitigation system. The deployed limiter uses shared Redis to enforce quotas across serverless instances; its local-development fallback is process-local only. Before describing Lumora as protected by a strong WAF, configure the hosting provider's edge firewall:

1. Enable the provider's managed WAF / attack-challenge / DDoS protection for both `lumoraai.in` and `www.lumoraai.in`.
2. Enable managed rules for common web exploits (OWASP-style rules), bot protection, and reputation-based threat blocking.
3. Add rate-limit rules for `/api/auth/*`, `/api/analyze`, `/api/chat`, `/api/research`, `/api/trade-planner`, `/api/news`, and `/api/upload`. Use tighter limits for AI routes because they incur provider costs.
4. Keep `/api/cron/notifications` inaccessible to ordinary traffic where possible; the endpoint still requires its Bearer secret.
5. Restrict or remove public access to diagnostic endpoints if they are not required by the product.
6. Ensure the deployment origin cannot be reached directly while bypassing the edge proxy. Forwarded-IP headers are only trustworthy when requests pass through a trusted proxy.
7. Configure both Upstash variables above in the production environment. API routes use the shared Redis sliding-window limiter when both are present. In Vercel production, missing, partial, or unreachable Redis configuration fails closed with HTTP 503. A bounded in-memory fallback is allowed only in local/development environments where shared limits are not required.
8. Review WAF events, authentication failures, 429 rates, provider spend, and error spikes. Alert on unusual increases.

## Verification checklist

- [ ] Confirm production has a unique `BETTER_AUTH_SECRET` (32+ random characters).
- [ ] Confirm `CRON_SECRET` is configured and query-string cron secrets no longer work.
- [ ] Confirm production and required preview origins are explicitly allowlisted.
- [ ] Confirm wildcard CORS is absent from responses.
- [ ] Confirm HSTS, `X-Frame-Options`, `X-Content-Type-Options`, and `Referrer-Policy` response headers.
- [ ] Confirm both Upstash Redis environment variables are set in production and repeated requests receive HTTP 429 with a `Retry-After` header.
- [ ] Confirm a Redis outage fails closed with HTTP 503 instead of silently bypassing request limits.
- [ ] Confirm no public environment or broker-diagnostics endpoints are deployed.
- [ ] Confirm AI provider keys exist only in server-side environment variables and the AI provider module remains server-only.
- [ ] Confirm upload rejects SVG, HTML, renamed executables, and oversized files.
- [ ] Confirm edge WAF rules and shared rate limiting are enabled and tested.

## Important limitation

No application code can guarantee protection against volumetric DDoS, malicious traffic before it reaches the application, or abuse distributed across many serverless instances without edge controls and shared state. The repository changes provide defense-in-depth; the hosting WAF and distributed limiter remain deployment tasks.

## Release checklist — security and resource budgets

Before deploying this release, set server-only environment variables:
- `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`: shared rate limits and atomic AI quotas. Missing/unreachable Redis in Vercel production fails closed for protected endpoints; do not turn off this guard to restore service.
- `LUMORA_ADMIN_EMAILS`: comma-separated exact authorized email addresses (no domain or substring matching).
- `LUMORA_ADMIN_TOTP_SECRETS`: JSON object mapping lowercase authorized emails to their own independently generated base32 TOTP secret. Enroll with an authenticator out of band. Never commit secrets. Rotate if exposed.
- `BETTER_AUTH_SECRET`: existing strong server-only session signing secret.
- Optional `LUMORA_AI_USER_DAILY` (default 15), `LUMORA_AI_GLOBAL_DAILY` (default 250). Counters reset at UTC midnight. Four AI requests per account per minute; these are request limits, not billing guarantees.
- Keep market and model API credentials server-side. Check data licensing before enabling shared quote caching.

Verify in a staging deployment: verified account vs anonymous/unverified AI access, per-user and global limits across instances, consent ownership, successful signup/verification/reset, admin TOTP and replay resistance, no authenticated response in shared CDN cache, and provider/Redis outage behavior. Test backup restore separately. Public static documents retain inline hydration scripts to preserve CDN delivery, but deny inline event handlers. Authenticated/account-recovery pages use per-request script nonces with no inline script allowance, and API responses deny scripts entirely. Inline CSS remains necessary for UI/chart animations. Navigation across the CSP boundary reloads the document.

Vercel operations: inspect actual invocation count, transfer, cache hit ratio and active CPU alongside Redis commands and provider quotas. Configure billing alerts/spend controls where the plan offers them, restrict production deploys and environment access, enable repository dependency/secret scanning and WAF rules appropriate to the plan, and verify database point-in-time backups. These settings require owner access; source changes alone do not enable them.

## No-deploy provisioning and local integration gate

1. Create or select a **separate staging** Postgres database and Upstash Redis database. Verify plan/cost before creating paid resources; do not reset existing credentials or restore the live database. Set production and preview variables separately. Store secrets in the host's secret manager, never in the repository or chat.
2. Run `npm run admin:enroll -- owner@example.com` **privately** as the owner; enter the generated key into an authenticator manually and set the two administrator variables securely. Add each additional admin with an independently generated key. Do not send the key/QR/OTP to anyone.
3. `npm run check:config` validates configuration without printing values. Run `npm run check:config -- --probe` on authorized staging credentials to check Postgres connectivity (SELECT 1), Redis PING and SMTP authentication. It sends no production mail and invokes no paid AI models.
4. Local integration fixture: `npm install` in the app and `cd scripts/local-integration-fixtures && npm install --ignore-scripts`; return to repo root and `bash scripts/run-local-integration.sh`. Node 24, OpenSSL, curl and local TCP sockets are required. This starts disposable PGlite/PostgreSQL-protocol DB, Redis REST emulator executing Lua, TLS SMTP capture server, and a stub model endpoint. All test credentials/data are synthetic. No real cloud service or account is used. Install fixture dependencies separately; never bundle them into the app. The fixture intentionally skips old migration 0006 to test the forward repair 0007.
5. On the Vercel project, inspect the actual plan and Usage baseline. Configure free available Firewall protections; begin a proposed custom rule in observation/log mode when supported, inspect legitimate traffic, then approve an enforcement change. Prioritize abusive authentication and expensive AI POST routes; do not challenge API clients indiscriminately or block OAuth callback paths. WAF and Redis rate limits are independent layers. Do not enable paid WAF options without owner approval.
6. Spend Management is a Pro/eligible Enterprise feature, not a Hobby spend-limit control. On Hobby use the automatic usage notifications, usage breakdown, application quotas and polling/cache optimizations. On eligible paid plans agree on a specific monthly budget and notification thresholds with the owner; never enable automatic deployment pausing without explicit downtime approval. See https://vercel.com/docs/spend-management and https://vercel.com/docs/vercel-firewall/vercel-waf/usage-and-pricing.
7. Identify the actual PostgreSQL provider first; inspect its backup/restore retention and test a restore to a separate disposable database or branch only. Restoring production can overwrite live data and interrupt connections. Confirm actual hosted AI/market endpoints, signup, reset email delivery, admin OTP enrollment and Redis concurrency before approving a production rollout.

A passing local fixture is not evidence that the live provider credentials, cloud plan, Vercel firewall, billing settings or database recovery configuration have been configured.


## CSP and cron operational checks

- Strict route matchers cover all account and workspace pages. When adding another private page, update both the proxy matcher and CSP route scope tests. Public-to-private document navigation must not carry the public CSP into the private workspace.
- Local browser regression: supply a Playwright Core module and Chromium executable, set `LUMORA_CSP_BROWSER_TEST=1`, then run the local integration runner. Checks include nonce freshness, hydration, no-cache, navigation across policy boundaries and script-free API responses.
- Set `CRON_SECRET` as a server-only, randomly generated secret of at least 32 characters in Vercel Production. Missing/short secrets produce a deployment preflight warning and the cron endpoint remains disabled (503). Unauthenticated requests get 401 after valid configuration. Never put a secret in a URL. Setting it does not install a cron schedule or send notification mail; approve any schedule/recipient changes separately.
- For a PostgreSQL restore drill, first verify the actual provider, live project and recovery window; restore only to a disposable database or branch. Verify schema/table presence and an approved read-only sample or count without exporting personal data. Record the restore time and remaining recovery window, then remove the test branch only with owner authorization. A local database test is not evidence of hosted recovery.


## Operational safeguards without cloud dashboard access

- The notification cron accepts only authenticated `digest`, `whats-new`, and `health` actions. The default remains `digest`. Unknown parameters/actions are rejected. The authenticated health action checks Redis readiness without sending notifications or invoking a model. A shared 90-second lock covers both dispatch actions; Redis outages disable dispatch. No cron schedule is enabled by this change.
- Structured security events are emitted on denied admin/auth access, throttling, quota or infrastructure failures, and cron denials. Events contain fixed categories only, no user IDs, IPs, secrets or content; repeated events are suppressed for one minute per worker. This is application logging, not WAF, durable auditing, or an alert-delivery subscription.
- The GitHub security workflow also runs weekly and can be run manually. It runs the existing tests and dependency audit on GitHub runners, not Vercel functions. GitHub notification delivery depends on account settings.
- Production environment variables, firewall rules, security alert delivery and provider-specific backup retention still require authorized dashboard/API access. Never hardcode credentials, use a public cron URL with a key, or weaken admin MFA to work around missing cloud access.
