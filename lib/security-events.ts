// Fixed event names only: never log user identifiers, IPs, URLs, request bodies,
// secrets or upstream responses. This is per-worker log throttling, not a
// distributed alerting service. No database, Redis or outbound network calls.
const events = [
  "rate_limit_denied",
  "rate_limit_unavailable",
  "ai_quota_denied",
  "ai_protection_unavailable",
  "auth_origin_denied",
  "auth_service_unavailable",
  "admin_access_denied",
  "admin_code_denied",
  "admin_code_replayed",
  "admin_verified",
  "admin_protection_unavailable",
  "cron_not_configured",
  "cron_unauthorized",
  "cron_action_denied",
  "cron_duplicate",
  "cron_protection_unavailable",
  "cron_job_failed",
] as const

export type SecurityEvent = typeof events[number]
type EventRecord = { component: "lumora-security"; event: SecurityEvent; suppressedSinceLast: number }
type Bucket = { last: number; suppressed: number }

export function createSecurityLogger(
  sink: (record: EventRecord) => void,
  clock = Date.now,
  intervalMs = 60_000,
) {
  const known = new Set<string>(events)
  const buckets = new Map<SecurityEvent, Bucket>()
  return (event: SecurityEvent) => {
    if (!known.has(event)) return
    const now = clock()
    const previous = buckets.get(event)
    if (previous && now >= previous.last && now - previous.last < intervalMs) {
      previous.suppressed = Math.min(Number.MAX_SAFE_INTEGER, previous.suppressed + 1)
      return
    }
    buckets.set(event, { last: now, suppressed: 0 })
    try { sink({ component: "lumora-security", event, suppressedSinceLast: previous?.suppressed ?? 0 }) } catch { /* logging must never affect request handling */ }
  }
}
export const securityEvent = createSecurityLogger(record => console.warn(JSON.stringify(record)))
